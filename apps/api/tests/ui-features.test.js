import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { encodeQr, qrToSvg } from '../../board/ui/qr.js';
import { clockTime, createServerClock, dayLabel, matchesQuery, quickMinutes, relativeTime, remainingText } from '@tahta/web-kit/format.js';
import { adminClient, createClock, createTeacher, createTestDaemon, pairDaemon, startApp, temporaryDirectory } from './helpers.js';

const MINUTE = 60 * 1000;

describe('QR kodu', () => {
  it('kısa metin için 21x21 matris ve üç bulucu desen üretir', () => {
    const matrix = encodeQr('tahtakilit:123456');
    assert.equal(matrix.length, 21);
    for (const [row, column] of [[0, 0], [0, 14], [14, 0]]) {
      assert.equal(matrix[row][column], true);
      assert.equal(matrix[row + 3][column + 3], true);
      assert.equal(matrix[row + 1][column + 1], false);
    }
  });

  it('uzun metinde sürüm büyür, çok uzun metni reddeder', () => {
    assert.equal(encodeQr('x'.repeat(30)).length, 25);
    assert.equal(encodeQr('x'.repeat(70)).length, 33);
    assert.throws(() => encodeQr('x'.repeat(100)));
  });

  it('aynı metin aynı matrisi verir ve svg üretir', () => {
    assert.deepEqual(encodeQr('abc'), encodeQr('abc'));
    const svg = qrToSvg(encodeQr('abc'));
    assert.match(svg, /^<svg[^>]+viewBox="0 0 29 29"/);
    assert.match(svg, /<path d="M/);
  });
});

describe('biçimlendirme', () => {
  const now = Date.UTC(2026, 9, 26, 10, 0, 0);

  it('göreli zamanı yazar', () => {
    assert.equal(relativeTime(null, now), 'Hiç görülmedi');
    assert.equal(relativeTime(now - 5000, now), 'az önce');
    assert.equal(relativeTime(now - 40_000, now), '40 sn önce');
    assert.equal(relativeTime(now - 5 * MINUTE, now), '5 dk önce');
    assert.equal(relativeTime(now - 3 * 60 * MINUTE, now), '3 sa önce');
    assert.equal(relativeTime(now - 50 * 60 * MINUTE, now), '2 gün önce');
  });

  it('kalan süreyi yazar', () => {
    assert.equal(remainingText(null, now), '');
    assert.equal(remainingText(now - 1, now), '');
    assert.equal(remainingText(now + 20_000, now), '1 dakikadan az kaldı');
    assert.equal(remainingText(now + 12 * MINUTE - 1, now), '12 dk kaldı');
  });

  it('hızlı süre seçeneklerini üst sınıra göre kırpar', () => {
    assert.deepEqual(quickMinutes(120), [15, 30, 45, 60, 90, 120]);
    assert.deepEqual(quickMinutes(40), [15, 30]);
    assert.deepEqual(quickMinutes(10), [10]);
  });

  it('arama Türkçe harfleri ve büyük harfi doğru eşler', () => {
    assert.equal(matchesQuery(['IŞIK Sınıfı'], 'ışık'), true);
    assert.equal(matchesQuery(['5-A'], '6'), false);
    assert.equal(matchesQuery(['x'], '  '), true);
  });

  it('sunucu saati farkını telafi eder', () => {
    let local = 1000;
    const clock = createServerClock(() => local);
    clock.update(6000);
    local = 1500;
    assert.equal(clock.now(), 6500);
    clock.update(undefined);
    assert.equal(clock.now(), 6500);
  });

  it('gün etiketleri bugün ve dün için çalışır', () => {
    const today = new Date(2026, 9, 26, 15, 0, 0).getTime();
    assert.equal(dayLabel(today, today), 'Bugün');
    assert.equal(dayLabel(today - 24 * 60 * MINUTE, today), 'Dün');
    assert.match(clockTime(today), /^\d{2}:\d{2}$/);
  });
});

describe('özet ve kalan süre', () => {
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

  it('özet tahta sayılarını, öğretmen ve anahtar sayısını verir', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '8-A' });
    await daemon.networkStep();
    await admin.post(`/v1/admin/boards/${board.id}/unlock`, { minutes: 30 });
    await daemon.networkStep();
    await daemon.networkStep();
    const overview = (await admin.get('/v1/admin/overview')).json;
    assert.equal(overview.boards.total, 1);
    assert.equal(overview.boards.unlocked, 1);
    assert.equal(overview.boards.offline, 0);
    assert.equal(overview.teachers.total, 1);
    assert.equal(overview.activeKeys, 0);
    assert.equal(overview.serverTime, clock.now());
    assert.match(overview.autoLockAt, /^\d{2}:\d{2}$/);
  });

  it('özet sadece yöneticiye açıktır', async () => {
    assert.equal((await teacher.get('/v1/admin/overview')).status, 403);
    const anonymous = await fetch(`${server.url}/v1/admin/overview`);
    assert.equal(anonymous.status, 401);
  });

  it('telefon uygulamasından açılan tahta süre sınırı olmadan açık görünür', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '9-A' });
    await daemon.networkStep();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, { minutes: 45 });
    await daemon.networkStep();
    await daemon.networkStep();
    const fromTeacher = (await teacher.get('/v1/teacher/boards')).json;
    const listed = fromTeacher.boards.find((entry) => entry.id === board.id);
    assert.equal(listed.status, 'unlocked');
    assert.equal(listed.unlockedUntil, null);
    assert.equal(fromTeacher.serverTime, clock.now());
    const fromAdmin = (await admin.get('/v1/admin/boards')).json;
    assert.equal(fromAdmin.boards.find((entry) => entry.id === board.id).unlockedUntil, null);
    clock.advance(24 * 60 * MINUTE);
    await daemon.localStep();
    assert.equal(daemon.view().screen, 'unlocked');
  });

  it('kilitli tahtada bitiş zamanı boştur', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '10-A' });
    await daemon.networkStep();
    const listed = (await admin.get('/v1/admin/boards')).json.boards.find((entry) => entry.id === board.id);
    assert.equal(listed.unlockedUntil, null);
  });
});

describe('API genel davranışı', () => {
  let server;

  before(async () => {
    server = await startApp(createClock());
  });

  after(() => server.close());

  it('sağlık ucu depolama türünü bildirir', async () => {
    const response = await fetch(`${server.url}/v1/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.ok(['memory', 'mongodb'].includes(body.storage));
  });

  it('Tauri kaynaklarına CORS izni verir, bilinmeyen kaynağa vermez', async () => {
    const allowed = await fetch(`${server.url}/v1/health`, { headers: { origin: 'http://tauri.localhost' } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://tauri.localhost');
    const denied = await fetch(`${server.url}/v1/health`, { headers: { origin: 'https://kotu.example' } });
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    const preflight = await fetch(`${server.url}/v1/auth/login`, { method: 'OPTIONS', headers: { origin: 'tauri://localhost', 'access-control-request-method': 'POST' } });
    assert.equal(preflight.status, 204);
    assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/);
  });

  it('platform önekini (/api) tanır ve bilinmeyen yolları 404 yapar', async () => {
    assert.equal((await fetch(`${server.url}/api/v1/health`)).status, 200);
    assert.equal((await fetch(`${server.url}/yok`)).status, 404);
  });
});
