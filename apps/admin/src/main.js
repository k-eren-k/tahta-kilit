import '@tahta/web-kit/style.css';
import { createClient } from '@tahta/web-kit/api.js';
import { renderChangePassword, renderLogin, renderServerSetup } from '@tahta/web-kit/auth-views.js';
import { needsServerSetup } from '@tahta/web-kit/server.js';
import { h, mount, watchConnectivity } from '@tahta/web-kit/dom.js';
import { T } from '@tahta/web-kit/tr.js';
import { icon } from '@tahta/web-kit/icons.js';
import { navBar } from '@tahta/web-kit/widgets.js';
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
const TITLES = { overview: 'Özet', boards: 'Tahtalar', teachers: 'Öğretmenler', keys: 'Flash Anahtarlar', logs: 'Günlük', settings: 'Ayarlar' };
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
  const top = navBar(TITLES[activeId], session.user && session.user.fullName ? session.user.fullName : '',
    h('button', { class: 'nav-link', onClick: () => openPassword(activeId) }, T.myPassword),
    h('button', { class: 'nav-link', onClick: logoutNow }, T.logout));
  mount(root, h('main', { class: 'page' }, top, content), h('nav', { class: 'tabs' }, ...buttons));
  const render = TABS.find(([id]) => id === activeId)[2];
  const result = render(content, { client, go: renderShell });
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
start();
