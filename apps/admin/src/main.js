import '@tahta/web-kit/style.css';
import { createClient, warmServer } from '@tahta/web-kit/api.js';
import { renderForcedPassword, renderLogin, renderServerSetup } from '@tahta/web-kit/auth-views.js';
import { needsServerSetup } from '@tahta/web-kit/server.js';
import { createShell, watchConnectivity } from '@tahta/web-kit/shell.js';
import { T } from '@tahta/web-kit/tr.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { renderBoards } from './boards-tab.js';
import { renderLogs } from './logs.js';
import { renderOverview } from './overview.js';
import { renderPeople } from './people.js';
import { renderSettings } from './settings.js';

const root = document.getElementById('app');
const client = createClient('tahtakilit.admin');
let shell = null;

async function leave() {
  if (shell) shell.destroy();
  shell = null;
  await client.logout();
  start();
}

function openShell() {
  const tab = (id, label, icon, render) => ({ id, label, icon, render: (screen, context) => render(screen, { client, context, onSessionEnd: leave }) });
  shell = createShell({
    root,
    tabs: [
      tab('overview', A.tabOverview, 'overview', renderOverview),
      tab('boards', A.tabBoards, 'boards', renderBoards),
      tab('people', A.tabPeople, 'teachers', renderPeople),
      tab('logs', A.tabLogs, 'logs', renderLogs),
      tab('settings', A.tabSettings, 'settings', renderSettings),
    ],
  });
  shell.go('overview');
}

function start() {
  if (needsServerSetup()) return renderServerSetup(root, { client, onDone: start });
  const session = client.session();
  if (!session || session.role !== 'admin') return renderLogin(root, { role: 'admin', label: T.roleAdmin, client, onDone: start });
  if (session.mustChangePassword) return renderForcedPassword(root, { client, onDone: start, onLogout: leave });
  openShell();
}

watchConnectivity();
warmServer();
start();
