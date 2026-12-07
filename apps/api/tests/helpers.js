import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { MongoClient } from 'mongodb';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { createDaemon } from '../../../tools/dev/board-simulator/daemon.js';

export const ADMIN_PASSWORD = 'Sifre-1234';

export function createClock(start = new Date(2026, 9, 26, 10, 0, 0).getTime()) {
  let current = start;
  return {
    now: () => current,
    advance(milliseconds) {
      current += milliseconds;
    },
  };
}

function storageOptions() {
  const mongoUri = process.env.TEST_MONGODB_URI;
  if (!mongoUri) return {};
  return { mongoUri, mongoDb: `tk_test_${randomUUID().replaceAll('-', '').slice(0, 16)}` };
}

async function dropDatabase({ mongoUri, mongoDb }) {
  const client = new MongoClient(mongoUri);
  await client.connect();
  await client.db(mongoDb).dropDatabase();
  await client.close();
}

export async function startApp(clock, extra = {}) {
  const storage = storageOptions();
  const app = await createApp({ adminPass: ADMIN_PASSWORD, now: clock.now, ...storage, ...extra });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${app.server.address().port}`;
  return {
    app,
    url,
    async close() {
      await app.close();
      if (storage.mongoUri) await dropDatabase(storage);
    },
  };
}

export function temporaryDirectory(prefix = 'tahtakilit-') {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function createApiClient(url) {
  let token = null;
  let refreshToken = null;

  async function send(method, path, body) {
    const response = await fetch(`${url}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    return { status: response.status, json };
  }

  function remember(result) {
    if (result.status !== 200 || !result.json.accessToken) return;
    token = result.json.accessToken;
    refreshToken = result.json.refreshToken;
  }

  async function call(method, path, body) {
    const result = await send(method, path, body);
    const expired = result.status === 401 && result.json.error.code === 'unauthorized' && refreshToken && path !== '/v1/auth/refresh';
    if (!expired) return result;
    remember(await send('POST', '/v1/auth/refresh', { refreshToken }));
    return send(method, path, body);
  }

  return {
    call,
    get: (path) => call('GET', path),
    post: async (path, body = {}) => {
      const result = await call('POST', path, body);
      remember(result);
      return result;
    },
    patch: (path, body = {}) => call('PATCH', path, body),
    remove: (path) => call('DELETE', path),
    async login(role, username, password) {
      const result = await send('POST', '/v1/auth/login', { role, username, password });
      remember(result);
      return result;
    },
  };
}

export async function adminClient(url) {
  const client = createApiClient(url);
  await client.login('admin', 'mudur', ADMIN_PASSWORD);
  return client;
}

export async function createTeacher(admin, url, username = 'ogretmen1', fullName = 'Ayşe Öğretmen') {
  const created = await admin.post('/v1/admin/teachers', { fullName, username });
  const teacher = createApiClient(url);
  await teacher.login('teacher', username, created.json.temporaryPassword);
  await teacher.post('/v1/auth/change-password', {
    currentPassword: created.json.temporaryPassword,
    newPassword: 'Yeni-Parola-1',
  });
  return { teacher, record: created.json.teacher };
}

export function createTestDaemon({ url, clock, directory, drives = () => [], skew = () => 0, waitMs = 0 }) {
  return createDaemon({
    apiUrl: url,
    dataDir: directory,
    fetchImpl: (...args) => globalThis.fetch(...args),
    systemNow: () => clock.now() + skew(),
    hostname: 'test-tahta',
    usbProvider: drives,
    waitMs,
  });
}

export async function pairDaemon({ daemon, admin, className = '1-A' }) {
  await daemon.networkStep();
  await daemon.networkStep();
  const code = daemon.view().code;
  const paired = await admin.post('/v1/admin/boards/pair', { code, className });
  await daemon.networkStep();
  return paired.json.board;
}
