import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { ADMIN_PASSWORD, createApiClient, createClock, createTeacher, adminClient, startApp } from './helpers.js';

describe('kimlik doğrulama ve yetkiler', () => {
  const clock = createClock();
  let server;

  before(async () => {
    server = await startApp(clock);
  });

  after(() => server.close());

  it('yanlış parola 401, doğru parola oturum verir', async () => {
    const client = createApiClient(server.url);
    assert.equal((await client.login('admin', 'mudur', 'yanlis-parola')).status, 401);
    const ok = await client.login('admin', 'mudur', ADMIN_PASSWORD);
    assert.equal(ok.status, 200);
    assert.ok(ok.json.accessToken && ok.json.refreshToken);
  });

  it('5 hatalı denemeden sonra geçici kilit, süre dolunca açılır', async () => {
    const client = createApiClient(server.url);
    for (let attempt = 0; attempt < 5; attempt += 1) await client.login('teacher', 'kilitli', 'yanlis');
    const blocked = await client.login('teacher', 'kilitli', 'yanlis');
    assert.equal(blocked.status, 429);
    assert.equal(blocked.json.error.code, 'too_many_attempts');
    clock.advance(16 * 60 * 1000);
    assert.equal((await client.login('teacher', 'kilitli', 'yanlis')).status, 401);
  });

  it('oturum açmadan yönetici uçlarına erişilemez', async () => {
    const anonymous = createApiClient(server.url);
    assert.equal((await anonymous.get('/v1/admin/teachers')).status, 401);
    assert.equal((await anonymous.get('/v1/teacher/boards')).status, 401);
  });

  it('öğretmen yönetici uçlarına erişemez', async () => {
    const admin = await adminClient(server.url);
    const { teacher } = await createTeacher(admin, server.url, 'yetkisiz');
    assert.equal((await teacher.get('/v1/admin/teachers')).status, 403);
    assert.equal((await teacher.get('/v1/teacher/boards')).status, 200);
  });

  it('ilk girişte parola değişimi zorunludur', async () => {
    const admin = await adminClient(server.url);
    const created = await admin.post('/v1/admin/teachers', { fullName: 'Mehmet Hoca', username: 'mehmet' });
    const teacher = createApiClient(server.url);
    const login = await teacher.login('teacher', 'mehmet', created.json.temporaryPassword);
    assert.equal(login.json.mustChangePassword, true);
    const blocked = await teacher.get('/v1/teacher/boards');
    assert.equal(blocked.status, 403);
    assert.equal(blocked.json.error.code, 'password_change_required');
    const weak = await teacher.post('/v1/auth/change-password', { currentPassword: created.json.temporaryPassword, newPassword: 'kisa' });
    assert.equal(weak.status, 400);
    const changed = await teacher.post('/v1/auth/change-password', { currentPassword: created.json.temporaryPassword, newPassword: 'cok-guvenli-1' });
    assert.equal(changed.status, 200);
    assert.equal((await teacher.get('/v1/teacher/boards')).status, 200);
  });

  it('eski yenileme jetonu tekrar kullanılırsa sadece o oturum silsilesi kapanır', async () => {
    const client = createApiClient(server.url);
    const login = await client.login('admin', 'mudur', ADMIN_PASSWORD);
    const first = login.json.refreshToken;
    const separate = await createApiClient(server.url).login('admin', 'mudur', ADMIN_PASSWORD);
    const rotated = await client.post('/v1/auth/refresh', { refreshToken: first });
    assert.equal(rotated.status, 200);
    assert.notEqual(rotated.json.refreshToken, first);
    assert.equal((await client.post('/v1/auth/refresh', { refreshToken: first })).status, 401);
    assert.equal((await client.post('/v1/auth/refresh', { refreshToken: rotated.json.refreshToken })).status, 401);
    assert.equal((await client.post('/v1/auth/refresh', { refreshToken: separate.json.refreshToken })).status, 200);
  });

  it('aynı mantıksal yenilemenin kayıp yanıtı güvenle yeniden alınabilir', async () => {
    const login = await createApiClient(server.url).login('admin', 'mudur', ADMIN_PASSWORD);
    const send = () => fetch(`${server.url}/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-operation-id': 'refresh-test-operation' },
      body: JSON.stringify({ refreshToken: login.json.refreshToken }),
    });
    const first = await send();
    const retry = await send();
    assert.equal(first.status, 200);
    assert.equal(retry.status, 200);
    assert.equal((await first.json()).refreshToken, (await retry.json()).refreshToken);
  });

  it('erişim jetonu 15 dakika sonra geçersiz olur, yenileme jetonu yenisini verir', async () => {
    const login = await createApiClient(server.url).login('admin', 'mudur', ADMIN_PASSWORD);
    const headers = { authorization: `Bearer ${login.json.accessToken}` };
    assert.equal((await fetch(`${server.url}/v1/admin/boards`, { headers })).status, 200);
    clock.advance(16 * 60 * 1000);
    assert.equal((await fetch(`${server.url}/v1/admin/boards`, { headers })).status, 401);
    const client = createApiClient(server.url);
    const refreshed = await client.post('/v1/auth/refresh', { refreshToken: login.json.refreshToken });
    assert.equal(refreshed.status, 200);
    assert.equal((await client.get('/v1/admin/boards')).status, 200);
  });

  it('devre dışı bırakılan öğretmen giriş yapamaz', async () => {
    const admin = await adminClient(server.url);
    const created = await admin.post('/v1/admin/teachers', { fullName: 'Pasif Hoca', username: 'pasif' });
    await admin.patch(`/v1/admin/teachers/${created.json.teacher.id}`, { disabled: true });
    const client = createApiClient(server.url);
    assert.equal((await client.login('teacher', 'pasif', created.json.temporaryPassword)).status, 401);
  });

  it('parola sıfırlama yeni geçici parola üretir', async () => {
    const admin = await adminClient(server.url);
    const created = await admin.post('/v1/admin/teachers', { fullName: 'Sıfırla', username: 'sifirla' });
    const reset = await admin.post(`/v1/admin/teachers/${created.json.teacher.id}/reset-password`);
    assert.notEqual(reset.json.temporaryPassword, created.json.temporaryPassword);
    const client = createApiClient(server.url);
    assert.equal((await client.login('teacher', 'sifirla', created.json.temporaryPassword)).status, 401);
    assert.equal((await client.login('teacher', 'sifirla', reset.json.temporaryPassword)).status, 200);
  });

  it('geçersiz girdiler 400 döner ve aynı kullanıcı adı 409 verir', async () => {
    const admin = await adminClient(server.url);
    assert.equal((await admin.post('/v1/admin/teachers', { fullName: '', username: 'a' })).status, 400);
    assert.equal((await admin.post('/v1/admin/teachers', { fullName: 'Aynı', username: 'tekrar' })).status, 200);
    assert.equal((await admin.post('/v1/admin/teachers', { fullName: 'Aynı', username: 'tekrar' })).status, 409);
  });

  it('günlük kayıtları yazma işlemlerini içerir', async () => {
    const admin = await adminClient(server.url);
    const { logs } = (await admin.get('/v1/admin/logs?limit=500')).json;
    const actions = new Set(logs.map((entry) => entry.action));
    for (const expected of ['login', 'login_failed', 'teacher_created', 'password_changed']) {
      assert.ok(actions.has(expected), expected);
    }
  });
});
