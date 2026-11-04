import { boardStatus } from '../commands.js';
import { loadSettings } from '../settings-store.js';

function countBoards(boards, nowMs) {
  const counts = { total: boards.length, locked: 0, unlocked: 0, offline: 0 };
  for (const board of boards) counts[boardStatus(board, nowMs)] += 1;
  return counts;
}

async function overview(ctx) {
  const nowMs = ctx.now();
  const [boards, teachers, activeKeys, settings] = await Promise.all([
    ctx.db.boards.find({}),
    ctx.db.teachers.find({}),
    ctx.db.usbKeys.count({ revokedAt: null, $or: [{ validUntil: { $gt: nowMs } }, { validUntil: null }] }),
    loadSettings(ctx.db, ctx.school.id),
  ]);
  return {
    boards: countBoards(boards, nowMs),
    teachers: { total: teachers.length, disabled: teachers.filter((teacher) => teacher.disabled).length },
    activeKeys,
    schoolHours: settings.schoolHours,
    autoLockAt: settings.autoLockAt,
    serverTime: nowMs,
  };
}

export function register(router) {
  router.add('GET', '/v1/admin/overview', overview, { auth: 'admin' });
}
