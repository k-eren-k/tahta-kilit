import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { adminClient, createClock, createTestDaemon, pairDaemon, startApp, temporaryDirectory } from './helpers.js';

describe('tahtadan uygulamayı kaldırma', () => {
  const clock = createClock();
  let server;
  let admin;
  let daemon;
  let boardId;
  let code;

  before(async () => {
    server = await startApp(clock);
    admin = await adminClient(server.url);
    daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    await pairDaemon({ daemon, admin, className: 'S-1' });
    await daemon.networkStep();
    boardId = (await admin.get('/v1/admin/boards')).json.boards[0].id;
    code = (await admin.get('/v1/admin/removal-code')).json.code;
  });

  after(() => server.close());

  it('şifre 8 hanelidir ve değişmez', async () => {
    assert.match(code, /^\d{8}$/);
    clock.advance(3 * 24 * 60 * 60 * 1000);
    assert.equal((await admin.get('/v1/admin/removal-code')).json.code, code);
  });

  it('yanlış şifre reddedilir, 5 yanlıştan sonra beklenir', async () => {
    const wrong = code === '00000000' ? '11111111' : '00000000';
    assert.equal((await admin.post(`/v1/admin/boards/${boardId}/uninstall`, { code: wrong })).status, 403);
    for (let attempt = 0; attempt < 4; attempt += 1) await admin.post(`/v1/admin/boards/${boardId}/uninstall`, { code: wrong });
    assert.equal((await admin.post(`/v1/admin/boards/${boardId}/uninstall`, { code })).status, 429);
    clock.advance(11 * 60 * 1000);
    await daemon.networkStep();
  });

  it('doğru şifre komutu gönderir, tahta onaylayınca kayıttan düşer', async () => {
    const sent = await admin.post(`/v1/admin/boards/${boardId}/uninstall`, { code });
    assert.equal(sent.status, 200);
    await daemon.networkStep();
    assert.equal((await admin.get('/v1/admin/boards')).json.boards.length, 0);
  });
});

describe('tahtadaki kilit ekranından kaldırma', () => {
  const clock = createClock();
  let server;
  let admin;
  let daemon;
  let code;

  before(async () => {
    server = await startApp(clock);
    admin = await adminClient(server.url);
    daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    await pairDaemon({ daemon, admin, className: 'S-2' });
    await daemon.networkStep();
    code = (await admin.get('/v1/admin/removal-code')).json.code;
  });

  after(() => server.close());

  it('tahtadaki kilit ekranından da aynı şifreyle kaldırılır', async () => {
    let removed = false;
    daemon.runtime.onUninstall = () => { removed = true; };
    const wrong = code === '00000000' ? '11111111' : '00000000';
    assert.equal(await daemon.submitCode(wrong), false);
    assert.equal(daemon.view().notice, 'code_wrong');
    assert.equal(await daemon.submitCode(code), true);
    assert.equal(removed, true);
    assert.equal((await admin.get('/v1/admin/boards')).json.boards.length, 0);
  });
});
