import { inSchoolHours } from './schedule.js';

const HELD_MS = 150;
const PAIRING_MS = 2000;
const LOCKED_SCHOOL_MS = 5000;
const LOCKED_IDLE_MS = 60_000;
const UNLOCKED_MS = 20_000;
const BACKOFF_BASE_MS = 2000;
const BACKOFF_MAX_MS = 60_000;

function backoff(failures) {
  const base = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.min(failures, 10));
  return base + Math.random() * base * 0.2;
}

export function nextDelayMs(rt) {
  if (rt.failures > 0) return backoff(rt.failures);
  if (rt.state === 'pairing' || rt.state === 'boot') return PAIRING_MS;
  const held = rt.waitMs > 0;
  if (rt.state === 'unlocked') return held ? HELD_MS : UNLOCKED_MS;
  const config = rt.identity && rt.identity.config;
  if (!inSchoolHours(config, rt.clock.now())) return LOCKED_IDLE_MS;
  return held ? HELD_MS : LOCKED_SCHOOL_MS;
}
