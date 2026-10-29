import { ApiError } from '../http.js';
import { describeBoard, queueCommand } from '../commands.js';
import { writeAudit } from '../audit.js';
import { loadSettings } from '../settings-store.js';
import { integer } from '../validate.js';

async function visibleBoards(ctx) {
  const allowed = ctx.user.record.allowedBoardIds;
  const restricted = Array.isArray(allowed) && allowed.length > 0;
  return ctx.db.boards.find(restricted ? { id: { $in: allowed } } : {}, { sort: { createdAt: 1 } });
}

async function listBoards(ctx) {
  const nowMs = ctx.now();
  const [found, settings] = await Promise.all([visibleBoards(ctx), loadSettings(ctx.db, ctx.school.id)]);
  const boards = found.map((board) => describeBoard(board, nowMs));
  const { defaultUnlockMinutes, maxUnlockMinutes } = settings;
  return { boards, defaultUnlockMinutes, maxUnlockMinutes, serverTime: nowMs };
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
  const [board, settings] = await Promise.all([findBoard(ctx), loadSettings(ctx.db, ctx.school.id)]);
  if (describeBoard(board, ctx.now()).status === 'offline') throw new ApiError(409, 'board_offline');
  const minutes = type === 'unlock'
    ? integer(ctx.body.minutes, { min: 1, max: settings.maxUnlockMinutes, fallback: settings.defaultUnlockMinutes })
    : undefined;
  const [command] = await Promise.all([
    queueCommand(ctx, { board, type, minutes, subject: ctx.user.record.id, createdBy: `teacher:${ctx.user.record.id}` }),
    writeAudit(ctx.db, ctx.now(), {
      actor: `teacher:${ctx.user.record.id}`,
      action: `${type}_requested`,
      boardId: board.id,
      method: 'phone',
      meta: { minutes: minutes ?? null },
    }),
  ]);
  return { commandId: command.id };
}

export function register(router) {
  router.add('GET', '/v1/teacher/boards', listBoards, { auth: 'teacher' });
  router.add('POST', '/v1/teacher/boards/:id/unlock', (ctx) => issue(ctx, 'unlock'), { auth: 'teacher' });
  router.add('POST', '/v1/teacher/boards/:id/lock', (ctx) => issue(ctx, 'lock'), { auth: 'teacher' });
}
