const queue = [];
let busy = false;
let releaseBack = null;
let listening = false;
let externalHandler = null;
let interceptHandler = null;
let scheduled = false;
let depth = 0;

function drain() {
  if (busy || queue.length === 0) return;
  busy = true;
  queue.shift().run(() => {
    busy = false;
    drain();
  });
}

function scheduleDrain() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    drain();
  });
}

function enqueue(kind, run) {
  queue.push({ kind, run });
  scheduleDrain();
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', () => {
    if (releaseBack) {
      releaseBack();
      return;
    }
    if (depth > 0) depth -= 1;
    if (interceptHandler) interceptHandler();
    else if (externalHandler) externalHandler();
  });
}

export function onExternalBack(handler) {
  externalHandler = handler;
  listen();
}

export function interceptBack(handler) {
  interceptHandler = handler;
  listen();
  return () => {
    if (interceptHandler === handler) interceptHandler = null;
  };
}

export function pushEntry() {
  listen();
  if (queue.length > 0 && queue.at(-1).kind === 'pop') {
    queue.pop();
    return;
  }
  enqueue('push', (done) => {
    depth += 1;
    history.pushState({ tahtaSheet: true }, '');
    done();
  });
}

export function popEntry() {
  listen();
  enqueue('pop', (done) => {
    if (depth <= 0) {
      done();
      return;
    }
    depth -= 1;
    const timer = setTimeout(finish, 900);
    function finish() {
      clearTimeout(timer);
      releaseBack = null;
      done();
    }
    releaseBack = finish;
    history.back();
  });
}
