import { ApiError } from '../http.js';
import { signCommand } from '../boards/commands.js';
import { writeAudit } from '../audit.js';
import { codeMatches, dailyCode, dayKey } from '../boards/daily-code.js';
import { randomUUID } from 'node:crypto';

const MAX_FAILURES = 5;
const BLOCK_MS = 10 * 60 * 1000;

function showCode(ctx) {
  const nowMs = ctx.now();
  return { code: dailyCode(ctx.school, nowMs), date: dayKey(nowMs) };
}

async function recordFailure(ctx, nowMs) {
  const failures = (ctx.board.codeFailures || 0) + 1;
  const blocked = failures >= MAX_FAILURES;
  await Promise.all([
    ctx.db.boards.update({ id: ctx.board.id }, { $set: { codeFailures: blocked ? 0 : failures, codeBlockedUntil: blocked ? nowMs + BLOCK_MS : 0 } }),
    writeAudit(ctx.db, nowMs, { actor: `board:${ctx.board.id}`, action: 'code_denied', boardId: ctx.board.id, method: 'code' }),
  ]);
  throw new ApiError(403, 'code_wrong');
}

async function submit(ctx) {
  const nowMs = ctx.now();
  if ((ctx.board.codeBlockedUntil || 0) > nowMs) throw new ApiError(429, 'code_blocked');
  const candidate = String(ctx.body.code || '');
  if (!/^\d{4}$/.test(candidate) || !codeMatches(ctx.school, nowMs, candidate)) return recordFailure(ctx, nowMs);
  const token = signCommand(ctx, { type: 'unlock', board: ctx.board, subject: 'daily-code', nowMs });
  await Promise.all([
    ctx.db.boards.update({ id: ctx.board.id }, { $set: { codeFailures: 0, codeBlockedUntil: 0 } }),
    writeAudit(ctx.db, nowMs, { actor: `board:${ctx.board.id}`, action: 'code_unlock', boardId: ctx.board.id, method: 'code' }),
  ]);
  return { command: { id: randomUUID(), type: 'unlock', token } };
}

export function register(router) {
  router.add('GET', '/v1/teacher/daily-code', showCode, { auth: 'teacher' });
  router.add('POST', '/v1/board/code', submit, { auth: 'board' });
}
