const BLOCKED = (event) => {
  event.preventDefault();
  event.stopPropagation();
  return false;
};

const EVENTS = ['contextmenu', 'dragstart', 'drop', 'selectstart', 'touchmove', 'gesturestart', 'gesturechange', 'gestureend', 'wheel'];

function onKeyDown(event) {
  if (
    event.altKey ||
    event.metaKey ||
    event.ctrlKey ||
    /^F\d{1,2}$/.test(event.key) ||
    event.key === 'Tab' ||
    event.key === 'ContextMenu' ||
    event.key === 'BrowserBack' ||
    event.key === 'BrowserForward'
  ) {
    BLOCKED(event);
  }
}

export function lockDownPage() {
  for (const name of EVENTS) window.addEventListener(name, BLOCKED, { capture: true, passive: false });
  window.addEventListener('keydown', onKeyDown, { capture: true, passive: false });
  history.pushState(null, '', location.href);
  window.addEventListener('popstate', () => history.pushState(null, '', location.href));
  window.addEventListener('unhandledrejection', (event) => event.preventDefault());
  window.addEventListener('error', (event) => event.preventDefault());
}
