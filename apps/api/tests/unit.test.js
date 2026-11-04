import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateKeyPair } from '@tahta/protocol/keys.js';
import { encodeToken, sha256Hex, verifyToken } from '@tahta/protocol/token.js';
import { evaluateToken } from '@tahta/protocol/token-rules.js';
import { buildSigningString, signRequest, verifyRequestSignature } from '@tahta/protocol/request-signing.js';
import { parseLsblk } from '@tahta/protocol/drives.js';
import { STATES, transition } from '../../../tools/board-simulator/machine.js';
import { inSchoolHours, shouldAutoLock } from '../../../tools/board-simulator/schedule.js';
import { nextDelayMs } from '../../../tools/board-simulator/pacing.js';
import { createAttemptLimiter } from '../../../tools/board-simulator/usb-flow.js';
import { hashPassword, verifyPassword } from '../src/security.js';
import { parseArguments } from '../../usb-writer/writer.js';

const NOW = 1_800_000_000;
const pair = generateKeyPair();
const publicKeys = [{ skid: 'sk1', publicKey: pair.publicKey }];

function context(overrides = {}) {
  return {
    allowedTypes: ['unlock'],
    publicKeys,
    nowSeconds: NOW,
    boardId: 'board-1',
    serialHash: null,
    revokedJtis: new Set(),
    clockTrusted: true,
    ...overrides,
  };
}

function unlockPayload(overrides = {}) {
  return { v: 1, typ: 'unlock', jti: 'j1', skid: 'sk1', bid: 'board-1', sub: 't1', iat: NOW, exp: NOW + 120, dur: 30, ...overrides };
}

describe('token', () => {
  it('imzalı token doğrulanır', () => {
    const token = encodeToken(unlockPayload(), pair.privateKey);
    assert.equal(verifyToken(token, publicKeys).jti, 'j1');
    assert.equal(evaluateToken(token, context()).ok, true);
  });

  it('değiştirilmiş token reddedilir', () => {
    const token = encodeToken(unlockPayload(), pair.privateKey);
    const forged = encodeToken(unlockPayload({ dur: 9999 }), pair.privateKey).split('.')[0] + '.' + token.split('.')[1];
    assert.equal(evaluateToken(forged, context()).reason, 'bad_signature');
  });

  it('başka anahtarla imzalanan token reddedilir', () => {
    const other = generateKeyPair();
    const token = encodeToken(unlockPayload(), other.privateKey);
    assert.equal(evaluateToken(token, context()).reason, 'bad_signature');
  });

  it('bilinmeyen anahtar numarası reddedilir', () => {
    const token = encodeToken(unlockPayload({ skid: 'sk9' }), pair.privateKey);
    assert.equal(evaluateToken(token, context()).reason, 'unknown_key');
  });

  it('bozuk girdiler reddedilir', () => {
    for (const bad of ['', 'abc', 'a.b.c', null, undefined, 42]) {
      assert.equal(evaluateToken(bad, context()).ok, false);
    }
  });

  it('süresi dolan ve henüz başlamayan token reddedilir', () => {
    const expired = encodeToken(unlockPayload({ exp: NOW - 1 }), pair.privateKey);
    assert.equal(evaluateToken(expired, context()).reason, 'expired');
    const early = encodeToken(unlockPayload({ nbf: NOW + 100 }), pair.privateKey);
    assert.equal(evaluateToken(early, context()).reason, 'not_yet_valid');
  });

  it('bitiş zamanı olmayan USB anahtarı süresiz kabul edilir, komut tokenı reddedilir', () => {
    const usb = encodeToken({ v: 1, typ: 'usb', jti: 'usb-unlimited', skid: 'sk1', sub: 't1', ser: sha256Hex('ABC'), iat: NOW, nbf: NOW }, pair.privateKey);
    assert.equal(evaluateToken(usb, context({ allowedTypes: ['usb'], serialHash: sha256Hex('ABC'), nowSeconds: NOW + 100 * 365 * 86400 })).ok, true);
    const command = encodeToken({ v: 1, typ: 'unlock', jti: 'no-exp', skid: 'sk1', bid: 'board-1', iat: NOW }, pair.privateKey);
    assert.equal(evaluateToken(command, context()).reason, 'missing_exp');
  });

  it('başka tahtaya ait token reddedilir', () => {
    const token = encodeToken(unlockPayload({ bid: 'board-2' }), pair.privateKey);
    assert.equal(evaluateToken(token, context()).reason, 'wrong_board');
  });

  it('iptal edilmiş token reddedilir', () => {
    const token = encodeToken(unlockPayload(), pair.privateKey);
    assert.equal(evaluateToken(token, context({ revokedJtis: new Set(['j1']) })).reason, 'revoked');
  });

  it('beklenmeyen tür reddedilir', () => {
    const token = encodeToken(unlockPayload({ typ: 'lock' }), pair.privateKey);
    assert.equal(evaluateToken(token, context()).reason, 'wrong_type');
  });

  it('usb anahtarı seri numarasına bağlıdır', () => {
    const payload = { v: 1, typ: 'usb', jti: 'u1', skid: 'sk1', sub: 't1', ser: sha256Hex('ABC'), iat: NOW, nbf: NOW, exp: NOW + 1000, dur: 60 };
    const token = encodeToken(payload, pair.privateKey);
    const usb = { allowedTypes: ['usb'] };
    assert.equal(evaluateToken(token, context({ ...usb, serialHash: sha256Hex('ABC') })).ok, true);
    assert.equal(evaluateToken(token, context({ ...usb, serialHash: sha256Hex('XYZ') })).reason, 'serial_mismatch');
    assert.equal(evaluateToken(token, context({ ...usb, serialHash: null })).reason, 'serial_mismatch');
  });

  it('saat güvenilir değilse hiçbir token kabul edilmez', () => {
    const token = encodeToken(unlockPayload(), pair.privateKey);
    assert.equal(evaluateToken(token, context({ clockTrusted: false })).reason, 'clock_untrusted');
  });
});

