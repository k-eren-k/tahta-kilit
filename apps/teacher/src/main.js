import '@tahta/web-kit/style.css';
import { createClient, warmServer } from '@tahta/web-kit/api.js';
import { renderForcedPassword, renderLogin, renderServerSetup } from '@tahta/web-kit/auth-views.js';
import { needsServerSetup } from '@tahta/web-kit/server.js';
import { createShell, watchConnectivity } from '@tahta/web-kit/shell.js';
import { T } from '@tahta/web-kit/tr.js';
import { renderAccount } from './account-screen.js';
import { renderBoards } from './boards-screen.js';
import { warmFlashKey } from './flash-sheet.js';

const root = document.getElementById('app');
const client = createClient('tahtakilit.teacher');
let shell = null;

async function leave() {
  if (shell) shell.destroy();
  shell = null;
  await client.logout();
  start();
}

function openShell() {
  shell = createShell({
    root,
    tabs: [
      { id: 'boards', label: T.boards, icon: 'boards', render: (screen) => renderBoards(screen, { client, onSessionEnd: leave }) },
      { id: 'account', label: T.account, icon: 'account', render: (screen) => renderAccount(screen, { client, onLogout: leave }) },
    ],
  });
  shell.go('boards');
  setTimeout(() => warmFlashKey(client), 2000);
}

function start() {
  if (needsServerSetup()) return renderServerSetup(root, { client, onDone: start });
  const session = client.session();
  if (!session || session.role !== 'teacher') return renderLogin(root, { role: 'teacher', label: T.roleTeacher, client, onDone: start });
  if (session.mustChangePassword) return renderForcedPassword(root, { client, onDone: start, onLogout: leave });
  openShell();
}

watchConnectivity();
warmServer();
start();
