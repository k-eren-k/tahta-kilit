const BLOCKED = (event) => {
  event.preventDefault();
  event.stopPropagation();
  return false;
};

const EVENTS = ['contextmenu', 'dragstart', 'drop', 'selectstart', 'copy', 'cut', 'paste', 'wheel', 'gesturestart', 'gesturechange', 'gestureend', 'touchmove', 'dblclick', 'auxclick'];

export function lockDownPage() {
  for (const name of EVENTS) window.addEventListener(name, BLOCKED, { capture: true, passive: false });
  window.addEventListener('keydown', BLOCKED, { capture: true });
  window.addEventListener('keyup', BLOCKED, { capture: true });
  window.addEventListener('keypress', BLOCKED, { capture: true });
  window.addEventListener('beforeunload', BLOCKED);
  document.addEventListener('visibilitychange', () => window.focus());
  window.addEventListener('blur', () => setTimeout(() => window.focus(), 0));
  history.pushState(null, '', location.href);
  window.addEventListener('popstate', () => history.pushState(null, '', location.href));
}