describe('istek imzası', () => {
  const body = Buffer.from('{"state":"locked"}');

  it('doğru imza kabul edilir, değişen gövde reddedilir', () => {
    const headers = signRequest({ method: 'POST', path: '/v1/board/poll', body, privateKey: pair.privateKey, boardId: 'b', nowMs: NOW * 1000 });
    const check = (changedBody, path = '/v1/board/poll') =>
      verifyRequestSignature({ method: 'POST', path, body: changedBody, headers, publicKey: pair.publicKey });
    assert.equal(check(body), true);
    assert.equal(check(Buffer.from('{"state":"unlocked"}')), false);
    assert.equal(check(body, '/v1/board/events'), false);
  });

  it('imza dizesi sabit biçimdedir', () => {
    const text = buildSigningString({ method: 'post', path: '/p', timestamp: 5, nonce: 'n', body: Buffer.from('') });
    assert.equal(text, ['POST', '/p', '5', 'n', sha256Hex('')].join('\n'));
  });
});

describe('durum makinesi', () => {
  const rows = [
    ['boot', 'identity_missing', 'pairing'],
    ['boot', 'identity_present', 'locked'],
    ['pairing', 'paired', 'locked'],
    ['pairing', 'unlock', 'pairing'],
    ['locked', 'unlock', 'unlocked'],
    ['locked', 'lock', 'locked'],
    ['locked', 'identity_removed', 'pairing'],
    ['unlocked', 'lock', 'locked'],
    ['unlocked', 'expired', 'locked'],
    ['unlocked', 'unlock', 'unlocked'],
    ['unlocked', 'identity_removed', 'pairing'],
    ['locked', 'bilinmeyen', 'locked'],
  ];
  for (const [from, event, to] of rows) {
    it(`${from} + ${event} -> ${to}`, () => assert.equal(transition(from, event), to));
  }

  it('tüm durumlar tanımlı', () => assert.deepEqual(Object.values(STATES).sort(), ['boot', 'locked', 'pairing', 'unlocked']));
});

