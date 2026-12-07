const DEFAULT_BOOST_MS = 15_000;
const DEFAULT_FAST_MS = 600;

export function startPolling(task, intervalMs) {
  let stopped = false;
  let running = false;
  let timer = null;
  let boostUntil = 0;
  let fastMs = DEFAULT_FAST_MS;

  function delay() {
    return Date.now() < boostUntil ? Math.min(fastMs, intervalMs) : intervalMs;
  }

  function schedule() {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(tick, delay());
  }

  async function tick() {
    if (stopped) return;
    if (running || document.hidden) return schedule();
    running = true;
    try {
      await task();
    } finally {
      running = false;
      schedule();
    }
  }

  function onVisible() {
    if (document.hidden) return;
    clearTimeout(timer);
    tick();
  }

  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onVisible);
  window.addEventListener('focus', onVisible);
  tick();

  function stop() {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onVisible);
    window.removeEventListener('focus', onVisible);
  }

  stop.nudge = (durationMs = DEFAULT_BOOST_MS, fast = DEFAULT_FAST_MS) => {
    boostUntil = Date.now() + durationMs;
    fastMs = fast;
    if (running || stopped) return;
    clearTimeout(timer);
    timer = setTimeout(tick, Math.min(fast, 300));
  };

  stop.now = () => {
    if (running || stopped) return;
    clearTimeout(timer);
    tick();
  };

  return stop;
}

export function changedSince(holder, value) {
  const signature = JSON.stringify(value);
  if (holder.lastSignature === signature) return false;
  holder.lastSignature = signature;
  return true;
}
