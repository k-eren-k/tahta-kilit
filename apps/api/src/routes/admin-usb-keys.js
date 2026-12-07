import { ApiError } from '../http.js';
import { issueUsbKey } from '../boards/usb-key-issue.js';
import { invalidateRevokedCache } from './board.js';
import { writeAudit } from '../audit.js';
import { integer } from '../validate.js';

function keyStatus(key, nowMs) {
  if (key.revokedAt) return 'revoked';
  return nowMs >= key.validUntil ? 'expired' : 'active';
}

function describeKey(key, teachers, nowMs) {
  return {
    jti: key.jti,
    teacherId: key.teacherId,
    teacherName: teachers.get(key.teacherId) || '-',
    validFrom: key.validFrom,
    validUntil: key.validUntil,
    status: keyStatus(key, nowMs),
  };
}

async function list(ctx) {
  const [keys, teachers] = await Promise.all([ctx.db.usbKeys.find({}, { sort: { validFrom: -1 } }), ctx.db.teachers.find({})]);
  const names = new Map(teachers.map((teacher) => [teacher.id, teacher.fullName]));
  return { keys: keys.map((key) => describeKey(key, names, ctx.now())) };
}

async function findActiveTeacher(ctx) {
  const teacher = await ctx.db.teachers.findOne({ id: ctx.body.teacherId });
  if (!teacher || teacher.disabled) throw new ApiError(404, 'not_found');
  return teacher;
}

async function issue(ctx) {
  const teacher = await findActiveTeacher(ctx);
  const validDays = integer(ctx.body.validDays, { min: 1, max: 365, fallback: 365 });
  const durationMinutes = 0;
  return issueUsbKey(ctx, { teacher, validDays, durationMinutes, actor: `admin:${ctx.user.id}` });
}

async function revoke(ctx) {
  const key = await ctx.db.usbKeys.findOne({ jti: ctx.params.jti });
  if (!key) throw new ApiError(404, 'not_found');
  await ctx.db.usbKeys.update({ jti: key.jti, revokedAt: null }, { $set: { revokedAt: ctx.now() } });
  invalidateRevokedCache(ctx.db);
  await writeAudit(ctx.db, ctx.now(), { actor: `admin:${ctx.user.id}`, action: 'usb_key_revoked', method: 'usb', meta: { jti: key.jti } });
  return { ok: true };
}

export function register(router) {
  const admin = { auth: 'admin' };
  router.add('GET', '/v1/admin/usb-keys', list, admin);
  router.add('POST', '/v1/admin/usb-keys/issue', issue, admin);
  router.add('POST', '/v1/admin/usb-keys/:jti/revoke', revoke, admin);
}
