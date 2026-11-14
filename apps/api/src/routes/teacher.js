import { ApiError } from '../http.js';
import { describeBoard, queueCommand } from '../commands.js';
import { writeAudit } from '../audit.js';
import { issueUsbKey } from '../usb-key-issue.js';

async function visibleBoards(ctx) {
  const allowed = ctx.user.record.allowedBoardIds;
  const restricted = Array.isArray(allowed) && allowed.length > 0;
  return ctx.db.boards.find(restricted ? { id: { $in: allowed } } : {}, { sort: { createdAt: 1 } });
}

async function listBoards(ctx) {
  const nowMs = ctx.now();
  const found = await visibleBoards(ctx);
  return { boards: found.map((board) => describeBoard(board, nowMs)), serverTime: nowMs };
}

async function findBoard(ctx) {
  const allowed = ctx.user.record.allowedBoardIds;
  const restricted = Array.isArray(allowed) && allowed.length > 0;
  if (restricted && !allowed.includes(ctx.params.id)) throw new ApiError(404, 'not_found');
  const board = await ctx.db.boards.findOne({ id: ctx.params.id });
  if (!board) throw new ApiError(404, 'not_found');
  return board;
}

async function issue(ctx, type) {
  const board = await findBoard(ctx);
  if (describeBoard(board, ctx.now()).status === 'offline') throw new ApiError(409, 'board_offline');
  const [command] = await Promise.all([
    queueCommand(ctx, { board, type, subject: ctx.user.record.id, createdBy: `teacher:${ctx.user.record.id}` }),
    writeAudit(ctx.db, ctx.now(), {
      actor: `teacher:${ctx.user.record.id}`,
      action: `${type}_requested`,
      boardId: board.id,
      method: 'phone',
    }),
  ]);
  return { commandId: command.id };
}

async function issueOwnKey(ctx) {
  const teacher = ctx.user.record;
  return issueUsbKey(ctx, { teacher, validDays: 365, durationMinutes: 0, actor: `teacher:${teacher.id}`, replaceOld: true });
}

export function register(router) {
  router.add('POST', '/v1/teacher/usb-keys/issue', issueOwnKey, { auth: 'teacher' });
  router.add('GET', '/v1/teacher/boards', listBoards, { auth: 'teacher' });
  router.add('POST', '/v1/teacher/boards/:id/unlock', (ctx) => issue(ctx, 'unlock'), { auth: 'teacher' });
  router.add('POST', '/v1/teacher/boards/:id/lock', (ctx) => issue(ctx, 'lock'), { auth: 'teacher' });
}
