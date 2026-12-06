import { ApiError } from '../http.js';
import { nextCommand, offerCommand, queueCommand, waitForWake, wake } from '../boards/commands.js';
import { writeAudit } from '../audit.js';
import { boardConfig } from './pairing.js';
import { text } from '../validate.js';

const MAX_EVENTS = 100;
const MAX_WAIT_MS = 15_000;
const CHECK_EVERY_MS = 600;
const MAX_UNLOCK_REPORT_MS = 24 * 60 * 60 * 1000;
const REVOKED_TTL_MS = 10_000;
const revokedCache = new WeakMap();

export function invalidateRevokedCache(db) {
  if (db) revokedCache.delete(db);
}

async function revokedList(ctx) {
  const nowMs = ctx.now();
  const cached = ctx.db ? revokedCache.get(ctx.db) : null;
  if (cached && nowMs >= cached.at && nowMs - cached.at < REVOKED_TTL_MS) return cached.value;
  const keys = await ctx.db.usbKeys.find({ revokedAt: { $ne: null }, validUntil: { $gt: nowMs } });
  const value = keys.map((key) => key.jti);
  if (ctx.db) revokedCache.set(ctx.db, { at: nowMs, value });
  return value;
}

function reportedExpiry(ctx) {
  const value = Number(ctx.body.unlockedUntil);
  const nowMs = ctx.now();
  return Number.isFinite(value) && value > nowMs && value < nowMs + MAX_UNLOCK_REPORT_MS ? value : null;
}

function requestedWait(ctx) {
  const value = Number(ctx.body.waitMs);
  return Number.isFinite(value) && value > 0 ? Math.min(value, MAX_WAIT_MS) : 0;
}

async function waitForCommand(ctx, waitMs) {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const command = await nextCommand(ctx, ctx.board.id);
    if (command || Date.now() + CHECK_EVERY_MS >= deadline) return command;
    await waitForWake(ctx.board.id, CHECK_EVERY_MS);
  }
}

async function poll(ctx) {
  const reported = ctx.body.state === 'unlocked' ? 'unlocked' : 'locked';
  const unlockedUntil = reported === 'unlocked' ? reportedExpiry(ctx) : null;
  const version = typeof ctx.body.version === 'string' && /^\d+\.\d+\.\d+([+-][a-zA-Z0-9.\-]+)?$/.test(ctx.body.version) ? ctx.body.version : null;
  const update = ctx.body.update;
  const stage = update?.stage ?? ctx.body.updateStage;
  const updateStage = ['queued', 'downloading', 'verified', 'installing', 'failed', 'blocked', 'restarted'].includes(stage) ? stage : null;
  const build = typeof ctx.body.build === 'string' && /^[a-f0-9]{7,64}$/.test(ctx.body.build) ? ctx.body.build : null;
  const window = ctx.body.window;
  const screen = window && ['locked', 'unlocked', 'pairing'].includes(window.screen) && typeof window.applied === 'boolean' ? { screen: window.screen, applied: window.applied } : null;
  if (ctx.board.state === 'unlocked' && reported === 'locked') {
    await ctx.db.commands.updateMany({ boardId: ctx.board.id, type: 'unlock', ackedAt: null, deliveredAt: null }, { $set: { supersededAt: ctx.now() } });
    wake(ctx.board.id);
  }
  await ctx.db.boards.update({ id: ctx.board.id }, { $set: { lastSeenAt: ctx.now(), state: reported, unlockedUntil, ...(version ? { version, build, screen, updateStage } : {}) } });
  if (version) {
    const installed = await ctx.db.commands.findOneAndUpdate(
      { boardId: ctx.board.id, type: 'update', ackStatus: 'scheduled', 'meta.version': version },
      { $set: { ackStatus: 'installed', installedAt: ctx.now() } },
      { sort: { sequence: -1 } },
    );
    if (installed) ctx.log('update_installed', { commandId: installed.id, boardId: ctx.board.id, version });
  }
  if (updateStage && typeof update?.commandId === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(update.commandId)) {
    await ctx.db.commands.update({ boardId: ctx.board.id, id: update.commandId, type: 'update', ackStatus: 'scheduled' }, {
      $set: updateStage === 'blocked' ? { ackStatus: 'rejected', ackReason: 'update_blocked', updateStage } : { updateStage },
    });
  }
  const [revokedJtis, config, pending] = await Promise.all([
    revokedList(ctx),
    boardConfig(ctx, ctx.board),
    ctx.body.reportOnly === true ? null : waitForCommand(ctx, requestedWait(ctx)),
  ]);
  const desired = config.update;
  if (ctx.body.reportOnly !== true && !pending && version && desired && isNewer(desired.version, version)) {
    const prior = await ctx.db.commands.findOne({ boardId: ctx.board.id, type: 'update' }, { sort: { sequence: -1 } });
    if (!prior || isNewer(desired.version, prior.meta?.version)) {
      const campaign = { ...ctx, operationId: `campaign-${desired.version}` };
      await queueCommand(campaign, { board: ctx.board, type: 'update', subject: ctx.school.id, createdBy: 'system:update', meta: desired });
    }
  }
  const command = await offerCommand(ctx, pending);
  return { serverTime: ctx.now(), command, revokedJtis, config };
}

