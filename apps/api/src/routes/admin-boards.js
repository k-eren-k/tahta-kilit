import { randomUUID } from 'node:crypto';
import { ApiError } from '../http.js';
import { DuplicateKeyError } from '../db/errors.js';
import { commandStatus, describeBoard, queueCommand } from '../boards/commands.js';
import { writeAudit } from '../audit.js';
import { invalidateSettingsCache, loadSettings } from '../settings-store.js';
import { text } from '../validate.js';

async function findBoard(ctx) {
  const board = await ctx.db.boards.findOne({ id: ctx.params.id });
  if (!board) throw new ApiError(404, 'not_found');
  return board;
}

function audit(ctx, action, board, meta = {}) {
  return writeAudit(ctx.db, ctx.now(), { actor: `admin:${ctx.user.id}`, action, boardId: board.id, method: 'phone', meta });
}

async function list(ctx) {
  const nowMs = ctx.now();
  const boards = await ctx.db.boards.find({}, { sort: { createdAt: 1 } });
  return { boards: boards.map((board) => describeBoard(board, nowMs)), serverTime: nowMs };
}

async function findOpenPairing(ctx) {
  const code = text(ctx.body.code, { min: 6, max: 6 });
  const matches = await ctx.db.pairings.find({ status: 'pending', code, expiresAt: { $gt: ctx.now() } });
  if (matches.length !== 1) throw new ApiError(400, 'pairing_invalid');
  return matches[0];
}

async function claimPairing(ctx, pairing, boardId) {
  const claimed = await ctx.db.pairings.findOneAndUpdate({ id: pairing.id, status: 'pending' }, { $set: { status: 'approved', boardId } });
  if (!claimed) throw new ApiError(400, 'pairing_invalid');
}

async function pair(ctx) {
  const className = text(ctx.body.className, { max: 60 });
  const pairing = await findOpenPairing(ctx);
  const board = {
    id: randomUUID(),
    schoolId: ctx.school.id,
    className,
    publicKey: pairing.boardPublicKey,
    status: 'active',
    lastSeenAt: null,
    state: 'locked',
    unlockedUntil: null,
    createdAt: ctx.now(),
  };
  await claimPairing(ctx, pairing, board.id);
  try {
    await ctx.db.boards.insert(board);
  } catch (error) {
    await ctx.db.pairings.update({ id: pairing.id }, { $set: { status: 'pending', boardId: null } });
    if (error instanceof DuplicateKeyError) throw new ApiError(409, 'conflict');
    throw error;
  }
  await audit(ctx, 'board_paired', board, { className });
  return { board: describeBoard(board, ctx.now()) };
}

async function rename(ctx) {
  const board = await findBoard(ctx);
  const className = text(ctx.body.className, { max: 60 });
  await ctx.db.boards.update({ id: board.id }, { $set: { className } });
  await audit(ctx, 'board_renamed', board, { className });
  return { board: describeBoard({ ...board, className }, ctx.now()) };
}

async function remove(ctx) {
  const board = await findBoard(ctx);
  await ctx.db.boards.delete({ id: board.id });
  await ctx.db.commands.delete({ boardId: board.id });
  await audit(ctx, 'board_deleted', board, { className: board.className });
  return { ok: true };
}

async function unlock(ctx) {
  const board = await findBoard(ctx);
  if (describeBoard(board, ctx.now()).status === 'offline') throw new ApiError(409, 'board_offline');
  const command = await queueCommand(ctx, { board, type: 'unlock', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}` });
  await audit(ctx, 'unlock_requested', board, { commandId: command.id });
  return { ok: true, commandId: command.id };
}

async function lock(ctx) {
  const board = await findBoard(ctx);
  if (describeBoard(board, ctx.now()).status === 'offline') throw new ApiError(409, 'board_offline');
  const command = await queueCommand(ctx, { board, type: 'lock', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}` });
  await audit(ctx, 'lock_requested', board, { commandId: command.id });
  return { ok: true, commandId: command.id };
}

