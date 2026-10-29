import '@tahta/web-kit/style.css';
import { createClient, warmServer } from '@tahta/web-kit/api.js';
import { renderChangePassword, renderLogin, renderServerSetup } from '@tahta/web-kit/auth-views.js';
import { needsServerSetup } from '@tahta/web-kit/server.js';
import { h, mount, watchConnectivity } from '@tahta/web-kit/dom.js';
import { T } from '@tahta/web-kit/tr.js';
import { icon } from '@tahta/web-kit/icons.js';
import { renderOverview } from './overview.js';
import { renderBoards } from './boards.js';
import { renderTeachers } from './teachers.js';
import { renderKeys } from './keys.js';
import { renderLogs } from './logs.js';
import { renderSettings } from './settings.js';

const root = document.getElementById('app');
const client = createClient('tahtakilit.admin');
const TABS = [
  ['overview', T.tabOverview, renderOverview],
  ['boards', T.tabBoards, renderBoards],
  ['teachers', T.tabTeachers, renderTeachers],
  ['keys', T.tabKeys, renderKeys],
  ['logs', T.tabLogs, renderLogs],
  ['settings', T.tabSettings, renderSettings],
];
let cleanup = null;

function stopCurrent() {
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
}

function renderShell(activeId) {
  stopCurrent();
  const session = client.session();
  const content = h('div', { class: 'stack fade-in' });
  const buttons = TABS.map(([id, label]) =>
    h('button', { class: 'tab', 'aria-current': id === activeId ? 'page' : false, onClick: () => renderShell(id) }, h('span', { class: 'tab-icon' }, icon(id)), label),
  );
  mount(root, h('main', { class: 'page' }, content), h('nav', { class: 'tabs' }, ...buttons));
  const render = TABS.find(([id]) => id === activeId)[2];
  const result = render(content, { client, go: renderShell, account: { name: session.user && session.user.fullName, onPassword: () => openPassword(activeId), onLogout: logoutNow } });
  cleanup = typeof result === 'function' ? result : null;
}

function openPassword(activeId) {
  stopCurrent();
  const back = () => renderShell(activeId);
  renderChangePassword(root, { client, onDone: back, onCancel: back });
}

async function logoutNow() {
  stopCurrent();
  await client.logout();
  start();
}

function start() {
  if (needsServerSetup()) return renderServerSetup(root, { client, onDone: start });
  const session = client.session();
  if (!session || session.role !== 'admin') return renderLogin(root, { title: 'Yönetici Girişi', role: 'admin', client, onDone: start });
  if (session.mustChangePassword) return renderChangePassword(root, { client, onDone: start });
  return renderShell('overview');
}

watchConnectivity();
warmServer();
start();
