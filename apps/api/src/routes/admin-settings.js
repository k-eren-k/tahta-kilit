import { writeAudit } from '../audit.js';
import { ApiError } from '../http.js';
import { loadSettings } from '../settings-store.js';
import { clock, integer, optional } from '../validate.js';

function schoolHours(value) {
  if (!value || typeof value !== 'object') throw new ApiError(400, 'validation');
  const days = Array.isArray(value.days) ? value.days : [];
  if (!days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)) throw new ApiError(400, 'validation');
  return { start: clock(value.start), end: clock(value.end), days };
}

async function read(ctx) {
  return { settings: await loadSettings(ctx.db, ctx.school.id) };
}

function collectChanges(body) {
  const changes = {};
  const max = optional(body.maxUnlockMinutes, (value) => integer(value, { min: 5, max: 720 }));
  const fallback = optional(body.defaultUnlockMinutes, (value) => integer(value, { min: 1, max: 720 }));
  const hours = optional(body.schoolHours, schoolHours);
  const autoLock = optional(body.autoLockAt, clock);
  if (max !== undefined) changes.maxUnlockMinutes = max;
  if (fallback !== undefined) changes.defaultUnlockMinutes = fallback;
  if (hours !== undefined) changes.schoolHours = hours;
  if (autoLock !== undefined) changes.autoLockAt = autoLock;
  return changes;
}

async function update(ctx) {
  const current = await loadSettings(ctx.db, ctx.school.id);
  const merged = { ...current, ...collectChanges(ctx.body) };
  merged.defaultUnlockMinutes = Math.min(merged.defaultUnlockMinutes, merged.maxUnlockMinutes);
  await ctx.db.settings.update({ schoolId: ctx.school.id }, { $set: merged });
  await writeAudit(ctx.db, ctx.now(), { actor: `admin:${ctx.user.id}`, action: 'settings_updated' });
  return { settings: merged };
}

async function logs(ctx) {
  const limit = Math.min(Number(ctx.query.get('limit')) || 100, 500);
  const entries = await ctx.db.audit.find({}, { sort: { at: -1 }, limit });
  const ids = [...new Set(entries.map((entry) => entry.boardId).filter(Boolean))];
  const boards = ids.length ? await ctx.db.boards.find({ id: { $in: ids } }) : [];
  const names = new Map(boards.map((board) => [board.id, board.className]));
  return { logs: entries.map(({ expireAt, ...entry }) => ({ ...entry, className: names.get(entry.boardId) || null })) };
}

export function register(router) {
  const admin = { auth: 'admin' };
  router.add('GET', '/v1/admin/settings', read, admin);
  router.add('PATCH', '/v1/admin/settings', update, admin);
  router.add('GET', '/v1/admin/logs', logs, admin);
}
