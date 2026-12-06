import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateKeyPair } from '@tahta/protocol/keys.js';
import { signRequest } from '@tahta/protocol/request-signing.js';
import { verifyToken } from '@tahta/protocol/token.js';
import { ADMIN_PASSWORD, adminClient, createClock, createTeacher, startApp } from './helpers.js';

async function fixture(run) {
  const clock = createClock();
  const server = await startApp(clock);
  const admin = await adminClient(server.url);
  const keys = generateKeyPair();
  try {
    const pending = await admin.post('/v1/pairing/start', { publicKey: keys.publicKey });
    const pair = await admin.post('/v1/admin/boards/pair', { code: pending.json.code, className: '5-B' });
    assert.equal(pair.status, 200);
    const boardId = pair.json.board.id;
    async function signed(path, value) {
      const body = JSON.stringify(value);
      const headers = signRequest({ method: 'POST', path, body: Buffer.from(body), privateKey: keys.privateKey, boardId, nowMs: clock.now() });
      const result = await fetch(server.url + path, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body });
      return { status: result.status, json: await result.json(), requestId: result.headers.get('x-request-id') };
    }
    const poll = (state = 'locked', values = {}) => signed('/v1/board/poll', { state, waitMs: 0, ...values });
    assert.equal((await poll()).status, 200);
    await run({ admin, server, clock, boardId, signed, poll, pending, keys });
  } finally {
    await server.close();
  }
}

describe('arıza toparlanması', () => {
  it('500 ve kayıp yanıt sonrasında aynı komutu onaya kadar yeniden sunar', () => fixture(async ({ admin, server, clock, boardId, signed, poll }) => {
    const sent = await admin.post(`/v1/admin/boards/${boardId}/unlock`);
    assert.equal(sent.status, 200);
    const original = server.app.db.usbKeys.find;
    clock.advance(11_000);
    server.app.db.usbKeys.find = async () => { throw new Error('fixture unavailable'); };
    const failed = await poll();
    server.app.db.usbKeys.find = original;
    assert.equal(failed.status, 500);
    assert.equal(failed.json.error.requestId, failed.requestId);
    const first = await poll();
    const retried = await poll();
    assert.equal(first.json.command.id, sent.json.commandId);
    assert.equal(retried.json.command.id, first.json.command.id);
    const ack = { commandId: first.json.command.id, ok: true, state: 'unlocked' };
    assert.equal((await signed('/v1/board/command-ack', ack)).status, 200);
    assert.equal((await signed('/v1/board/command-ack', ack)).status, 200);
    const status = await admin.get(`/v1/admin/boards/${boardId}/commands/${sent.json.commandId}`);
    assert.equal(status.json.status, 'applied');
    assert.equal((await poll('unlocked')).json.command, null);
    assert.equal(await server.app.db.audit.count({ 'meta.commandId': sent.json.commandId, action: 'command_unlock_applied' }), 1);
  }));

  it('aynı işlem kimliğini bir kez kuyruğa yazar ve sonraki komut öncekinin yerini alır', () => fixture(async ({ server, boardId, poll }) => {
    const login = await fetch(server.url + '/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'admin', username: 'mudur', password: ADMIN_PASSWORD }) });
    const session = await login.json();
    async function send(kind, operation) {
      const response = await fetch(server.url + `/v1/admin/boards/${boardId}/${kind}`, {
        method: 'POST', headers: { authorization: `Bearer ${session.accessToken}`, 'x-operation-id': operation },
      });
      assert.equal(response.status, 200);
      return response.json();
    }
    const [first, again] = await Promise.all([send('unlock', 'operation-one'), send('unlock', 'operation-one')]);
    assert.equal(first.commandId, again.commandId);
    const lock = await send('lock', 'operation-two');
    assert.equal(await server.app.db.commands.count({ boardId }), 2);
    assert.equal((await poll()).json.command.id, lock.commandId);
  }));

  it('tek tahta güncellemesinde imzalı manifesti iletir ve kilit durumunu korur', () => fixture(async ({ admin, server, boardId, signed, poll }) => {
    await poll('unlocked');
    const update = await admin.post(`/v1/admin/boards/${boardId}/update`, { version: '0.3.3', linuxUrl: 'https://example.invalid/tahta.deb', sha256Linux: 'a'.repeat(64) });
    assert.equal(update.status, 200);
    const data = (await poll('unlocked')).json;
    assert.equal(data.command.meta.linuxUrl, 'https://example.invalid/tahta.deb');
    assert.match(verifyToken(data.command.token, data.config.signingKeys).updateHash, /^[0-9a-f]{64}$/);
    assert.equal((await signed('/v1/board/command-ack', { commandId: data.command.id, ok: true })).status, 200);
    assert.equal((await server.app.db.boards.findOne({ id: boardId })).state, 'unlocked');
    await poll('unlocked', { version: '0.3.3', updateStage: 'restarted' });
    const status = await admin.get(`/v1/admin/boards/${boardId}/commands/${update.json.commandId}`);
    assert.equal(status.json.status, 'installed');
  }));

  it('hazır olma arızasını bildirir ve canlılık kontrolünü açık tutar', () => fixture(async ({ server }) => {
    server.app.db.ping = async () => { throw new Error('fixture database unavailable'); };
    const ready = await fetch(server.url + '/v1/health/ready');
    assert.equal(ready.status, 503);
    const body = await ready.json();
    assert.equal(body.error.code, 'database_unavailable');
    assert.equal(body.error.requestId, ready.headers.get('x-request-id'));
    assert.equal((await fetch(server.url + '/v1/health/live')).status, 200);
    assert.equal((await fetch(server.url + '/v1/admin/diagnostics')).status, 401);
  }));

  it('olay tekrarında aynı kaydı iki kez yazmaz', () => fixture(async ({ server, boardId, signed }) => {
    const batch = { events: [{ id: 'fixture-event-0001', action: 'usb_unlock', at: 1 }] };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await signed('/v1/board/events', batch);
      assert.equal(response.json.accepted, 1);
    }
    assert.equal(await server.app.db.audit.count({ boardId, action: 'usb_unlock' }), 1);
  }));

  it('eski eşleştirme oturumu kaybolunca kayıtlı anahtarı doğrulayıp kimliği geri verir', () => fixture(async ({ server, boardId, pending, keys, signed }) => {
    await server.app.db.pairings.delete({ id: pending.json.pairingId });
    const recovered = await signed('/v1/pairing/recover', { publicKey: keys.publicKey });
    assert.equal(recovered.json.boardId, boardId);
    assert.equal((await fetch(server.url + '/v1/pairing/recover', { method: 'POST', body: JSON.stringify({ publicKey: keys.publicKey }) })).status, 401);
  }));

  it('USB dosyası kaydedilene kadar eski anahtarı korur', () => fixture(async ({ admin, server }) => {
    const { teacher } = await createTeacher(admin, server.url, 'destek');
    const original = await teacher.post('/v1/teacher/usb-keys/issue');
    const prepared = await teacher.post('/v1/teacher/usb-keys/issue', { prepare: true });
    assert.equal(prepared.json.pending, true);
    assert.equal((await server.app.db.usbKeys.findOne({ jti: original.json.jti })).revokedAt, null);
    assert.equal((await teacher.post(`/v1/teacher/usb-keys/${prepared.json.jti}/activate`)).status, 200);
    assert.ok((await server.app.db.usbKeys.findOne({ jti: original.json.jti })).revokedAt);
  }));
});
