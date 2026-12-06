const listeners = new Set();
let timer = null;

function runAll() {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch (error) {
      console.error(error);
    }
  }
}

function schedule() {
  timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
}

function tick() {
  timer = null;
  if (listeners.size) schedule();
  if (!document.hidden) runAll();
}

export function onTick(listener) {
  listeners.add(listener);
  if (timer === null) schedule();
  listener();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) runAll();
});
