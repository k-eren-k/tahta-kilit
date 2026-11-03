const queue = [];
let busy = false;
let releaseBack = null;
let listening = false;
let externalHandler = null;

function drain() {
  if (busy || queue.length === 0) return;
  busy = true;
  queue.shift()(() => {
    busy = false;
    drain();
  });
}

function enqueue(operation) {
  queue.push(operation);
  drain();
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', () => {
    if (releaseBack) releaseBack();
    else if (externalHandler) externalHandler();
  });
}

export function onExternalBack(handler) {
  externalHandler = handler;
  listen();
}

export function pushEntry() {
  listen();
  enqueue((done) => {
    history.pushState({ tahtaSheet: true }, '');
    done();
  });
}

export function popEntry() {
  listen();
  enqueue((done) => {
    const timer = setTimeout(finish, 450);
    function finish() {
      clearTimeout(timer);
      releaseBack = null;
      done();
    }
    releaseBack = finish;
    history.back();
  });
}
