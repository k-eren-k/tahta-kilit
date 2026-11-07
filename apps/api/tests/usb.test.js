import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { issueKey } from '../../usb-writer/commands.js';
import { ADMIN_PASSWORD, adminClient, createClock, createTeacher, createTestDaemon, pairDaemon, startApp, temporaryDirectory } from './helpers.js';

const MINUTE = 60 * 1000;

describe('flash bellek anahtarı', () => {
  const clock = createClock();
  let server;
  let admin;
  let teacher;
  let daemon;
  let drives = [];
  let skew = 0;
  const keyDirectory = temporaryDirectory('flash-');
  const goodDrive = () => ({ name: 'sdb', serial: 'ABC123', mountpoints: [keyDirectory] });
  const strangerDrive = () => ({ name: 'sdc', serial: 'OTHER99', mountpoints: [keyDirectory] });
  const brokenDirectory = temporaryDirectory('bozuk-');
  mkdirSync(join(brokenDirectory, '.tahtakilit'));
  writeFileSync(join(brokenDirectory, '.tahtakilit', 'anahtar.tkk'), 'bozuk');
  const brokenDrive = (serial = 'BROKEN1') => ({ name: 'sde', serial, mountpoints: [brokenDirectory] });

  async function writerOptions(extra = {}) {
    return { api: server.url, user: 'mudur', pass: ADMIN_PASSWORD, teacher: 'hoca', target: keyDirectory, days: '30', ...extra };
  }

  function insert(drive) {
    drives = [];
    daemon.localStep();
    drives = [drive];
    daemon.localStep();
  }

  before(async () => {
    server = await startApp(clock);
    admin = await adminClient(server.url);
    ({ teacher } = await createTeacher(admin, server.url, 'hoca'));
    daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory(), drives: () => drives, skew: () => skew });
    await pairDaemon({ daemon, admin, className: 'U-1' });
    await daemon.networkStep();
  });

  after(() => server.close());

  async function relock() {
    drives = [];
    await admin.post('/v1/admin/boards/lock-all');
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'locked');
  }

  it('yazıcı anahtarı yazar, doğrular ve tahta internetsiz açılır', async () => {
    const message = await issueKey(await writerOptions());
    assert.match(message, /anahtar\.tkk/);
    insert(goodDrive());
    assert.equal(daemon.view().screen, 'unlocked');
    clock.advance(61 * MINUTE);
    daemon.localStep();
    assert.equal(daemon.view().screen, 'unlocked');
  });

  it('flash ile açma olayı internet gelince günlüğe düşer', async () => {
    await daemon.networkStep();
    const logs = (await admin.get('/v1/admin/logs?limit=500')).json.logs;
    assert.ok(logs.some((entry) => entry.action === 'usb_unlock'));
  });

  it('aynı klasör başka belleğe kopyalanınca o bellek de açar', async () => {
    await relock();
    insert(strangerDrive());
    assert.equal(daemon.view().screen, 'unlocked');
  });

  it('bozuk anahtar dosyası reddedilir', async () => {
    await relock();
    insert(brokenDrive());
    assert.equal(daemon.view().screen, 'locked');
    assert.equal(daemon.view().notice, 'usb_denied');
  });

  it('anahtar dosyası olmayan bellek sessizce yok sayılır', async () => {
    await relock();
    clock.advance(10 * 1000);
    daemon.localStep();
    const empty = temporaryDirectory('bos-');
    insert({ name: 'sdd', serial: 'EMPTY1', mountpoints: [empty] });
    assert.equal(daemon.view().screen, 'locked');
    assert.equal(daemon.view().notice, null);
  });

  it('iptal edilen anahtar tahta senkronize olunca reddedilir', async () => {
    await relock();
    insert(goodDrive());
    assert.equal(daemon.view().screen, 'unlocked');
    await relock();
    const keys = (await admin.get('/v1/admin/usb-keys')).json.keys;
    assert.equal(keys.length, 1);
    assert.equal((await admin.post(`/v1/admin/usb-keys/${keys[0].jti}/revoke`)).status, 200);
    await daemon.networkStep();
    insert(goodDrive());
    assert.equal(daemon.view().screen, 'locked');
    assert.equal(daemon.view().notice, 'usb_denied');
    const listed = (await admin.get('/v1/admin/usb-keys')).json.keys;
    assert.equal(listed[0].status, 'revoked');
  });

  it('5 hatalı denemeden sonra 60 sn bekletilir', async () => {
    await issueKey(await writerOptions());
    await relock();
    for (let attempt = 0; attempt < 5; attempt += 1) insert(brokenDrive(`BROKEN${attempt}`));
    insert(goodDrive());
    assert.equal(daemon.view().screen, 'locked');
    assert.equal(daemon.view().notice, 'usb_blocked');
    clock.advance(61 * 1000);
    insert(goodDrive());
    assert.equal(daemon.view().screen, 'unlocked');
  });

  it('saat geriye alınırsa anahtar kabul edilmez, ağ gelince toparlanır', async () => {
    await relock();
    skew = -20 * MINUTE;
    insert(goodDrive());
    assert.equal(daemon.view().screen, 'locked');
    await daemon.networkStep();
    clock.advance(70 * 1000);
    insert(goodDrive());
    assert.equal(daemon.view().screen, 'unlocked');
    skew = 0;
  });

  it('açıkken saat geriye alınırsa tahta kilitlenir', async () => {
    await relock();
    const board = (await admin.get('/v1/admin/boards')).json.boards[0];
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 30 });
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'unlocked');
    skew = -30 * MINUTE;
    daemon.localStep();
    assert.equal(daemon.view().screen, 'locked');
    skew = 0;
    await daemon.networkStep();
  });

  it('bilinmeyen öğretmen ve eksik seçenek için anlaşılır hata verir', async () => {
    await assert.rejects(issueKey(await writerOptions({ teacher: 'yok' })), /Öğretmen bulunamadı/);
    await assert.rejects(issueKey(await writerOptions({ target: undefined })), /--target/);
  });
});
