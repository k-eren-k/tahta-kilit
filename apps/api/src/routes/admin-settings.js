import { ApiError } from '../http.js';
import { writeAudit } from '../audit.js';
import { invalidateSettingsCache, loadSettings } from '../settings-store.js';
import { clock, integer } from '../validate.js';

async function logs(ctx) {
  const limit = Math.min(Number(ctx.query.get('limit')) || 100, 500);
  const entries = await ctx.db.audit.find({}, { sort: { at: -1 }, limit });
  const ids = [...new Set(entries.map((entry) => entry.boardId).filter(Boolean))];
  const boards = ids.length ? await ctx.db.boards.find({ id: { $in: ids } }) : [];
  const names = new Map(boards.map((board) => [board.id, board.className]));
  return { logs: entries.map(({ expireAt, ...entry }) => ({ ...entry, className: names.get(entry.boardId) || null })) };
}

function schoolIdOf(ctx) {
  return ctx.school?.id || ctx.user?.schoolId || 'default';
}

async function getSettings(ctx) {
  return { settings: await loadSettings(ctx.db, schoolIdOf(ctx)) };
}

async function updateSettings(ctx) {
  const schoolId = schoolIdOf(ctx);
  const current = await loadSettings(ctx.db, schoolId);
  const body = ctx.body && typeof ctx.body === 'object' && !Array.isArray(ctx.body) ? ctx.body : {};
  const schoolHours = { ...current.schoolHours, days: [...current.schoolHours.days] };

  if ('schoolHours' in body) {
    if (!body.schoolHours || typeof body.schoolHours !== 'object' || Array.isArray(body.schoolHours)) {
      throw new ApiError(400, 'validation');
    }
    if ('start' in body.schoolHours) schoolHours.start = clock(body.schoolHours.start);
    if ('end' in body.schoolHours) schoolHours.end = clock(body.schoolHours.end);
    if ('days' in body.schoolHours) {
      if (!Array.isArray(body.schoolHours.days)) throw new ApiError(400, 'validation');
      const days = [...new Set(body.schoolHours.days.map((day) => integer(day, { min: 0, max: 6 })))];
      if (!days.length) throw new ApiError(400, 'validation');
      schoolHours.days = days;
    }
  }

  let autoLockAt = current.autoLockAt;
  if ('autoLockAt' in body) {
    autoLockAt = body.autoLockAt === null ? null : clock(body.autoLockAt);
  }

  const settings = { schoolHours, autoLockAt };
  const existing = await ctx.db.settings.findOne({ schoolId });
  if (existing) {
    await ctx.db.settings.update({ schoolId }, { $set: settings });
  } else {
    await ctx.db.settings.insert({ schoolId, ...settings });
  }
  invalidateSettingsCache(ctx.db);
  await writeAudit(ctx.db, ctx.now(), { actor: `admin:${ctx.user.id}`, action: 'settings_updated', method: 'phone', meta: settings });
  return { settings };
}

export function register(router) {
  const admin = { auth: 'admin' };
  router.add('GET', '/v1/admin/logs', logs, admin);
  router.add('GET', '/v1/admin/settings', getSettings, admin);
  router.add('PATCH', '/v1/admin/settings', updateSettings, admin);
}