function isNewer(next, current) {
  const parts = (version) => /^\d+\.\d+\.\d+$/.test(version || '') ? version.split('.').map(Number) : null;
  const target = parts(next);
  const installed = parts(current);
  if (!target) return false;
  if (!installed) return true;
  const difference = target.findIndex((part, index) => part !== installed[index]);
  return difference >= 0 && target[difference] > installed[difference];
}

async function applyAcknowledged(ctx, command) {
  if (command.type === 'uninstall') {
    await Promise.all([ctx.db.boards.delete({ id: ctx.board.id }), ctx.db.commands.delete({ boardId: ctx.board.id, id: { $ne: command.id } })]);
    return;
  }
  if (command.type !== 'lock' && command.type !== 'unlock') return;
  const reported = command.observedState || (command.type === 'unlock' ? 'unlocked' : 'locked');
  const filter = { id: ctx.board.id, ...(command.sequence ? { $or: [{ lastCommandSequence: { $exists: false } }, { lastCommandSequence: { $lt: command.sequence } }] } : {}) };
  await ctx.db.boards.update(filter, { $set: { lastSeenAt: ctx.now(), state: reported, unlockedUntil: null, ...(command.sequence ? { lastCommandSequence: command.sequence } : {}) } });
}

async function acknowledge(ctx) {
  const commandId = text(ctx.body.commandId, { min: 1, max: 80 });
  const filter = { id: commandId, boardId: ctx.board.id };
  const command = await ctx.db.commands.findOne(filter);
  if (!command) throw new ApiError(404, 'not_found');
  if (!command.deliveredAt || typeof ctx.body.ok !== 'boolean') throw new ApiError(400, 'validation');
  if (command.ackedAt && command.accepted === undefined) return { ok: true };
  const accepted = ctx.body.ok;
  const ackStatus = accepted ? (command.type === 'update' ? 'scheduled' : 'applied') : 'rejected';
  const ackReason = typeof ctx.body.reason === 'string' && /^[a-z0-9_]{1,64}$/.test(ctx.body.reason) ? ctx.body.reason : null;
  const observedState = ['locked', 'unlocked'].includes(ctx.body.state) ? ctx.body.state : null;
  const stored = command.ackedAt ? command : await ctx.db.commands.findOneAndUpdate(
    { ...filter, ackedAt: null }, { $set: { ackedAt: ctx.now(), accepted, ackStatus, ackReason, observedState } },
  ) || await ctx.db.commands.findOne(filter);
  if (!stored?.ackedAt) throw new ApiError(404, 'not_found');
  if (stored.accepted) await applyAcknowledged(ctx, stored);
  ctx.log('command_acknowledged', { commandId, boardId: ctx.board.id, status: stored.ackStatus, reason: stored.ackReason });
  const action = stored.accepted ? `command_${stored.type}_applied` : `command_${stored.type}_rejected`;
  await writeAudit(ctx.db, ctx.now(), {
    actor: `board:${ctx.board.id}`, action, boardId: ctx.board.id, method: 'phone', meta: { commandId, reason: stored.ackReason },
  });
  return { ok: true };
}

async function events(ctx) {
  const list = Array.isArray(ctx.body.events) ? ctx.body.events.slice(0, MAX_EVENTS) : [];
  await Promise.all(list.map((event) =>
    writeAudit(ctx.db, ctx.now(), {
      actor: `board:${ctx.board.id}`,
      action: String(event.action || 'event').slice(0, 60),
      boardId: ctx.board.id,
      method: 'usb',
      eventId: typeof event.id === 'string' && /^[a-zA-Z0-9_-]{12,64}$/.test(event.id) ? event.id : null,
      meta: { at: Number(event.at) || null, jti: String(event.jti || '').slice(0, 80), reason: String(event.reason || '').slice(0, 80) },
    })));
  return { accepted: list.length };
}

export function register(router) {
  router.add('POST', '/v1/board/poll', poll, { auth: 'board' });
  router.add('POST', '/v1/board/command-ack', acknowledge, { auth: 'board' });
  router.add('POST', '/v1/board/events', events, { auth: 'board' });
}
