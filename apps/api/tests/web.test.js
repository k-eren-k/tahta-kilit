import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { createKiosk } from '../../../tools/dev/board-simulator/kiosk.js';
import { createUiServer } from '../../../tools/dev/board-simulator/ui-server.js';

function collect(directory) {
  return readdirSync(directory).flatMap((name) => {
    const full = join(directory, name);
    return statSync(full).isDirectory() ? collect(full) : [full];
  });
}

const ROOT = resolve(import.meta.dirname, '..', '..', '..');

describe('web arayüzü', () => {
  it('tüm arayüz betiklerinin sözdizimi geçerlidir', () => {
    const directories = ['apps/admin-panel/src', 'apps/teacher-panel/src', 'shared/js/web-kit', 'apps/board/ui'];
    const files = directories.flatMap((directory) => collect(join(ROOT, directory))).filter((file) => file.endsWith('.js') && !file.includes('node_modules') && !file.includes('/dist/'));
    assert.ok(files.length > 15);
    for (const file of files) execFileSync(process.execPath, ['--check', file]);
  });

  it('uygulama sayfaları giriş betiğine bağlanır', () => {
    for (const app of ['admin-panel', 'teacher-panel']) {
      assert.ok(readdirSync(join(ROOT, 'apps', app)).includes('index.html'));
      assert.ok(readdirSync(join(ROOT, 'apps', app, 'src')).includes('main.js'));
    }
  });
});

describe('tahta arayüz sunucusu', () => {
  it('durumu JSON olarak verir ve sadece GET kabul eder', async () => {
    const view = { screen: 'pairing', code: '123456', className: '', online: true, notice: null, unlockedUntil: null };
    const ui = createUiServer({ daemon: { view: () => view } });
    await new Promise((resolve) => ui.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${ui.address().port}`;
    assert.deepEqual(await (await fetch(`${base}/state`)).json(), view);
    assert.equal((await fetch(`${base}/`)).status, 200);
    assert.equal((await fetch(`${base}/screen.js`)).status, 200);
    assert.equal((await fetch(`${base}/state`, { method: 'POST' })).status, 405);
    assert.equal((await fetch(`${base}/daemon.js`)).status, 404);
    await new Promise((resolve) => ui.close(resolve));
  });
});

describe('kiosk tarayıcı denetçisi', () => {
  function fakeSpawn(log) {
    return () => {
      const child = new EventEmitter();
      child.kill = () => {
        log.push('kill');
        child.emit('exit');
      };
      log.push('spawn');
      return child;
    };
  }

  it('kilitliyken tarayıcıyı açar, açıkken kapatır, ulaşılamazsa kilitli gösterir', async () => {
    const log = [];
    let screen = 'locked';
    const fetchImpl = async () => {
      if (screen === 'down') throw new Error('kapalı');
      return { json: async () => ({ screen }) };
    };
    const kiosk = createKiosk({ stateUrl: 'x', command: 'x', fetchImpl, spawnImpl: fakeSpawn(log) });
    await kiosk.step();
    await kiosk.step();
    assert.deepEqual(log, ['spawn']);
    screen = 'unlocked';
    await kiosk.step();
    assert.deepEqual(log, ['spawn', 'kill']);
    assert.equal(kiosk.isShowing(), false);
    screen = 'locked';
    await kiosk.step();
    assert.equal(kiosk.isShowing(), true);
    screen = 'down';
    await kiosk.step();
    assert.equal(kiosk.isShowing(), true);
  });
});
