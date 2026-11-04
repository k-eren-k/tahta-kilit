const MAX_UNLOCK_MINUTES = 720;
const NOTICE_MS = 6000;

export function unlockFor(rt, minutes) {
  const nowMs = rt.clock.now();
  const bounded = Math.min(Math.max(Number(minutes) || 0, 1), MAX_UNLOCK_MINUTES);
  rt.unlockedAt = nowMs;
  rt.unlockedUntil = nowMs + bounded * 60_000;
  rt.dispatch('unlock');
}

export function unlockIndefinitely(rt) {
  rt.unlockedAt = rt.clock.now();
  rt.unlockedUntil = 0;
  rt.dispatch('unlock');
}

export function lockNow(rt) {
  rt.unlockedAt = 0;
  rt.unlockedUntil = 0;
  rt.dispatch('lock');
}

export function setNotice(rt, kind) {
  rt.notice = { kind, until: rt.clock.now() + NOTICE_MS };
}
