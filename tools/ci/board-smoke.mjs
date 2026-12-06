import assert from 'node:assert/strict';
import { createApp } from '../../apps/api/src/app.js';
import { adminClient, ADMIN_PASSWORD } from '../../apps/api/tests/helpers.js';

const port = Number(process.env.SMOKE_API_PORT || 39187);
const url = `http://127.0.0.1:${port}`;

if (process.argv[2] === 'serve') {
  const app = await createApp({ adminPass: ADMIN_PASSWORD });
  await new Promise((resolve) => app.server.listen(port, '127.0.0.1', resolve));
  const admin = await adminClient(url);
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const pending = await app.db.pairings.findOne({ status: 'pending' });
      if (pending) await admin.post('/v1/admin/boards/pair', { code: pending.code, className: 'CI Tahtası' });
    } finally {
      running = false;
    }
  }, 100);
} else if (process.argv[2] === 'verify') {
  const deadline = Date.now() + 60_000;
  const screen = process.argv[3] === 'screen';
  while (Date.now() < deadline) {
    try {
      const admin = await adminClient(url);
      const { status, json } = await admin.get('/v1/admin/diagnostics');
      const board = json.devices?.find((device) => device.className === 'CI Tahtası');
      if (status === 200 && board?.version && board.lastSeenAt && (!screen || board.screen?.applied === true)) {
        console.log('Kurulu tahta eşleşti ve durumunu bildirdi.');
        process.exit(0);
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.fail('Kurulu tahtanın durum bildirimi zamanında gelmedi.');
} else {
  throw new Error('serve or verify required');
}
