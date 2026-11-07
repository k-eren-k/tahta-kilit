import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { adminClient, createClock, createTeacher, startApp } from './helpers.js';

describe('öğretmenin kendi flash anahtarı', () => {
  let server;
  let admin;
  let teacher;

  before(async () => {
    server = await startApp(createClock());
    admin = await adminClient(server.url);
    ({ teacher } = await createTeacher(admin, server.url, 'hoca'));
  });

  after(() => server.close());

  it('kendi adına anahtar üretir, eskisini iptal eder', async () => {
    const first = await teacher.post('/v1/teacher/usb-keys/issue', {});
    assert.equal(first.status, 200);
    assert.ok(first.json.token);
    const second = await teacher.post('/v1/teacher/usb-keys/issue', {});
    assert.equal(second.status, 200);
    const keys = (await admin.get('/v1/admin/usb-keys')).json.keys;
    assert.equal(keys.filter((key) => key.status === 'active').length, 1);
    assert.equal(keys.filter((key) => key.status === 'revoked').length, 1);
  });

  it('yönetici hesabı bu uçu kullanamaz', async () => {
    assert.notEqual((await admin.post('/v1/teacher/usb-keys/issue', {})).status, 200);
  });
});
