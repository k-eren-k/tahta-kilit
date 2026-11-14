const BLOCKED = (event) => {
  event.preventDefault();
  event.stopPropagation();
  return false;
};

const EVENTS = ['contextmenu', 'dragstart', 'drop', 'selectstart'];

export function lockDownPage() {
  for (const name of EVENTS) window.addEventListener(name, BLOCKED, { capture: true, passive: false });
  history.pushState(null, '', location.href);
  window.addEventListener('popstate', () => history.pushState(null, '', location.href));
  window.addEventListener('unhandledrejection', (event) => event.preventDefault());
  window.addEventListener('error', (event) => event.preventDefault());
}
