import { expect, test as base } from '@playwright/test';
import { createUiServer } from '../../tools/dev/board-simulator/ui-server.js';

const test = base.extend({
  board: async ({}, use) => {
    const view = { screen: 'locked', code: null, className: '5-B', online: true, notice: null };
    const submitted = [];
    const server = createUiServer({
      daemon: {
        view: () => view,
        submitCode: (code) => { submitted.push(code); return false; },
      },
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      await use({ url: `http://127.0.0.1:${server.address().port}`, view, submitted });
    } finally {
      const closed = new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      server.closeAllConnections();
      await closed;
    }
  },
});

test('tahta kod bekler, yenilenen QR kodunu gösterir ve eşleşince kilitli ekrana geçer', async ({ page, board }) => {
  Object.assign(board.view, { screen: 'pairing', online: false });
  await page.goto(board.url);
  const qr = page.getByRole('img', { name: 'Eşleşme QR kodu' });
  await expect(page.getByText('Sunucuya bağlanılıyor...')).toBeVisible();
  await expect(qr).toHaveCount(0);

  Object.assign(board.view, { code: '123456', online: true });
  await expect(page.getByText('123456', { exact: true })).toBeVisible();
  await expect(qr).toBeVisible();
  const first = await qr.locator('path').getAttribute('d');
  board.view.code = '654321';
  await expect(page.getByText('654321', { exact: true })).toBeVisible();
  await expect(qr.locator('path')).not.toHaveAttribute('d', first);

  Object.assign(board.view, { screen: 'locked', code: null });
  await expect(page.getByText('5-B', { exact: true })).toBeVisible();
  await expect(qr).toHaveCount(0);
});

test('tuş takımı eksik kodu göndermez ve klavye ile ekran tuşlarını birlikte işler', async ({ page, board }) => {
  await page.goto(board.url);
  const keypad = page.locator('.keypad');
  const lock = page.locator('.lock-icon');
  await lock.press('Enter');
  await expect(keypad).toHaveClass(/\bkeypad-open\b/);
  await page.keyboard.press('9');
  await page.keyboard.press('Escape');
  await expect(keypad).not.toHaveClass(/\bkeypad-open\b/);
  expect(board.submitted).toEqual([]);

  await page.locator('.keypad-toggle').click();
  await expect(keypad.locator('.dot-fill')).toHaveCount(0);
  await page.keyboard.press('1');
  await page.keyboard.press('9');
  await page.keyboard.press('Backspace');
  await keypad.getByRole('button', { name: '2', exact: true }).click();
  await page.keyboard.press('3');
  const request = page.waitForRequest((entry) => entry.method() === 'POST' && entry.url().endsWith('/code'));
  await keypad.getByRole('button', { name: '4', exact: true }).click();
  expect((await request).postDataJSON()).toEqual({ code: '1234' });
  await expect.poll(() => board.submitted).toEqual(['1234']);
});

test('tahta bağlantı kaybında kilitli kalır ve bağlantı dönünce ekran durumunu günceller', async ({ page, board }) => {
  await page.goto(board.url);
  const screen = page.locator('#screen');
  const stateRoute = '**/state';
  await expect(page.getByText('Bağlı', { exact: true })).toBeVisible();
  await page.route(stateRoute, (route) => route.abort());
  await expect(page.getByText('Çevrimdışı', { exact: true })).toBeVisible();
  await expect(screen).toHaveClass('screen screen-locked');

  board.view.notice = 'code_connection_error';
  await page.unroute(stateRoute);
  await expect(page.getByRole('status')).toHaveText('Şifre sunucusuna ulaşılamadı. Bağlantıyı kontrol edin.');
  await expect(page.getByText('Bağlı', { exact: true })).toBeVisible();
  Object.assign(board.view, { screen: 'unlocked', notice: null });
  await expect(screen).toHaveClass(/\bscreen-opening\b/);
  board.view.screen = 'locked';
  await expect(screen).toHaveClass('screen screen-locked');
});
