import { randomUUID } from 'node:crypto';
import { ApiError } from '../http.js';
import { encodeToken, sha256Hex } from '@tahta/protocol/token.js';
import { normalizeSerial } from '@tahta/protocol/drives.js';
import { activeSigningKey } from '../seed.js';
import { writeAudit } from '../audit.js';
import { text } from '../validate.js';

function keyStatus(key, nowMs) {
  if (key.revokedAt) return 'revoked';
  return key.validUntil !== null && key.validUntil !== undefined && nowMs >= key.validUntil ? 'expired' : 'active';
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

function buildPayload({ teacher, serial, signingKey, nowMs }) {
  const issuedAt = Math.floor(nowMs / 1000);
  return {
    v: 1,
    typ: 'usb',
    jti: randomUUID(),
    skid: signingKey.skid,
    sub: teacher.id,
    ser: sha256Hex(serial),
    iat: issuedAt,
    nbf: issuedAt,
  };
}

async function issue(ctx) {
  const teacher = await findActiveTeacher(ctx);
  const serial = normalizeSerial(text(ctx.body.serialNumber, { min: 3, max: 100 }));
  const signingKey = activeSigningKey(ctx.school);
  const nowMs = ctx.now();
  const payload = buildPayload({ teacher, serial, signingKey, nowMs });
  const token = encodeToken(payload, signingKey.privateKey);
  await ctx.db.usbKeys.insert({
    jti: payload.jti,
    teacherId: teacher.id,
    serialHash: payload.ser,
    validFrom: nowMs,
    validUntil: null,
    revokedAt: null,
  });
  await writeAudit(ctx.db, nowMs, { actor: `admin:${ctx.user.id}`, action: 'usb_key_issued', method: 'usb', meta: { jti: payload.jti, teacher: teacher.username } });
  return { jti: payload.jti, token, fileName: 'anahtar.tkk' };
}

async function revoke(ctx) {
  const key = await ctx.db.usbKeys.findOne({ jti: ctx.params.jti });
  if (!key) throw new ApiError(404, 'not_found');
  await ctx.db.usbKeys.update({ jti: key.jti, revokedAt: null }, { $set: { revokedAt: ctx.now() } });
  await writeAudit(ctx.db, ctx.now(), { actor: `admin:${ctx.user.id}`, action: 'usb_key_revoked', method: 'usb', meta: { jti: key.jti } });
  return { ok: true };
}

export function register(router) {
  const admin = { auth: 'admin' };
  router.add('GET', '/v1/admin/usb-keys', list, admin);
  router.add('POST', '/v1/admin/usb-keys/issue', issue, admin);
  router.add('POST', '/v1/admin/usb-keys/:jti/revoke', revoke, admin);
}
