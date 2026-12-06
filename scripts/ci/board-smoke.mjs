import assert from 'node:assert/strict';
import { createApp } from '../../apps/api/src/app.js';
import { adminClient, ADMIN_PASSWORD } from '../../apps/api/tests/helpers.js';

const port = Number(process.env.SMOKE_API_PORT || 39187);
const url = `http://127.0.0.1:${port}`;
const className = 'CI Tahtası';
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(label, read, matches, timeout = 75_000) {
  const deadline = Date.now() + timeout;
  let observed;
  while (Date.now() < deadline) {
    observed = await read();
    if (matches(observed)) return observed;
    await delay(500);
  }
  assert.fail(`${label} zamanında doğrulanamadı. Son gözlem: ${JSON.stringify(observed ?? null)}`);
}

async function boardStatus(admin) {
  const { status, json } = await admin.get('/v1/admin/diagnostics');
  assert.equal(status, 200, JSON.stringify(json));
  return json.devices.find((device) => device.className === className);
}

function shows(board, state) {
  return Boolean(board?.id && board.version && board.lastSeenAt && board.state === state
    && board.screen?.screen === state && board.screen.applied === true);
}

if (process.argv[2] === 'serve') {
  const app = await createApp({ adminPass: ADMIN_PASSWORD });
  await new Promise((resolve) => app.server.listen(port, '127.0.0.1', resolve));
  const admin = await adminClient(url);
  const settings = await admin.patch('/v1/admin/settings', {
    schoolHours: { start: '00:00', end: '23:59', days: [0, 1, 2, 3, 4, 5, 6] },
    autoLockAt: null,
  });
  assert.equal(settings.status, 200, JSON.stringify(settings.json));
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const pending = await app.db.pairings.findOne({ status: 'pending' });
      if (pending) {
        const paired = await admin.post('/v1/admin/boards/pair', { code: pending.code, className });
        assert.equal(paired.status, 200, JSON.stringify(paired.json));
      }
    } finally {
      running = false;
    }
  }, 100);
} else if (process.argv[2] === 'verify') {
  await until('Test API', async () => {
    const reply = await fetch(`${url}/v1/health/live`, { signal: AbortSignal.timeout(2000) }).catch(() => null);
    return reply?.status;
  }, (status) => status === 200, 15_000);
  const admin = await adminClient(url);
  const board = await until('Eşleşme ve kilitli ekran', () => boardStatus(admin), (current) => shows(current, 'locked'));
  console.log('Kurulu tahta eşleşti ve kilitli pencereyi doğruladı.');

  for (const [action, state] of [['unlock', 'unlocked'], ['lock', 'locked']]) {
    const path = `/v1/admin/boards/${board.id}`;
    const queued = await admin.post(`${path}/${action}`);
    assert.equal(queued.status, 200, JSON.stringify(queued.json));
    assert.ok(queued.json.commandId);
    await until(`Komut onayı ve pencere durumu (${action})`, async () => {
      const [command, current] = await Promise.all([
        admin.get(`${path}/commands/${queued.json.commandId}`), boardStatus(admin),
      ]);
      assert.equal(command.status, 200, JSON.stringify(command.json));
      assert.ok(['queued', 'offered', 'applied'].includes(command.json.status), JSON.stringify(command.json));
      return { command: command.json, board: current };
    }, (observed) => observed.command.status === 'applied' && shows(observed.board, state));
    console.log(`Komut ve pencere doğrulandı: ${action}.`);
  }
} else {
  throw new Error('serve or verify required');
}
