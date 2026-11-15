import { randomUUID } from 'node:crypto';
import { encodeToken } from '@tahta/protocol/token.js';
import { activeSigningKey } from './seed.js';
import { invalidateRevokedCache } from './routes/board.js';
import { writeAudit } from './audit.js';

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

export async function issueUsbKey(ctx, { teacher, validDays, durationMinutes, actor, replaceOld = false }) {
  const signingKey = activeSigningKey(ctx.school);
  const nowMs = ctx.now();
  const payload = buildPayload({ teacher, signingKey, nowMs, validDays, durationMinutes });
  const token = encodeToken(payload, signingKey.privateKey);
  if (replaceOld) {
    await ctx.db.usbKeys.updateMany({ teacherId: teacher.id, revokedAt: null }, { $set: { revokedAt: nowMs } });
    invalidateRevokedCache(ctx.db);
  }
  await ctx.db.usbKeys.insert({ jti: payload.jti, teacherId: teacher.id, validFrom: nowMs, validUntil: nowMs + validDays * DAY_MS, revokedAt: null });
  await writeAudit(ctx.db, nowMs, { actor, action: 'usb_key_issued', method: 'usb', meta: { jti: payload.jti, teacher: teacher.username } });
  return { jti: payload.jti, token, fileName: 'anahtar.tkk' };
}
