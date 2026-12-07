import { randomUUID } from 'node:crypto';
import { encodeToken } from '@tahta/protocol/token.js';
import { activeSigningKey } from '../seed.js';
import { invalidateRevokedCache } from '../routes/board.js';
import { writeAudit } from '../audit.js';
import { ApiError } from '../http.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function buildPayload({ teacher, signingKey, nowMs, validDays, durationMinutes }) {
  const issuedAt = Math.floor(nowMs / 1000);
  return {
    v: 1,
    typ: 'usb',
    jti: randomUUID(),
    skid: signingKey.skid,
    sub: teacher.id,
    iat: issuedAt,
    nbf: Math.max(0, issuedAt - 86400),
    exp: issuedAt + validDays * 86400,
    dur: durationMinutes,
  };
}

export async function issueUsbKey(ctx, { teacher, validDays, durationMinutes, actor, replaceOld = false, prepare = false }) {
  const signingKey = activeSigningKey(ctx.school);
  const nowMs = ctx.now();
  const payload = buildPayload({ teacher, signingKey, nowMs, validDays, durationMinutes });
  const token = encodeToken(payload, signingKey.privateKey);
  const ordered = await ctx.db.teachers.findOneAndUpdate({ id: teacher.id }, { $inc: { usbKeySequence: 1 } });
  if (!ordered) throw new ApiError(404, 'not_found');
  const key = { jti: payload.jti, teacherId: teacher.id, sequence: ordered.usbKeySequence, validFrom: nowMs, validUntil: nowMs + validDays * DAY_MS, revokedAt: null, pending: prepare };
  await ctx.db.usbKeys.insert(key);
  if (replaceOld && !prepare) await activateUsbKey(ctx, teacher.id, key.jti);
  await writeAudit(ctx.db, nowMs, { actor, action: 'usb_key_issued', method: 'usb', meta: { jti: payload.jti, teacher: teacher.username } });
  return { jti: payload.jti, token, fileName: 'anahtar.tkk', ...(prepare ? { pending: true } : {}) };
}

export async function activateUsbKey(ctx, teacherId, jti) {
  const nowMs = ctx.now();
  const key = await ctx.db.usbKeys.findOne({ jti, teacherId, revokedAt: null, validUntil: { $gt: nowMs } });
  if (!key || !key.sequence) throw new ApiError(404, 'not_found');
  const teacher = await ctx.db.teachers.findOneAndUpdate({ id: teacherId, $or: [
    { activeUsbKeySequence: { $exists: false } }, { activeUsbKeySequence: { $lte: key.sequence } },
  ] }, { $set: { activeUsbKeySequence: key.sequence } });
  if (!teacher) throw new ApiError(409, 'usb_key_superseded');
  await ctx.db.usbKeys.update({ jti, revokedAt: null }, { $set: { pending: false } });
  await ctx.db.usbKeys.updateMany({ teacherId, revokedAt: null, pending: { $ne: true }, $or: [
    { sequence: { $exists: false } }, { sequence: { $lt: key.sequence } },
  ] }, { $set: { revokedAt: nowMs } });
  invalidateRevokedCache(ctx.db);
  ctx.log('usb_key_activated');
  return { ok: true };
}