async function lockAll(ctx) {
  const nowMs = ctx.now();
  const boards = (await ctx.db.boards.find({})).filter((board) => describeBoard(board, nowMs).status !== 'offline');
  const commands = await Promise.all(boards.map(async (board) => {
    const command = await queueCommand(ctx, { board, type: 'lock', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}` });
    await audit(ctx, 'lock_requested', board, { bulk: true, commandId: command.id });
    return { boardId: board.id, commandId: command.id };
  }));
  return { count: commands.length, commands };
}

function cleanOptionalUrl(value) {
  if (value === undefined || value === null || value === '') return null;
  const str = text(String(value), { max: 500 });
  let url;
  try { url = new URL(str); } catch { throw new ApiError(400, 'validation'); }
  if (url.protocol !== 'https:' || url.username || url.password) throw new ApiError(400, 'validation');
  return str;
}

function cleanOptionalSha(value) {
  if (value === undefined || value === null || value === '') return null;
  const str = text(String(value), { min: 64, max: 64 }).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(str)) throw new ApiError(400, 'validation');
  return str;
}

function parseUpdateManifest(body, fallback) {
  const src = body && typeof body === 'object' ? body : {};
  const version = typeof src.version === 'string' && src.version.trim()
    ? text(src.version, { max: 32 })
    : fallback?.version;
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) throw new ApiError(400, 'validation');
  const windowsUrl = src.windowsUrl !== undefined ? cleanOptionalUrl(src.windowsUrl) : (fallback?.windowsUrl || null);
  const linuxUrl = src.linuxUrl !== undefined ? cleanOptionalUrl(src.linuxUrl) : (fallback?.linuxUrl || null);
  if (!windowsUrl && !linuxUrl) throw new ApiError(400, 'validation');
  const manifest = {
    version,
    windowsUrl,
    linuxUrl,
    sha256Windows: cleanOptionalSha(src.sha256Windows ?? (windowsUrl === fallback?.windowsUrl && version === fallback?.version ? fallback.sha256Windows : null)),
    sha256Linux: cleanOptionalSha(src.sha256Linux ?? (linuxUrl === fallback?.linuxUrl && version === fallback?.version ? fallback.sha256Linux : null)),
  };
  if ((windowsUrl && !manifest.sha256Windows) || (linuxUrl && !manifest.sha256Linux)) throw new ApiError(400, 'update_digest_required');
  return manifest;
}

async function saveBoardUpdate(ctx, boardUpdate) {
  const schoolId = ctx.school?.id || ctx.user?.schoolId || 'default';
  const existing = await ctx.db.settings.findOne({ schoolId });
  if (existing) {
    await ctx.db.settings.update({ schoolId }, { $set: { boardUpdate } });
  } else {
    const current = await loadSettings(ctx.db, schoolId);
    await ctx.db.settings.insert({ schoolId, ...current, boardUpdate });
  }
  invalidateSettingsCache(ctx.db);
}

function defaultGithubRepo() {
  const explicit = process.env.TAHTA_GITHUB_REPO || process.env.GITHUB_REPO || '';
  if (explicit.trim()) return explicit.trim();
  const owner = process.env.VERCEL_GIT_REPO_OWNER || '';
  const slug = process.env.VERCEL_GIT_REPO_SLUG || '';
  return owner && slug ? `${owner}/${slug}` : '';
}

async function fetchGithubRelease(versionHint) {
  const repo = defaultGithubRepo();
  if (!repo) return null;
  const tag = versionHint ? `tags/v${String(versionHint).replace(/^v/, '')}` : 'latest';
  const response = await fetch(`https://api.github.com/repos/${repo}/releases/${tag}`, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'SmartboardLock-API' },
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!response || !response.ok) return null;
  const release = await response.json().catch(() => null);
  if (!release || typeof release.tag_name !== 'string') return null;
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const asset = (suffix) => assets.find((item) => typeof item.name === 'string' && item.name.toLowerCase().endsWith(suffix) && /^sha256:[0-9a-f]{64}$/i.test(item.digest) && item.browser_download_url?.startsWith('https://'));
  const windows = asset('.exe');
  const linux = asset('.deb');
  if (!windows && !linux) return null;
  return parseUpdateManifest({
    version: release.tag_name.trim().replace(/^v/, ''),
    windowsUrl: windows?.browser_download_url,
    linuxUrl: linux?.browser_download_url,
    sha256Windows: windows?.digest.slice(7),
    sha256Linux: linux?.digest.slice(7),
  });
}

async function resolveUpdateManifest(body, fallback) {
  const src = body && typeof body === 'object' ? body : {};
  if (src.version !== undefined && !/^\d+\.\d+\.\d+$/.test(src.version)) throw new ApiError(400, 'validation');
  if (src.windowsUrl || src.linuxUrl) return parseUpdateManifest(src, fallback);
  const fromGithub = await fetchGithubRelease(src.version);
  if (fromGithub && (fromGithub.windowsUrl || fromGithub.linuxUrl)) return fromGithub;
  return parseUpdateManifest(src, fallback);
}

async function updateBoard(ctx) {
  const board = await findBoard(ctx);
  if (describeBoard(board, ctx.now()).status === 'offline') throw new ApiError(409, 'board_offline');
  const settings = await loadSettings(ctx.db, ctx.school?.id);
  const manifest = await resolveUpdateManifest(ctx.body, settings.boardUpdate);
  const command = await queueCommand(ctx, { board, type: 'update', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}`, meta: manifest });
  await audit(ctx, 'update_requested', board, { version: command.meta.version, commandId: command.id });
  return { ok: true, commandId: command.id, update: command.meta };
}

async function updateAll(ctx) {
  const settings = await loadSettings(ctx.db, ctx.school?.id);
  const manifest = await resolveUpdateManifest(ctx.body, settings.boardUpdate);
  await saveBoardUpdate(ctx, manifest);
  const nowMs = ctx.now();
  const boards = (await ctx.db.boards.find({})).filter((board) => describeBoard(board, nowMs).status !== 'offline');
  const commands = await Promise.all(boards.map(async (board) => {
    const command = await queueCommand(ctx, { board, type: 'update', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}`, meta: manifest });
    await audit(ctx, 'update_requested', board, { bulk: true, version: command.meta.version, commandId: command.id });
    return { boardId: board.id, commandId: command.id };
  }));
  return { count: commands.length, update: manifest, commands };
}

export function register(router) {
  const admin = { auth: 'admin' };
  router.add('GET', '/v1/admin/boards', list, admin);
  router.add('GET', '/v1/admin/boards/:id/commands/:commandId', (ctx) => commandStatus(ctx, ctx.params.id), admin);
  router.add('POST', '/v1/admin/boards/pair', pair, admin);
  router.add('POST', '/v1/admin/boards/lock-all', lockAll, admin);
  router.add('POST', '/v1/admin/boards/update-all', updateAll, admin);
  router.add('PATCH', '/v1/admin/boards/:id', rename, admin);
  router.add('DELETE', '/v1/admin/boards/:id', remove, admin);
  router.add('POST', '/v1/admin/boards/:id/unlock', unlock, admin);
  router.add('POST', '/v1/admin/boards/:id/lock', lock, admin);
  router.add('POST', '/v1/admin/boards/:id/update', updateBoard, admin);
}
