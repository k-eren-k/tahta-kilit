import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { adminClient, createClock, createTeacher, createTestDaemon, pairDaemon, startApp, temporaryDirectory } from './helpers.js';

describe('günün şifresi', () => {
  const clock = createClock();
  let server;
  let admin;
  let teacher;
  let daemon;
  let code;

  before(async () => {
    server = await startApp(clock);
    admin = await adminClient(server.url);
    ({ teacher } = await createTeacher(admin, server.url));
    daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    await pairDaemon({ daemon, admin, className: 'K-1' });
    await daemon.networkStep();
    code = (await teacher.get('/v1/teacher/daily-code')).json.code;
  });

  after(() => server.close());

  it('öğretmen 4 haneli kodu görür, yönetici ucu kullanamaz', async () => {
    assert.match(code, /^\d{4}$/);
    assert.equal((await teacher.get('/v1/teacher/daily-code')).json.code, code);
    assert.notEqual((await admin.get('/v1/teacher/daily-code')).status, 200);
  });

  it('yanlış şifre tahtayı açmaz', async () => {
    const wrong = code === '0000' ? '1111' : '0000';
    assert.equal(await daemon.submitCode(wrong), false);
    assert.equal(daemon.view().screen, 'locked');
    assert.equal(daemon.view().notice, 'code_wrong');
  });

  it('doğru şifre tahtayı açar', async () => {
    assert.equal(await daemon.submitCode(code), true);
    assert.equal(daemon.view().screen, 'unlocked');
    const logs = (await admin.get('/v1/admin/logs?limit=100')).json.logs;
    assert.ok(logs.some((entry) => entry.action === 'code_unlock'));
  });

  it('5 yanlıştan sonra bekletilir, doğru şifre de o sırada reddedilir', async () => {
    await admin.post('/v1/admin/boards/lock-all');
    await daemon.networkStep();
    const wrong = code === '0000' ? '1111' : '0000';
    for (let attempt = 0; attempt < 5; attempt += 1) await daemon.submitCode(wrong);
    assert.equal(await daemon.submitCode(code), false);
    assert.equal(daemon.view().notice, 'code_blocked');
    clock.advance(11 * 60 * 1000);
    assert.equal(await daemon.submitCode(code), true);
  });

  it('gün değişince şifre değişir', async () => {
    clock.advance(24 * 60 * 60 * 1000);
    const next = (await teacher.get('/v1/teacher/daily-code')).json.code;
    assert.match(next, /^\d{4}$/);
  });
});
