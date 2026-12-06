import { ApiError } from '../http.js';
import { describeBoard, offerCommand, queueCommand } from '../boards/commands.js';
import { writeAudit } from '../audit.js';
import { removalCode, removalMatches } from '../boards/removal-code.js';

const MAX_FAILURES = 5;
const BLOCK_MS = 10 * 60 * 1000;

function showCode(ctx) {
  return { code: removalCode(ctx.school) };
}

async function rejectWrongCode(ctx, board, nowMs) {
  const failures = (board.removeFailures || 0) + 1;
  const blocked = failures >= MAX_FAILURES;
  await ctx.db.boards.update({ id: board.id }, { $set: { removeFailures: blocked ? 0 : failures, removeBlockedUntil: blocked ? nowMs + BLOCK_MS : 0 } });
  throw new ApiError(403, 'code_wrong');
}

async function uninstall(ctx) {
  const nowMs = ctx.now();
  const board = await ctx.db.boards.findOne({ id: ctx.params.id });
  if (!board) throw new ApiError(404, 'not_found');
  if ((board.removeBlockedUntil || 0) > nowMs) throw new ApiError(429, 'code_blocked');
  if (!removalMatches(ctx.school, ctx.body.code)) return rejectWrongCode(ctx, board, nowMs);
  if (describeBoard(board, nowMs).status === 'offline') throw new ApiError(409, 'board_offline');
  const command = await queueCommand(ctx, { board, type: 'uninstall', subject: ctx.user.id, createdBy: `admin:${ctx.user.id}` });
  await ctx.db.boards.update({ id: board.id }, { $set: { removeFailures: 0, removeBlockedUntil: 0 } });
  await writeAudit(ctx.db, nowMs, { actor: `admin:${ctx.user.id}`, action: 'uninstall_requested', boardId: board.id, method: 'phone', meta: { commandId: command.id } });
  return { ok: true, commandId: command.id };
}

async function uninstallFromBoard(ctx) {
  const nowMs = ctx.now();
  const board = ctx.board;
  if ((board.removeBlockedUntil || 0) > nowMs) throw new ApiError(429, 'code_blocked');
  if (!/^\d{8}$/.test(String(ctx.body.code || '')) || !removalMatches(ctx.school, ctx.body.code)) return rejectWrongCode(ctx, board, nowMs);
  const requested = await queueCommand(ctx, { type: 'uninstall', board, subject: 'removal-code', createdBy: `board:${board.id}` });
  await writeAudit(ctx.db, nowMs, { actor: `board:${board.id}`, action: 'uninstall_by_code', boardId: board.id, method: 'code', meta: { commandId: requested.id } });
  const command = await offerCommand(ctx, requested);
  if (!command) throw new ApiError(409, 'conflict');
  return { command };
}

export function register(router) {
  router.add('POST', '/v1/board/removal', uninstallFromBoard, { auth: 'board' });
  router.add('GET', '/v1/admin/removal-code', showCode, { auth: 'admin' });
  router.add('POST', '/v1/admin/boards/:id/uninstall', uninstall, { auth: 'admin' });
}
