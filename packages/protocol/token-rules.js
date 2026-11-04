import { TokenError, verifyToken } from './token.js';

function checkTimeWindow(payload, nowSeconds) {
  if (payload.v !== 1) return 'bad_version';
  if (payload.exp === undefined) {
    if (payload.typ !== 'usb') return 'missing_exp';
  } else if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || nowSeconds >= payload.exp) {
    return 'expired';
  }
  if (typeof payload.nbf === 'number' && nowSeconds < payload.nbf) return 'not_yet_valid';
  return null;
}

function checkBinding(payload, context) {
  if (!context.allowedTypes.includes(payload.typ)) return 'wrong_type';
  if (payload.typ === 'usb') {
    if (!context.serialHash || payload.ser !== context.serialHash) return 'serial_mismatch';
  } else if (payload.bid !== context.boardId) {
    return 'wrong_board';
  }
  if (context.revokedJtis.has(payload.jti)) return 'revoked';
  return null;
}

export function evaluateToken(token, context) {
  if (!context.clockTrusted) return { ok: false, reason: 'clock_untrusted' };
  let payload;
  try {
    payload = verifyToken(token, context.publicKeys);
  } catch (error) {
    if (error instanceof TokenError) return { ok: false, reason: error.reason };
    return { ok: false, reason: 'malformed' };
  }
  const reason = checkTimeWindow(payload, context.nowSeconds) || checkBinding(payload, context);
  if (reason) return { ok: false, reason, payload };
  return { ok: true, payload };
}
