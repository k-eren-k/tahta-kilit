import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { adminClient, createClock, createTeacher, createTestDaemon, pairDaemon, startApp, temporaryDirectory } from './helpers.js';

const MINUTE = 60 * 1000;

async function waitFor(check, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail('beklenen durum zamanında oluşmadı');
}

describe('tahta yaşam döngüsü', () => {
  const clock = createClock();
  let server;
  let admin;
  let teacher;

  before(async () => {
    server = await startApp(clock);
    admin = await adminClient(server.url);
    ({ teacher } = await createTeacher(admin, server.url));
  });

  after(() => server.close());

  it('ilk açılışta eşleşme kodu gösterir, yönetici kodu girince kilitli olur', async () => {
    const directory = temporaryDirectory();
    const daemon = createTestDaemon({ url: server.url, clock, directory });
    await daemon.networkStep();
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'pairing');
    assert.match(daemon.view().code, /^\d{6}$/);
    const wrong = await admin.post('/v1/admin/boards/pair', { code: '000000', className: 'x' });
    assert.equal(wrong.status, 400);
    const paired = await admin.post('/v1/admin/boards/pair', { code: daemon.view().code, className: '5-B' });
    assert.equal(paired.status, 200);
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'locked');
    assert.equal(daemon.view().className, '5-B');
    await daemon.networkStep();
    assert.equal(daemon.view().online, true);
    const boards = (await admin.get('/v1/admin/boards')).json.boards;
    assert.equal(boards.find((board) => board.className === '5-B').status, 'locked');
  });

  it('kullanılmış eşleşme kodu ikinci kez çalışmaz', async () => {
    const directory = temporaryDirectory();
    const daemon = createTestDaemon({ url: server.url, clock, directory });
    await daemon.networkStep();
    await daemon.networkStep();
    const code = daemon.view().code;
    assert.equal((await admin.post('/v1/admin/boards/pair', { code, className: '6-A' })).status, 200);
    assert.equal((await admin.post('/v1/admin/boards/pair', { code, className: '6-B' })).status, 400);
  });

  it('uzun bekleyen sorgu komut gelince hemen döner', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory(), waitMs: 6000 });
    const board = await pairDaemon({ daemon, admin, className: '7-Z' });
    const started = Date.now();
    const waiting = daemon.networkStep();
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal((await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 5 })).status, 200);
    await waiting;
    assert.ok(Date.now() - started < 3000, 'komut beklemeden gelmeli');
    assert.equal(daemon.view().screen, 'unlocked');
  });

  it('uzun bekleyen sorgu aynı süreçte beklemeden uyanır', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory(), waitMs: 6000 });
    const board = await pairDaemon({ daemon, admin, className: '7-Y' });
    const waiting = daemon.networkStep();
    await new Promise((resolve) => setTimeout(resolve, 400));
    const sent = Date.now();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 5 });
    await waiting;
    assert.ok(Date.now() - sent < 150, 'komut 150 ms içinde ulaşmalı');
  });

  it('onay gelince tahta durumu hemen açık görünür', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '7-X' });
    await daemon.networkStep();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 30 });
    await daemon.networkStep();
    const listed = (await teacher.get('/v1/teacher/boards')).json.boards.find((entry) => entry.id === board.id);
    assert.equal(listed.status, 'unlocked');
    assert.ok(listed.unlockedUntil > clock.now());
  });

  it('öğretmen açar, süre bitince kendiliğinden kilitlenir', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '7-A' });
    await daemon.networkStep();
    const unlock = await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 30 });
    assert.equal(unlock.status, 200);
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'unlocked');
    await daemon.networkStep();
    const listed = (await teacher.get('/v1/teacher/boards')).json.boards.find((entry) => entry.id === board.id);
    assert.equal(listed.status, 'unlocked');
    clock.advance(29 * MINUTE);
    daemon.localStep();
    assert.equal(daemon.view().screen, 'unlocked');
    clock.advance(2 * MINUTE);
    daemon.localStep();
    assert.equal(daemon.view().screen, 'locked');
  });

  it('kilitle komutu açık tahtayı hemen kilitler', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '7-B' });
    await daemon.networkStep();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 60 });
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'unlocked');
    await teacher.post(`/v1/teacher/boards/${board.id}/lock`);
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'locked');
  });

  it('süre sınırı aşılamaz', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '7-C' });
    await daemon.networkStep();
    assert.equal((await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 5000 })).status, 400);
    assert.equal((await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 0 })).status, 400);
  });

  it('otomatik kilit saatinde açık tahta kilitlenir', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '8-A' });
    await admin.patch('/v1/admin/settings', { maxUnlockMinutes: 720 });
    await daemon.networkStep();
    await admin.post(`/v1/admin/boards/${board.id}/unlock`, { minutes: 600 });
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'unlocked');
    const start = clock.now();
    const autoLockAt = new Date(start);
    autoLockAt.setHours(17, 0, 0, 0);
    clock.advance(autoLockAt.getTime() - start - MINUTE);
    daemon.localStep();
    assert.equal(daemon.view().screen, 'unlocked');
    clock.advance(2 * MINUTE);
    daemon.localStep();
    assert.equal(daemon.view().screen, 'locked');
    await admin.patch('/v1/admin/settings', { maxUnlockMinutes: 120 });
  });

  it('yeniden başlatılan tahta her zaman kilitli açılır ve eşleşme istemez', async () => {
    const directory = temporaryDirectory();
    const first = createTestDaemon({ url: server.url, clock, directory });
    const board = await pairDaemon({ daemon: first, admin, className: '9-A' });
    await first.networkStep();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 60 });
    await first.networkStep();
    assert.equal(first.view().screen, 'unlocked');
    const second = createTestDaemon({ url: server.url, clock, directory });
    await second.networkStep();
    assert.equal(second.view().screen, 'locked');
    assert.equal(second.view().className, '9-A');
  });

  it('çevrimdışı tahta için açma isteği reddedilir ve tahta kilitli kalır', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '9-B' });
    await daemon.networkStep();
    clock.advance(10 * MINUTE);
    const listed = (await teacher.get('/v1/teacher/boards')).json.boards.find((entry) => entry.id === board.id);
    assert.equal(listed.status, 'offline');
    const refused = await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 10 });
    assert.equal(refused.status, 409);
    assert.equal(daemon.view().screen, 'locked');
  });

  it('süresi dolmuş komut tahtaya iletilmez', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '10-A' });
    await daemon.networkStep();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 10 });
    clock.advance(3 * MINUTE);
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'locked');
  });

  it('başka tahtanın komutu bu tahtaya ulaşmaz', async () => {
    const first = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const second = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const boardOne = await pairDaemon({ daemon: first, admin, className: '11-A' });
    await pairDaemon({ daemon: second, admin, className: '11-B' });
    await first.networkStep();
    await second.networkStep();
    await teacher.post(`/v1/teacher/boards/${boardOne.id}/unlock`, { minutes: 20 });
    await second.networkStep();
    assert.equal(second.view().screen, 'locked');
    await first.networkStep();
    assert.equal(first.view().screen, 'unlocked');
  });

  it('tümünü kilitle bütün açık tahtaları kilitler', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '12-A' });
    await daemon.networkStep();
    await admin.post(`/v1/admin/boards/${board.id}/unlock`, { minutes: 50 });
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'unlocked');
    assert.equal((await admin.post('/v1/admin/boards/lock-all')).status, 200);
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'locked');
  });

  it('yönetici tahtayı silince tahta eşleşme ekranına döner', async () => {
    const directory = temporaryDirectory();
    const daemon = createTestDaemon({ url: server.url, clock, directory });
    const board = await pairDaemon({ daemon, admin, className: '13-A' });
    await daemon.networkStep();
    assert.equal((await admin.remove(`/v1/admin/boards/${board.id}`)).status, 200);
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'pairing');
    await daemon.networkStep();
    await daemon.networkStep();
    assert.match(daemon.view().code, /^\d{6}$/);
    const again = await admin.post('/v1/admin/boards/pair', { code: daemon.view().code, className: '13-A' });
    assert.equal(again.status, 200);
    assert.notEqual(again.json.board.id, board.id);
  });

  it('ağ kesilince tahta kilitli kalır ve geri gelince toparlanır', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    await pairDaemon({ daemon, admin, className: '14-A' });
    await daemon.networkStep();
    assert.equal(daemon.view().online, true);
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error('ağ yok');
    };
    try {
      await daemon.networkStep();
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.equal(daemon.view().online, false);
    assert.equal(daemon.view().screen, 'locked');
    await daemon.networkStep();
    assert.equal(daemon.view().online, true);
  });
  it('eşleşme onaylanınca tahta ilk yoklamayı hemen yapar', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    daemon.start();
    try {
      await waitFor(() => daemon.view().code);
      const paired = await admin.post('/v1/admin/boards/pair', { code: daemon.view().code, className: '15-A' });
      await waitFor(async () => {
        const boards = (await admin.get('/v1/admin/boards')).json.boards;
        return boards.find((board) => board.id === paired.json.board.id).lastSeenAt;
      });
    } finally {
      daemon.stop();
    }
  });
});
