import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { sha256Hex, toBase64Url, fromBase64Url } from '@tahta/protocol/token.js';

const ACCESS_LIFETIME_SECONDS = 15 * 60;
export const REFRESH_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password, stored) {
  const [scheme, saltText, hashText] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltText || !hashText) return false;
  const expected = Buffer.from(hashText, 'base64');
  const actual = scryptSync(password, Buffer.from(saltText, 'base64'), expected.length);
  return timingSafeEqual(actual, expected);
}

function mac(secret, data) {
  return createHmac('sha256', secret).update(data).digest();
}

export function issueAccessToken(secret, { sub, role }, nowSeconds) {
  const body = toBase64Url(JSON.stringify({ sub, role, exp: nowSeconds + ACCESS_LIFETIME_SECONDS }));
  return `${body}.${toBase64Url(mac(secret, body))}`;
}

export function readAccessToken(secret, token, nowSeconds) {
  const [body, signature] = String(token).split('.');
  if (!body || !signature) return null;
  const expected = mac(secret, body);
  const actual = fromBase64Url(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const payload = JSON.parse(fromBase64Url(body).toString('utf8'));
  return nowSeconds < payload.exp ? payload : null;
}

export function newRefreshToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: sha256Hex(token) };
}

export const hashRefreshToken = sha256Hex;

export function temporaryPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = randomBytes(8);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

export function pairingCode() {
  return String(randomBytes(4).readUInt32BE() % 1_000_000).padStart(6, '0');
}
