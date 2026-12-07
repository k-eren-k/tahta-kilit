import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { generateKeyPair } from '@tahta/protocol/keys.js';
import { signRequest } from '@tahta/protocol/request-signing.js';
import { adminClient, createClock, createTeacher, createTestDaemon, pairDaemon, startApp, temporaryDirectory } from './helpers.js';

async function signedPoll(url, identity, { nowMs, privateKey, body = '{"state":"locked"}', headersOverride = {} }) {
  const headers = signRequest({
    method: 'POST',
    path: '/v1/board/poll',
    body: Buffer.from(body),
    privateKey: privateKey || identity.privateKey,
    boardId: identity.boardId,
    nowMs,
  });
  const response = await fetch(`${url}/v1/board/poll`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers, ...headersOverride },
    body,
  });
  return { status: response.status, json: await response.json(), headers };
}

describe('tahta istek güvenliği', () => {
  const clock = createClock();
  let server;
  let admin;
  let teacher;
  let daemon;
  let board;

  before(async () => {
    server = await startApp(clock);
    admin = await adminClient(server.url);
    ({ teacher } = await createTeacher(admin, server.url));
    daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    board = await pairDaemon({ daemon, admin, className: 'G-1' });
  });

  after(() => server.close());

  it('geçerli imzalı istek kabul edilir', async () => {
    const result = await signedPoll(server.url, daemon.runtime.identity, { nowMs: clock.now() });
    assert.equal(result.status, 200);
    assert.ok(result.json.serverTime);
  });

  it('başka anahtarla atılan imza reddedilir', async () => {
    const result = await signedPoll(server.url, daemon.runtime.identity, { nowMs: clock.now(), privateKey: generateKeyPair().privateKey });
    assert.equal(result.status, 401);
    assert.equal(result.json.error.code, 'bad_signature');
  });

  it('gövdesi değiştirilen istek reddedilir', async () => {
    const identity = daemon.runtime.identity;
    const signed = signRequest({ method: 'POST', path: '/v1/board/poll', body: Buffer.from('{"state":"locked"}'), privateKey: identity.privateKey, boardId: identity.boardId, nowMs: clock.now() });
    const response = await fetch(`${server.url}/v1/board/poll`, { method: 'POST', headers: { 'content-type': 'application/json', ...signed }, body: '{"state":"unlocked"}' });
    assert.equal(response.status, 401);
  });

  it('eski zaman damgası reddedilir ve sunucu saati bildirilir', async () => {
    const result = await signedPoll(server.url, daemon.runtime.identity, { nowMs: clock.now() - 5 * 60 * 1000 });
    assert.equal(result.status, 401);
    assert.equal(result.json.error.code, 'clock_skew');
    assert.equal(result.json.error.serverTime, clock.now());
  });

  it('aynı imzalı istek ikinci kez gönderilirse tekrar saldırısı olarak reddedilir', async () => {
    const identity = daemon.runtime.identity;
    const body = '{"state":"locked"}';
    const headers = signRequest({ method: 'POST', path: '/v1/board/poll', body: Buffer.from(body), privateKey: identity.privateKey, boardId: identity.boardId, nowMs: clock.now() });
    const send = () => fetch(`${server.url}/v1/board/poll`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
    assert.equal((await send()).status, 200);
    const replay = await send();
    assert.equal(replay.status, 401);
    assert.equal((await replay.json()).error.code, 'replay');
  });

  it('bir tahtanın kimliği başka tahta adına kullanılamaz', async () => {
    const other = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    await pairDaemon({ daemon: other, admin, className: 'G-2' });
    const result = await signedPoll(server.url, { ...other.runtime.identity, boardId: board.id }, { nowMs: clock.now() });
    assert.equal(result.status, 401);
  });

  it('bilinmeyen tahta 410 alır, kimliksiz istek 401 alır', async () => {
    const result = await signedPoll(server.url, { ...daemon.runtime.identity, boardId: 'yok' }, { nowMs: clock.now() });
    assert.equal(result.status, 410);
    const anonymous = await fetch(`${server.url}/v1/board/poll`, { method: 'POST', body: '{}' });
    assert.equal(anonymous.status, 401);
  });

  it('eşleşme isteği geçersiz anahtarı reddeder', async () => {
    const bad = await fetch(`${server.url}/v1/pairing/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ publicKey: 'bozuk-anahtar-bozuk-anahtar', hostname: 'x' }) });
    assert.equal(bad.status, 400);
  });

  it('tahta sahte komutu kabul etmez', async () => {
    const forger = generateKeyPair();
    const { encodeToken } = await import('@tahta/protocol/token.js');
    const forged = encodeToken({ v: 1, typ: 'unlock', jti: 'sahte', skid: 'sk1', bid: board.id, sub: 'x', iat: 0, exp: 9_999_999_999, dur: 600 }, forger.privateKey);
    const { handleCommand } = await import('../../../tools/dev/board-simulator/command-flow.js');
    await handleCommand(daemon.runtime, { id: 'yok', type: 'unlock', token: forged });
    assert.equal(daemon.view().screen, 'locked');
  });

  it('tahta aynı komutu ikinci kez uygulamaz', async () => {
    await daemon.networkStep();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 10 });
    const identity = daemon.runtime.identity;
    const first = await signedPoll(server.url, identity, { nowMs: clock.now() });
    const command = first.json.command;
    assert.ok(command);
    const { handleCommand } = await import('../../../tools/dev/board-simulator/command-flow.js');
    await handleCommand(daemon.runtime, command);
    assert.equal(daemon.view().screen, 'unlocked');
    await teacher.post(`/v1/teacher/boards/${board.id}/lock`);
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'locked');
    await handleCommand(daemon.runtime, command);
    assert.equal(daemon.view().screen, 'locked');
  });

  it('günlük kaydı tahta olaylarını saklar', async () => {
    const logs = (await admin.get('/v1/admin/logs?limit=500')).json.logs;
    const actions = logs.map((entry) => entry.action);
    assert.ok(actions.includes('command_unlock_applied'));
    assert.ok(actions.includes('board_paired'));
  });
});
