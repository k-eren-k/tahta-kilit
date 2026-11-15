import { randomUUID } from 'node:crypto';
import { ApiError } from '../http.js';
import { DuplicateKeyError } from '../db/errors.js';
import { describeBoard, queueCommand } from '../commands.js';
import { writeAudit } from '../audit.js';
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
  await queueCommand(ctx, { board, type: 'unlock', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}` });
  await audit(ctx, 'unlock_requested', board, {});
  return { ok: true };
}

async function lock(ctx) {
  const board = await findBoard(ctx);
  if (describeBoard(board, ctx.now()).status === 'offline') throw new ApiError(409, 'board_offline');
  await queueCommand(ctx, { board, type: 'lock', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}` });
  await audit(ctx, 'lock_requested', board);
  return { ok: true };
}

async function lockAll(ctx) {
  const nowMs = ctx.now();
  const boards = (await ctx.db.boards.find({})).filter((board) => describeBoard(board, nowMs).status !== 'offline');
  await Promise.all(boards.map((board) => Promise.all([
    queueCommand(ctx, { board, type: 'lock', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}` }),
    audit(ctx, 'lock_requested', board, { bulk: true }),
  ])));
  return { count: boards.length };
}

export function register(router) {
  const admin = { auth: 'admin' };
  router.add('GET', '/v1/admin/boards', list, admin);
  router.add('POST', '/v1/admin/boards/pair', pair, admin);
  router.add('POST', '/v1/admin/boards/lock-all', lockAll, admin);
  router.add('PATCH', '/v1/admin/boards/:id', rename, admin);
  router.add('DELETE', '/v1/admin/boards/:id', remove, admin);
  router.add('POST', '/v1/admin/boards/:id/unlock', unlock, admin);
  router.add('POST', '/v1/admin/boards/:id/lock', lock, admin);
}
