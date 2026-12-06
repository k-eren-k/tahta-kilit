import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { chipOptions, countBoards, displayBoard, filterBoards, pendingOutcome, PENDING_MS, sortBoards } from '@tahta/web-kit/board-view.js';
import { countdownText, dateText, durationText } from '@tahta/web-kit/format.js';
import { createKeyedList } from '@tahta/web-kit/list.js';
import { changedSince } from '@tahta/web-kit/poller.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { createLoader } from '../../admin-panel/src/requests.js';

const MINUTE = 60_000;
const NOW = Date.UTC(2026, 9, 26, 10, 0, 0);
const unlockedBoard = { id: 'a', className: '5-A', status: 'unlocked', unlockedUntil: null, lastSeenAt: NOW };
const lockedBoard = { id: 'b', className: '5-B', status: 'locked', lastSeenAt: NOW };
const offlineBoard = { id: 'c', className: '5-C', status: 'offline', lastSeenAt: NOW - 10 * MINUTE };

describe('tahta görünümü', () => {
  it('açma beklemesini sonuçlandırır', () => {
    const pending = { kind: 'unlock', expiresAt: NOW + PENDING_MS };
    assert.equal(pendingOutcome(lockedBoard, undefined, NOW), 'none');
    assert.equal(pendingOutcome(lockedBoard, pending, NOW + 1000), 'waiting');
    assert.equal(pendingOutcome(unlockedBoard, pending, NOW + 1000), 'waiting');
    assert.equal(pendingOutcome(unlockedBoard, { ...pending, status: 'applied' }, NOW + 1000), 'done');
    assert.equal(pendingOutcome(lockedBoard, pending, NOW + PENDING_MS + 1), 'expired');
  });

  it('kilitleme beklemesini sonuçlandırır', () => {
    const pending = { kind: 'lock', expiresAt: NOW + PENDING_MS };
    assert.equal(pendingOutcome(unlockedBoard, pending, NOW + 1000), 'waiting');
    assert.equal(pendingOutcome(unlockedBoard, pending, NOW + PENDING_MS + 1), 'expired');
    assert.equal(pendingOutcome(lockedBoard, pending, NOW + 1000), 'waiting');
    assert.equal(pendingOutcome(offlineBoard, pending, NOW + 1000), 'waiting');
    assert.equal(pendingOutcome(undefined, pending, NOW + 1000), 'waiting');
    assert.equal(pendingOutcome(offlineBoard, { ...pending, status: 'rejected' }, NOW + 1000), 'rejected');
  });

  it('bekleyen işlemi ara durum olarak gösterir', () => {
    const opening = displayBoard(lockedBoard, { kind: 'unlock', expiresAt: NOW + PENDING_MS }, NOW);
    assert.deepEqual([opening.status, opening.busy], ['locked', 'opening']);
    const closing = displayBoard(unlockedBoard, { kind: 'lock', expiresAt: NOW + PENDING_MS }, NOW);
    assert.deepEqual([closing.status, closing.busy], ['unlocked', 'closing']);
    assert.equal(displayBoard(lockedBoard, { kind: 'lock', status: 'applied', expiresAt: NOW + PENDING_MS }, NOW).busy, null);
  });

  it('favorileri öne alır, sırayı bozmaz', () => {
    const views = [{ id: 'a' }, { id: 'b', favorite: true }, { id: 'c' }, { id: 'd', favorite: true }];
    assert.deepEqual(sortBoards(views).map((view) => view.id), ['b', 'd', 'a', 'c']);
  });

  it('süzgeçte işlem gören tahtayı kaybetmez', () => {
    const views = [
      { className: '5-A', status: 'unlocked' },
      { className: 'Fen', status: 'locked', favorite: true },
      { className: '8-B', status: 'offline' },
      { className: '9-C', status: 'unlocked', busy: 'opening' },
    ];
    const names = (options) => filterBoards(views, options).map((view) => view.className);
    assert.deepEqual(names({ filter: 'locked' }), ['Fen', '9-C']);
    assert.deepEqual(names({ filter: 'unlocked' }), ['5-A', '9-C']);
    assert.deepEqual(names({ filter: 'favorites' }), ['Fen', '9-C']);
    assert.deepEqual(names({ filter: 'all', query: 'FEN' }), ['Fen']);
    assert.deepEqual(names({}), ['5-A', 'Fen', '8-B', '9-C']);
  });

  it('durumları ve favorileri sayar', () => {
    const counts = countBoards([{ status: 'unlocked' }, { status: 'locked', favorite: true }, { status: 'locked' }, { status: 'offline' }]);
    assert.deepEqual(counts, { all: 4, unlocked: 1, locked: 2, offline: 1, favorites: 1 });
  });

  it('süzgeç düğmelerini duruma göre gizler', () => {
    const counts = { all: 6, unlocked: 2, locked: 4, offline: 0, favorites: 0 };
    const plain = chipOptions(counts, 'all', false);
    assert.deepEqual(plain.map((option) => option.id), ['all', 'unlocked', 'locked', 'offline']);
    assert.equal(plain.find((option) => option.id === 'offline').hidden, true);
    assert.equal(chipOptions({ ...counts, offline: 1 }, 'all', false).at(-1).hidden, false);
    const withFavorites = chipOptions(counts, 'all', true);
    assert.equal(withFavorites.find((option) => option.id === 'favorites').hidden, true);
    assert.equal(chipOptions(counts, 'favorites', true).find((option) => option.id === 'favorites').hidden, false);
  });
});

