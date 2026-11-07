export const NEVER_MS = 4_102_444_800_000;
const NOTICE_MS = 6000;

export function unlockOpen(rt) {
  rt.unlockedAt = rt.clock.now();
  rt.unlockedUntil = NEVER_MS;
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
