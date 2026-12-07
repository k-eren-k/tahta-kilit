import { randomBytes } from 'node:crypto';
import { signBytes, verifyBytes } from './keys.js';
import { sha256Hex, toBase64Url, fromBase64Url } from './token.js';

export function buildSigningString({ method, path, timestamp, nonce, body }) {
  return [method.toUpperCase(), path, String(timestamp), nonce, sha256Hex(body)].join('\n');
}

export function signRequest({ method, path, body, privateKey, boardId, nowMs }) {
  const timestamp = Math.floor(nowMs / 1000);
  const nonce = randomBytes(12).toString('base64url');
  const signingString = buildSigningString({ method, path, timestamp, nonce, body });
  const signature = toBase64Url(signBytes(Buffer.from(signingString), privateKey));
  return {
    'x-board-id': boardId,
    'x-timestamp': String(timestamp),
    'x-nonce': nonce,
    'x-signature': signature,
  };
}

export function verifyRequestSignature({ method, path, body, headers, publicKey }) {
  const timestamp = headers['x-timestamp'];
  const nonce = headers['x-nonce'];
  const signature = headers['x-signature'];
  if (!timestamp || !nonce || !signature) return false;
  const signingString = buildSigningString({ method, path, timestamp, nonce, body });
  return verifyBytes(Buffer.from(signingString), fromBase64Url(signature), publicKey);
}
