import { resolve } from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApp } from '../../../apps/api/src/app.js';
import { createClient } from './client.js';
import { createUsbBench, pairBoard, startBoard, waitFor } from './boards.js';
import { CLASS_NAMES, PASSWORD, PORTS, TEACHERS, USB_SERIALS } from './fixtures.js';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
const API_URL = `http://127.0.0.1:${PORTS.api}`;

async function createTeachers(admin) {
  const created = [];
  for (const entry of TEACHERS) {
    const result = await admin.post('/v1/admin/teachers', entry);
    const client = createClient(API_URL);
    await client.login('teacher', entry.username, result.temporaryPassword);
    await client.post('/v1/auth/change-password', { currentPassword: result.temporaryPassword, newPassword: PASSWORD });
    await client.login('teacher', entry.username, PASSWORD);
    created.push({ ...entry, id: result.teacher.id, client });
  }
  return created;
}

async function issueKey(admin, teacher, serial) {
  const body = { teacherId: teacher.id, serialNumber: serial, validDays: 60, durationMinutes: 120 };
  return admin.post('/v1/admin/usb-keys/issue', body);
}

async function runScenario({ admin, teachers, boards, bench }) {
  const [ayse, mehmet, zeynep, ali] = teachers;
  const unlock = (teacher, board, minutes) => teacher.client.post(`/v1/teacher/boards/${board.record.id}/unlock`, { minutes });
  await unlock(ayse, boards[0], 40);
  await unlock(mehmet, boards[1], 20);
  await unlock(mehmet, boards[3], 15);
  const aliKey = await issueKey(admin, ali, USB_SERIALS.ali);
  const zeynepKey = await issueKey(admin, zeynep, USB_SERIALS.zeynep);
  await admin.post(`/v1/admin/usb-keys/${zeynepKey.jti}/revoke`);
  bench.insert(USB_SERIALS.ali, '/media/demo', aliKey.token);
  await waitFor(() => boards[2].daemon.view().screen === 'unlocked', 30_000);
  bench.eject();
}

async function main() {
  process.on('uncaughtException', (error) => console.error('Demo beklenmeyen hata:', error));
  process.on('unhandledRejection', (reason) => console.error('Demo işlenmeyen söz reddi:', reason));
  process.env.TAHTA_DEMO_API_PORT = String(PORTS.api);
  const api = await createApp({ adminPass: PASSWORD, now: Date.now });
  await new Promise((resolveListen) => api.server.listen(PORTS.api, '127.0.0.1', resolveListen));
  const admin = createClient(API_URL);
  await admin.login('admin', 'mudur', PASSWORD);
  const teachers = await createTeachers(admin);
  const bench = createUsbBench();
  const boards = [];
  for (const [index, className] of CLASS_NAMES.entries()) {
    const daemon = startBoard({ apiUrl: API_URL, index, bench: index === 2 ? bench : null });
    boards.push({ daemon, record: await pairBoard({ admin, daemon, className }) });
  }
  const adminSite = await createViteServer({
    configFile: resolve(ROOT, 'apps/admin-panel/vite.config.js'),
    root: resolve(ROOT, 'apps/admin-panel'),
    server: { host: '127.0.0.1', port: PORTS.admin, strictPort: true },
  });
  const teacherSite = await createViteServer({
    configFile: resolve(ROOT, 'apps/teacher-panel/vite.config.js'),
    root: resolve(ROOT, 'apps/teacher-panel'),
    server: { host: '127.0.0.1', port: PORTS.teacher, strictPort: true },
  });
  await Promise.all([adminSite.listen(), teacherSite.listen()]);
  boards[5].daemon.stop();
  console.log(`\nDemo hazır.\n  Yönetici: http://localhost:${PORTS.admin}  (mudur / ${PASSWORD})\n  Öğretmen: http://localhost:${PORTS.teacher}  (ayse / ${PASSWORD}; mehmet, zeynep, ali de aynı parola)\n  Durdurmak için Ctrl+C\n`);
  runScenario({ admin, teachers, boards, bench }).catch((error) => console.error('Senaryo hatası:', error.message));
  process.on('SIGINT', () => {
    boards.forEach((board) => board.daemon.stop());
    Promise.all([adminSite.close(), teacherSite.close()])
      .then(() => api.close())
      .then(() => process.exit(0));
  });
}

main();
