import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { encodeQr, qrToSvg } from '../../board/ui/qr.js';
import { decodeQrImage, decodeQrMatrix } from '../../admin-panel/src/qr-decode.js';
import { extractCode } from '../../admin-panel/src/scanner.js';
import { clockTime, createServerClock, dayLabel, matchesQuery, relativeTime, remainingText } from '@tahta/web-kit/format.js';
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

  it('üretilen QR matrisini ve döndürülmüş matrisleri çözer', () => {
    const rotate = (matrix) => matrix.map((_, y) => matrix.map((__, x) => matrix[matrix.length - 1 - x][y]));
    for (const sample of ['tahtakilit:123456', 'x'.repeat(30), 'x'.repeat(70), 'x'.repeat(78)]) {
      let current = encodeQr(sample);
      for (let step = 0; step < 4; step += 1) {
        assert.equal(decodeQrMatrix(current), sample);
        current = rotate(current);
      }
    }
  });

  it('görüntü piksellerinden QR kodunu ve eşleşme kodunu çıkarır', () => {
    const matrix = encodeQr('tahtakilit:654321');
    const quiet = 4;
    const scale = 6;
    const size = (matrix.length + quiet * 2) * scale;
    const data = new Uint8ClampedArray(size * size * 4);
    data.fill(255);
    for (let my = 0; my < matrix.length; my += 1) {
      for (let mx = 0; mx < matrix.length; mx += 1) {
        if (!matrix[my][mx]) continue;
        for (let py = 0; py < scale; py += 1) {
          for (let px = 0; px < scale; px += 1) {
            const x = (mx + quiet) * scale + px;
            const y = (my + quiet) * scale + py;
            const offset = (y * size + x) * 4;
            data[offset] = 10;
            data[offset + 1] = 10;
            data[offset + 2] = 10;
            data[offset + 3] = 255;
          }
        }
      }
    }
    const decoded = decodeQrImage({ data, width: size, height: size });
    assert.equal(decoded, 'tahtakilit:654321');
    assert.equal(extractCode(decoded), '654321');
    assert.equal(extractCode('TAHTAKILIT: 987654'), '987654');
    assert.equal(extractCode(' 112233 '), '112233');
    assert.equal(extractCode('gecersiz-kod'), null);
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
    await admin.post(`/v1/admin/boards/${board.id}/unlock`, {});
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

  it('açık tahta öğretmen ve yönetici listesinde süresiz görünür', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '9-A' });
    await daemon.networkStep();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, {});
    await daemon.networkStep();
    await daemon.networkStep();
    const fromTeacher = (await teacher.get('/v1/teacher/boards')).json;
    const listed = fromTeacher.boards.find((entry) => entry.id === board.id);
    assert.equal(listed.status, 'unlocked');
    assert.equal(listed.unlockedUntil, null);
    assert.equal(fromTeacher.serverTime, clock.now());
    const fromAdmin = (await admin.get('/v1/admin/boards')).json;
    assert.equal(fromAdmin.boards.find((entry) => entry.id === board.id).unlockedUntil, listed.unlockedUntil);
  });

  it('kilitli tahtada bitiş zamanı boştur', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '10-A' });
    await daemon.networkStep();
    const listed = (await admin.get('/v1/admin/boards')).json.boards.find((entry) => entry.id === board.id);
    assert.equal(listed.unlockedUntil, null);
  });

  it('açık tahta yeniden başlatıldığında otomatik kilitlenir ve sunucuya bildirilir', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '11-A' });
    await daemon.networkStep();
    await teacher.post(`/v1/teacher/boards/${board.id}/unlock`, {});
    await daemon.networkStep();
    await daemon.networkStep();
    assert.equal(daemon.view().screen, 'unlocked');
    daemon.bootStep();
    assert.equal(daemon.view().screen, 'locked');
    await daemon.networkStep();
    const listed = (await admin.get('/v1/admin/boards')).json.boards.find((entry) => entry.id === board.id);
    assert.equal(listed.status, 'locked');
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
    assert.equal(typeof body.dbLatencyMs, 'number');
    assert.equal(body.overview, undefined);
    const admin = await adminClient(server.url);
    const diagnostic = await admin.get('/v1/admin/diagnostics');
    assert.equal(typeof diagnostic.json.overview?.audits, 'number');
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

