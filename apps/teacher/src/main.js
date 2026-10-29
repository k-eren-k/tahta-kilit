import '@tahta/web-kit/style.css';
import { createClient, warmServer } from '@tahta/web-kit/api.js';
import { renderChangePassword, renderLogin, renderServerSetup } from '@tahta/web-kit/auth-views.js';
import { needsServerSetup } from '@tahta/web-kit/server.js';
import { watchConnectivity } from '@tahta/web-kit/dom.js';
import { renderBoards } from './boards.js';

const root = document.getElementById('app');
const client = createClient('tahtakilit.teacher');

function start() {
  if (needsServerSetup()) return renderServerSetup(root, { client, onDone: start });
  const session = client.session();
  if (!session || session.role !== 'teacher') return renderLogin(root, { title: 'Öğretmen Girişi', role: 'teacher', client, onDone: start });
  if (session.mustChangePassword) return renderChangePassword(root, { client, onDone: start });
  return renderBoards(root, { client, onLogout: start });
}

watchConnectivity();
warmServer();
start();
