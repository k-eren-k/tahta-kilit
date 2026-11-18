import { h, mount } from './dom.js';
import { icon } from './icons.js';
import { getServerUrl, needsServerSetup } from './server.js';
import { closeAllSheets } from './sheet.js';
import { T } from './tr.js';

export function watchConnectivity() {
  const bar = h('div', { class: 'offline-bar', role: 'status' }, T.offlineBanner);
  document.body.prepend(bar);
  let verifyTimer = null;
  const setOffline = (offline) => {
    if (!offline) clearTimeout(verifyTimer);
    document.body.classList.toggle('is-offline', Boolean(offline));
  };
  const verifyOnline = () => {
    if (needsServerSetup()) return;
    fetch(`${getServerUrl()}/v1/health`, { cache: 'no-store' })
      .then((res) => {
        if (res && res.ok) setOffline(false);
      })
      .catch(() => null);
  };
  window.addEventListener('online', () => setOffline(false));
  window.addEventListener('offline', () => {
    setOffline(true);
    clearTimeout(verifyTimer);
    verifyTimer = setTimeout(verifyOnline, 1500);
  });
  window.addEventListener('tahta:network', (event) => {
    if (event.detail === true) setOffline(false);
  });
  window.addEventListener('unhandledrejection', (event) => {
    event.preventDefault();
  });
  window.addEventListener('error', (event) => {
    event.preventDefault();
  });
}

export function createShell({ root, tabs, profile = null }) {
  const scrollMemory = new Map();
  const leaving = [];
  const host = h('div', { class: 'screen-host' });
  const fab = h('button', { type: 'button', class: 'fab', hidden: true });
  const buttons = new Map(tabs.map((tab) => [tab.id, h('button', { type: 'button', class: 'tab', onClick: () => go(tab.id) }, h('span', { class: 'tab-icon' }, icon(tab.icon)), h('span', { class: 'tab-label' }, tab.label))]));
  const bar = h('nav', { class: 'tabbar', 'aria-label': T.appName }, h('div', { class: 'tabbar-inner' }, ...buttons.values()));
  const profileButton = profile ? h('button', { type: 'button', class: 'profile-btn', 'aria-label': profile.label, onClick: profile.onClick }, icon('account')) : null;
  let activeId = null;

  function setFab(spec, screen) {
    fab.hidden = !spec;
    document.body.classList.toggle('has-fab', Boolean(spec));
    if (screen) screen.classList.toggle('screen-fab', Boolean(spec));
    if (!spec) return;
    fab.replaceChildren(icon(spec.icon || 'plus'), spec.label);
    fab.onclick = spec.onClick;
  }

  function runLeaving() {
    while (leaving.length) {
      try {
        leaving.pop()();
      } catch (error) {
        console.error(error);
      }
    }
  }

  function go(id, params = {}) {
    const tab = tabs.find((entry) => entry.id === id);
    if (!tab) return;
    closeAllSheets();
    if (activeId === id && !params.force) return window.scrollTo({ top: 0, behavior: 'smooth' });
    if (activeId) scrollMemory.set(activeId, window.scrollY);
    runLeaving();
    activeId = id;
    for (const [key, button] of buttons) button.setAttribute('aria-current', key === id ? 'page' : 'false');
    const screen = h('main', { class: 'screen fade-in' });
    host.replaceChildren(screen);
    setFab(null, screen);
    const context = { go, params, onLeave: (callback) => leaving.push(callback), fab: (spec) => setFab(spec, screen) };
    const result = tab.render(screen, context);
    if (typeof result === 'function') leaving.push(result);
    window.scrollTo(0, scrollMemory.get(id) || 0);
  }

  function destroy() {
    runLeaving();
    closeAllSheets();
    setFab(null);
    document.body.classList.remove('has-tabbar', 'has-profile');
  }

  document.body.classList.add('has-tabbar');
  document.body.classList.toggle('has-profile', Boolean(profile));
  mount(root, host, fab, bar, profileButton);
  return { go, destroy, active: () => activeId };
}
