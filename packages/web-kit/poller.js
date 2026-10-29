export function startPolling(task, intervalMs) {
  let stopped = false;
  let running = false;
  let timer = null;

  function schedule() {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(tick, intervalMs);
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
  tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

export function changedSince(holder, value) {
  const signature = JSON.stringify(value);
  if (holder.lastSignature === signature) return false;
  holder.lastSignature = signature;
  return true;
}