describe('ayarlar, öğretmen izinleri ve çevrimdışı kontroller', () => {
  const clock = createClock();
  let server;
  let admin;

  before(async () => {
    server = await startApp(clock);
    admin = await adminClient(server.url);
  });

  after(() => server.close());

  it('ayarları kalıcı olarak günceller ve öğretmen tahta kısıtını yönetir', async () => {
    const initial = await admin.get('/v1/admin/settings');
    assert.equal(initial.status, 200);
    assert.equal(initial.json.settings.autoLockAt, '17:00');

    const updated = await admin.patch('/v1/admin/settings', {
      schoolHours: { start: '08:00', end: '16:30', days: [1, 2, 3, 4, 5] },
      autoLockAt: '16:45',
    });
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.json.settings.schoolHours.days, [1, 2, 3, 4, 5]);
    assert.equal(updated.json.settings.autoLockAt, '16:45');

    const fetched = await admin.get('/v1/admin/settings');
    assert.equal(fetched.json.settings.schoolHours.start, '08:00');
    assert.equal(fetched.json.settings.autoLockAt, '16:45');

    const overview = await admin.get('/v1/admin/overview');
    assert.equal(overview.json.schoolHours.end, '16:30');
    assert.equal(overview.json.autoLockAt, '16:45');

    const invalid = await admin.patch('/v1/admin/settings', { schoolHours: { days: [] } });
    assert.equal(invalid.status, 400);

    const daemonA = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const daemonB = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const boardA = await pairDaemon({ daemon: daemonA, admin, className: '7-A' });
    const boardB = await pairDaemon({ daemon: daemonB, admin, className: '7-B' });

    const { teacher, record } = await createTeacher(admin, server.url, 'kisitli');
    assert.deepEqual(record.allowedBoardIds, []);

    const patchedTeacher = await admin.patch(`/v1/admin/teachers/${record.id}`, { allowedBoardIds: [boardA.id] });
    assert.equal(patchedTeacher.status, 200);
    assert.deepEqual(patchedTeacher.json.teacher.allowedBoardIds, [boardA.id]);

    const teacherBoards = await teacher.get('/v1/teacher/boards');
    assert.deepEqual(teacherBoards.json.boards.map((entry) => entry.id), [boardA.id]);
    assert.notEqual(boardB.id, boardA.id);
  });

  it('çevrimdışı tahtada kilitle ve aç isteklerini reddeder, toplu kilitlemede atlar', async () => {
    const onlineDaemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const offlineDaemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const onlineBoard = await pairDaemon({ daemon: onlineDaemon, admin, className: '11-B' });
    const offlineBoard = await pairDaemon({ daemon: offlineDaemon, admin, className: '11-C' });

    await onlineDaemon.networkStep();
    assert.equal((await admin.post(`/v1/admin/boards/${offlineBoard.id}/lock`, {})).status, 409);
    assert.equal((await admin.post(`/v1/admin/boards/${offlineBoard.id}/unlock`, {})).status, 409);

    const bulk = await admin.post('/v1/admin/boards/lock-all', {});
    assert.equal(bulk.status, 200);
    assert.equal(bulk.json.count, 1);

    const boards = (await admin.get('/v1/admin/boards')).json.boards;
    assert.equal(boards.find((entry) => entry.id === onlineBoard.id).status, 'locked');
    assert.equal(boards.find((entry) => entry.id === offlineBoard.id).status, 'offline');
  });

  it('uzaktan güncelleme yayınlar ve çevrimiçi tahtaya komut gönderir', async () => {
    const daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
    const board = await pairDaemon({ daemon, admin, className: '12-B' });
    await daemon.networkStep();

    const pushed = await admin.post('/v1/admin/boards/update-all', {
      version: '0.3.1',
      windowsUrl: 'https://example.com/tahta-kilit-0.3.1.exe',
      linuxUrl: 'https://example.com/tahta-kilit-0.3.1.deb',
      sha256Windows: 'a'.repeat(64),
      sha256Linux: 'b'.repeat(64),
    });
    assert.equal(pushed.status, 200);
    assert.equal(pushed.json.count >= 1, true);
    assert.equal(pushed.json.update.version, '0.3.1');

    const settings = await admin.get('/v1/admin/settings');
    assert.equal(settings.json.settings.boardUpdate.version, '0.3.1');

    const stale = await admin.post(`/v1/admin/boards/${board.id}/update`, { version: '0.3.2' });
    assert.equal(stale.status, 400);
    const single = await admin.post(`/v1/admin/boards/${board.id}/update`, { version: '0.3.1' });
    assert.equal(single.status, 200);
    assert.equal(single.json.update.version, '0.3.1');
    assert.equal(single.json.update.windowsUrl, 'https://example.com/tahta-kilit-0.3.1.exe');
  });
});
