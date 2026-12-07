import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateKeyPair, signBytes } from '@tahta/protocol/keys.js';
import { buildSigningString } from '@tahta/protocol/request-signing.js';
import { encodeToken, sha256Hex, toBase64Url } from '@tahta/protocol/token.js';

const school = generateKeyPair();
const board = generateKeyPair();
const unlockPayload = { v: 1, typ: 'unlock', jti: 'jti-unlock-1', skid: 'sk1', bid: 'board-1', sub: 'teacher-1', src: 'phone', iat: 1000, exp: 1120, dur: 45 };
const usbPayload = { v: 1, typ: 'usb', jti: 'jti-usb-1', skid: 'sk1', sub: 'teacher-1', ser: sha256Hex('SERIAL-1'), iat: 1000, nbf: 1000, exp: 99999, dur: 480 };
const request = { method: 'POST', path: '/v1/board/poll', timestamp: '1700000000', nonce: 'fixed-nonce', body: '{"state":"locked","unlockedUntil":null}' };
const signingString = buildSigningString({ ...request, body: Buffer.from(request.body) });

const vectors = {
  school,
  board,
  unlock: { payload: unlockPayload, token: encodeToken(unlockPayload, school.privateKey) },
  usb: { payload: usbPayload, token: encodeToken(usbPayload, school.privateKey), serial: 'SERIAL-1' },
  request: { ...request, signingString, signature: toBase64Url(signBytes(Buffer.from(signingString), board.privateKey)) },
  sha256: { input: 'merhaba', hex: sha256Hex('merhaba') },
};
writeFileSync(resolve(import.meta.dirname, '..', '..', 'shared', 'rust', 'common', 'tests', 'vectors.json'), `${JSON.stringify(vectors, null, 2)}\n`);
console.log('vectors.json yazıldı');
