import { createHash } from 'node:crypto';
import { signBytes, verifyBytes } from './keys.js';

export class TokenError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

export const toBase64Url = (bytes) => Buffer.from(bytes).toString('base64url');
export const fromBase64Url = (text) => Buffer.from(text, 'base64url');
export const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');

export function encodeToken(payload, privateKey) {
  const raw = Buffer.from(JSON.stringify(payload));
  return `${toBase64Url(raw)}.${toBase64Url(signBytes(raw, privateKey))}`;
}

function splitToken(token) {
  const parts = typeof token === 'string' ? token.trim().split('.') : [];
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new TokenError('malformed');
  return parts;
}

function parsePayload(raw) {
  try {
    const payload = JSON.parse(raw.toString('utf8'));
    if (payload === null || typeof payload !== 'object') throw new TokenError('malformed');
    return payload;
  } catch (error) {
    if (error instanceof TokenError) throw error;
    throw new TokenError('malformed');
  }
}

export function verifyToken(token, publicKeys) {
  const [payloadPart, signaturePart] = splitToken(token);
  const raw = fromBase64Url(payloadPart);
  const payload = parsePayload(raw);
  const key = publicKeys.find((candidate) => candidate.skid === payload.skid);
  if (!key) throw new TokenError('unknown_key');
  if (!verifyBytes(raw, fromBase64Url(signaturePart), key.publicKey)) throw new TokenError('bad_signature');
  return payload;
}
