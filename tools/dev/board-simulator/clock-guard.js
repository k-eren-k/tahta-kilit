import { readJson, writeJson } from './store.js';

const TOLERANCE_MS = 15 * 60 * 1000;
const SAVE_INTERVAL_MS = 30_000;

export function createClockGuard({ file, systemNow }) {
  const saved = readJson(file, { offset: 0, lastKnown: 0 });
  let offset = saved.offset;
  let lastKnown = saved.lastKnown;
  let lastSavedAt = 0;

  const now = () => systemNow() + offset;

  function save(force = false) {
    if (!force && systemNow() - lastSavedAt < SAVE_INTERVAL_MS) return;
    lastSavedAt = systemNow();
    writeJson(file, { offset, lastKnown });
  }

  return {
    now,
    trusted: () => now() >= lastKnown - TOLERANCE_MS,
    observeServerTime(serverMs) {
      offset = serverMs - systemNow();
      lastKnown = serverMs;
      save(true);
    },
    touch() {
      lastKnown = Math.max(lastKnown, now());
      save();
    },
  };
}
