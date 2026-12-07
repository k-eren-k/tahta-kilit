import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { evaluateToken } from '@tahta/protocol/token-rules.js';
import { sha256Hex } from '@tahta/protocol/token.js';
import { normalizeSerial } from '@tahta/protocol/drives.js';
import { setNotice, unlockOpen } from './lock-actions.js';

const MAX_FAILURES = 5;
const BLOCK_MS = 60_000;
const KEY_PATHS = [
  ['.tahtakilit', 'anahtar.tkk'],
  ['tahtakilit', 'anahtar.tkk'],
  ['anahtar.tkk'],
];
const MAX_KEY_BYTES = 4096;

export function defaultReadKeyFile(mountpoint) {
  for (const parts of KEY_PATHS) {
    try {
      const content = readFileSync(join(mountpoint, ...parts));
      if (content.length > 0 && content.length <= MAX_KEY_BYTES) return content.toString('utf8');
    } catch {}
  }
  return null;
}

export function createAttemptLimiter() {
  let failures = 0;
  let blockedUntil = 0;
  return {
    blocked: (nowMs) => nowMs < blockedUntil,
    fail(nowMs) {
      failures += 1;
      if (failures < MAX_FAILURES) return;
      failures = 0;
      blockedUntil = nowMs + BLOCK_MS;
    },
    reset() {
      failures = 0;
    },
  };
}

function recordEvent(rt, action, payload, reason) {
  rt.events.push({ action, at: rt.clock.now(), jti: payload ? payload.jti : '', reason: reason || '' });
}

function tryDrive(rt, drive, mountpoint, limiter) {
  const content = rt.readKeyFile(mountpoint);
  if (content === null) return;
  const result = evaluateToken(content, {
    allowedTypes: ['usb'],
    publicKeys: rt.identity.config.signingKeys,
    nowSeconds: Math.floor(rt.clock.now() / 1000),
    boardId: rt.identity.boardId,
    serialHash: sha256Hex(normalizeSerial(drive.serial)),
    revokedJtis: rt.revoked,
    clockTrusted: rt.clock.trusted(),
  });
  if (!result.ok) {
    limiter.fail(rt.clock.now());
    recordEvent(rt, 'usb_unlock_failed', result.payload, result.reason);
    setNotice(rt, 'usb_denied');
    return;
  }
  limiter.reset();
  recordEvent(rt, 'usb_unlock', result.payload);
  unlockOpen(rt);
}

export function createUsbStep(limiter = createAttemptLimiter()) {
  const processed = new Set();
  return function usbStep(rt) {
    if (!rt.identity || !rt.identity.boardId) return;
    const found = [];
    for (const drive of rt.usbProvider()) {
      for (const mountpoint of drive.mountpoints) found.push({ drive, mountpoint, id: `${drive.serial}|${mountpoint}` });
    }
    const present = new Set(found.map((entry) => entry.id));
    for (const id of processed) {
      if (!present.has(id)) processed.delete(id);
    }
    if (rt.state !== 'locked') return;
    for (const entry of found) {
      if (processed.has(entry.id)) continue;
      if (limiter.blocked(rt.clock.now())) return setNotice(rt, 'usb_blocked');
      processed.add(entry.id);
      tryDrive(rt, entry.drive, entry.mountpoint, limiter);
      if (rt.state !== 'locked') return;
    }
  };
}
