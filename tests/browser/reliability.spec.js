import { expect, test } from '@playwright/test';
import { ADMIN_PASSWORD, adminClient, createApiClient, createClock, createTeacher, createTestDaemon, pairDaemon, startApp, temporaryDirectory } from '../../apps/api/tests/helpers.js';

let server;
let daemon;
let teacherSession;
let adminSession;

test.beforeAll(async () => {
  const clock = createClock(Date.now());
  server = await startApp(clock);
  const admin = await adminClient(server.url);
  adminSession = (await createApiClient(server.url).login('admin', 'mudur', ADMIN_PASSWORD)).json;
  await createTeacher(admin, server.url, 'tarayici-fixture', 'Tarayıcı Öğretmeni');
  teacherSession = (await createApiClient(server.url).login('teacher', 'tarayici-fixture', 'Yeni-Parola-1')).json;
  daemon = createTestDaemon({ url: server.url, clock, directory: temporaryDirectory() });
  await pairDaemon({ daemon, admin, className: '5-B' });
  await daemon.networkStep();
});

test.afterAll(async () => {
  if (server) await server.close();
});

async function open(page, role, session, route) {
  await page.addInitScript(({ key, value }) => window.localStorage.setItem(key, JSON.stringify(value)), {
    key: `tahtakilit.${role}`, value: session,
  });
  await page.goto(server.url + route);
}

test('öğretmen arayüzü tahta onayını bekler ve gerçek kilit durumunu gösterir', async ({ page }) => {
  await open(page, 'teacher', teacherSession, '/ogretmen/');
  const board = page.getByRole('article').filter({ hasText: '5-B' });
  await expect(board.getByText('Kilitli', { exact: true })).toBeVisible();
  const queued = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/unlock'));
  await board.getByRole('button', { name: 'Aç', exact: true }).click();
  expect((await queued).ok()).toBe(true);
  await expect(board.getByText('Açılıyor', { exact: true })).toBeVisible();
  await daemon.networkStep();
  await expect(board.getByRole('button', { name: 'Kilitle', exact: true })).toBeEnabled();
});

test('HTML geçit yanıtını boş tahta listesi olarak göstermez', async ({ page }) => {
  await page.route('**/v1/teacher/boards', (route) => route.fulfill({
    status: 200, contentType: 'text/html', body: '<html>Filtre sayfası</html>',
  }));
  await open(page, 'teacher', teacherSession, '/ogretmen/');
  await expect(page.getByText('Sunucu beklenen yanıtı vermedi.', { exact: false })).toBeVisible();
});

test('Android USB köprüsü izin hatasını sürücü yok durumundan ayırır', async ({ page }) => {
  await page.addInitScript(() => {
    window.TahtaUsb = { list(id) { window.__tahtaUsb(id, { error: 'permission_denied' }); } };
  });
  await open(page, 'teacher', teacherSession, '/ogretmen/');
  await page.getByRole('button', { name: 'Hesap', exact: true }).click();
  await page.getByText('Flash bellek anahtarı', { exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'USB sürücüleri denetlenemedi.' })).toBeVisible();
});

test('yönetici bağlantı ve sürüm teşhisini açabilir', async ({ page }) => {
  await open(page, 'admin', adminSession, '/idare/');
  await page.getByText('Bağlantı ve sürüm teşhisi', { exact: true }).click();
  await expect(page.getByText(/API .* · .* · DB [0-9]+ ms/)).toBeVisible();
});