describe('yeni biçimlendirmeler', () => {
  it('geri sayımı yazar', () => {
    assert.equal(countdownText(0), '00:00');
    assert.equal(countdownText(-5000), '00:00');
    assert.equal(countdownText(500), '00:01');
    assert.equal(countdownText(59_000), '00:59');
    assert.equal(countdownText(60_000), '01:00');
    assert.equal(countdownText(3_661_000), '1:01:01');
  });

  it('süreyi ve tarihi yazar', () => {
    assert.equal(durationText(45), '45 dk');
    assert.equal(durationText(60), '1 sa');
    assert.equal(durationText(90), '1 sa 30 dk');
    assert.equal(durationText(480), '8 sa');
    const moment = Date.UTC(2026, 11, 31, 12);
    assert.equal(dateText(moment, { short: true }), '31.12.2026');
    assert.equal(dateText(moment), '31 Aralık 2026');
  });

  it('değişmeyen veriyi yeniden çizdirmez', () => {
    const holder = {};
    assert.equal(changedSince(holder, [1, 2]), true);
    assert.equal(changedSince(holder, [1, 2]), false);
    assert.equal(changedSince(holder, [1, 3]), true);
  });
});

function fakeContainer() {
  const children = [];
  const container = {
    children,
    inserts: 0,
    get firstChild() {
      return children[0] || null;
    },
    insertBefore(node, reference) {
      const at = children.indexOf(node);
      if (at >= 0) children.splice(at, 1);
      children.splice(reference ? children.indexOf(reference) : children.length, 0, node);
      node.parent = container;
      container.inserts += 1;
    },
  };
  return container;
}

function fakeNode(id) {
  return {
    id,
    parent: null,
    get nextSibling() {
      return this.parent.children[this.parent.children.indexOf(this) + 1] || null;
    },
    remove() {
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = null;
    },
  };
}

describe('anahtarlı liste', () => {
  function setup() {
    const container = fakeContainer();
    const entries = new Map();
    const list = createKeyedList(container, {
      key: (item) => item.id,
      create: (item) => {
        const entry = { node: fakeNode(item.id), updates: 0, destroyed: false, update: () => { entry.updates += 1; }, destroy: () => { entry.destroyed = true; } };
        entries.set(item.id, entry);
        return entry;
      },
    });
    return { container, entries, list };
  }
  const ids = (container) => container.children.map((node) => node.id);

  it('aynı öğeleri tekrar yerleştirmez ama günceller', () => {
    const { container, entries, list } = setup();
    list.set([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    assert.deepEqual(ids(container), ['a', 'b', 'c']);
    const inserts = container.inserts;
    list.set([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    assert.equal(container.inserts, inserts);
    assert.equal(entries.get('b').updates, 2);
  });

  it('sırayı değiştirir, düğümleri korur, kalkanı yok eder', () => {
    const { container, entries, list } = setup();
    list.set([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
    const nodeOfA = entries.get('a').node;
    list.set([{ id: 'c' }, { id: 'a' }]);
    assert.deepEqual(ids(container), ['c', 'a']);
    assert.equal(entries.get('a').node, nodeOfA);
    assert.equal(entries.get('b').destroyed, true);
    assert.equal(list.size(), 2);
    list.clear();
    assert.deepEqual(ids(container), []);
    assert.equal(entries.get('c').destroyed, true);
  });
});

describe('istek yardımcıları', () => {
  it('yüklemeyi sonuca göre yönlendirir', async () => {
    const calls = [];
    const load = createLoader({ onSessionEnd: () => calls.push('end'), onFailure: (error) => calls.push(`fail:${error.code}`), onSuccess: () => calls.push('ok') });
    assert.equal(await load(async () => {}), true);
    assert.equal(await load(async () => { throw Object.assign(new Error('x'), { status: 401 }); }), false);
    assert.equal(await load(async () => { throw Object.assign(new Error('x'), { status: 500, code: 'server_error' }); }), false);
    assert.deepEqual(calls, ['ok', 'end', 'fail:server_error']);
  });
});