describe('okul saatleri', () => {
  const config = { schoolHours: { start: '08:30', end: '16:00', days: [1, 2, 3, 4, 5] }, autoLockAt: '17:00' };
  const at = (day, hour, minute) => new Date(2026, 9, day, hour, minute).getTime();

  it('hafta içi ders saatinde true, dışında false', () => {
    assert.equal(inSchoolHours(config, at(26, 10, 0)), true);
    assert.equal(inSchoolHours(config, at(26, 7, 0)), false);
    assert.equal(inSchoolHours(config, at(26, 16, 0)), false);
    assert.equal(inSchoolHours(config, at(25, 10, 0)), false);
  });

  it('otomatik kilit sadece saatten önce açılanlar için çalışır', () => {
    assert.equal(shouldAutoLock(config, at(26, 10, 0), at(26, 16, 59)), false);
    assert.equal(shouldAutoLock(config, at(26, 10, 0), at(26, 17, 0)), true);
    assert.equal(shouldAutoLock(config, at(26, 18, 0), at(26, 18, 30)), false);
  });
});

describe('yoklama aralığı', () => {
  const runtime = (state, failures = 0) => ({
    state,
    failures,
    identity: { config: { schoolHours: { start: '08:30', end: '16:00', days: [1, 2, 3, 4, 5] } } },
    clock: { now: () => new Date(2026, 9, 26, 10, 0).getTime() },
  });

  it('kilitliyken okul saatinde 5 sn, açıkken 20 sn', () => {
    assert.equal(nextDelayMs(runtime('locked')), 5000);
    assert.equal(nextDelayMs(runtime('unlocked')), 20_000);
    assert.equal(nextDelayMs({ ...runtime('unlocked'), waitMs: 8000 }), 150);
    assert.equal(nextDelayMs({ ...runtime('locked'), waitMs: 8000 }), 150);
  });

  it('hatada üstel geri çekilme en fazla 60 sn + sapma', () => {
    const first = nextDelayMs(runtime('locked', 1));
    const huge = nextDelayMs(runtime('locked', 50));
    assert.ok(first >= 4000 && first <= 4800 + 1);
    assert.ok(huge >= 60_000 && huge <= 72_000);
  });
});

describe('usb deneme sınırı', () => {
  it('5 hatadan sonra 60 sn bekletir', () => {
    const limiter = createAttemptLimiter();
    for (let index = 0; index < 5; index += 1) limiter.fail(1000);
    assert.equal(limiter.blocked(1000), true);
    assert.equal(limiter.blocked(61_000), false);
  });
});

describe('yardımcılar', () => {
  it('lsblk çıktısını ayrıştırır', () => {
    const text = JSON.stringify({
      blockdevices: [
        { name: 'sda', serial: 'DISK1', tran: 'sata', mountpoint: null, children: [] },
        { name: 'sdb', serial: ' USB9 ', tran: 'usb', mountpoint: null, children: [{ name: 'sdb1', mountpoint: '/media/x' }] },
      ],
    });
    assert.deepEqual(parseLsblk(text), [{ name: 'sdb', serial: 'USB9', mountpoints: ['/media/x'] }]);
  });

  it('parola özeti doğrulanır', () => {
    const stored = hashPassword('gizli-parola');
    assert.equal(verifyPassword('gizli-parola', stored), true);
    assert.equal(verifyPassword('yanlis', stored), false);
    assert.equal(verifyPassword('x', 'bozuk'), false);
  });

  it('komut satırı seçeneklerini ayrıştırır', () => {
    const parsed = parseArguments(['issue', '--api', 'http://x', '--days', '5']);
    assert.deepEqual(parsed, { positional: ['issue'], options: { api: 'http://x', days: '5' } });
  });
});
