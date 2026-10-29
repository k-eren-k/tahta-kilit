import { T } from '@tahta/web-kit/tr.js';
import { confirmDialog, dialog, field, h, mount, showError, toast } from '@tahta/web-kit/dom.js';
import { createServerClock, matchesQuery, relativeTime, remainingText } from '@tahta/web-kit/format.js';
import { chipRow, emptyState, minutePicker, searchBox } from '@tahta/web-kit/widgets.js';
import { actionSheet } from '@tahta/web-kit/rows.js';
import { changedSince, startPolling } from '@tahta/web-kit/poller.js';
import { scanPairingCode, scanSupported } from './scanner.js';

const REFRESH_MS = 2500;
const STATUS_TEXT = { locked: T.statusLocked, unlocked: T.statusUnlocked, offline: T.statusOffline };
const FILTERS = [
  { id: 'all', label: T.filterAll },
  { id: 'unlocked', label: T.countOpen },
  { id: 'locked', label: T.countLocked },
  { id: 'offline', label: T.countOffline },
];

function askName(title, initial, onSave) {
  const input = h('input', { type: 'text', value: initial, maxlength: '60' });
  const cancel = h('button', { class: 'button', onClick: () => node.close() }, T.cancel);
  const save = h('button', { class: 'button button-primary action', onClick: async () => (await onSave(input.value.trim())) && node.close() }, T.save);
  const node = dialog(title, field(T.className, input), [cancel, save]);
}

function askMinutes(board, settings, onSend) {
  const picker = minutePicker({ maximum: settings.maxUnlockMinutes, fallback: settings.defaultUnlockMinutes });
  const cancel = h('button', { class: 'button', onClick: () => node.close() }, T.cancel);
  const send = h('button', { class: 'button button-unlock action', onClick: async () => (await onSend(Number(picker.input.value))) && node.close() }, T.unlock);
  const node = dialog(`${T.unlockTitle}: ${board.className}`, picker.node, [cancel, send]);
}

function openPairDialog(onSave) {
  const code = h('input', { type: 'text', inputmode: 'numeric', maxlength: '6', autocomplete: 'off' });
  code.addEventListener('input', () => {
    code.value = code.value.replace(/\D/g, '').slice(0, 6);
  });
  const className = h('input', { type: 'text', maxlength: '60' });
  const scan = scanSupported()
    ? h('button', { class: 'button action', onClick: async () => { code.value = (await scanPairingCode()) || code.value; } }, T.scanQr)
    : h('p', { class: 'muted' }, T.scanUnsupported);
  const cancel = h('button', { class: 'button', onClick: () => node.close() }, T.cancel);
  const save = h('button', { class: 'button button-primary action', onClick: async () => (await onSave(code.value, className.value.trim())) && node.close() }, T.save);
  const node = dialog(T.addBoard, h('div', { class: 'stack' }, scan, field(T.pairingCode, code), field(T.className, className)), [cancel, save]);
}

export function renderBoards(root, { client }) {
  const clock = createServerClock();
  const state = { boards: [], filter: 'all', query: '', settings: { maxUnlockMinutes: 120, defaultUnlockMinutes: 40 } };
  const list = h('div', { class: 'stack' });
  const filters = h('div');

  async function run(task, message) {
    try {
      await task();
      if (message) toast(message);
      await load();
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  function card(board) {
    const remaining = remainingText(board.unlockedUntil, clock.now());
    const unlock = (minutes) => run(() => client.post(`/v1/admin/boards/${board.id}/unlock`, { minutes }), T.unlockSent);
    const rename = (name) => run(() => client.patch(`/v1/admin/boards/${board.id}`, { className: name }));
    const remove = async () => (await confirmDialog(T.confirmDeleteBoard)) && run(() => client.remove(`/v1/admin/boards/${board.id}`));
    return h('div', { class: `card stack board-card board-card-${board.status}` },
      h('div', { class: 'row spread' }, h('h2', { class: 'board-name' }, board.className), h('span', { class: `badge badge-${board.status}` }, STATUS_TEXT[board.status])),
      h('div', { class: 'meta' },
        h('span', {}, `${T.lastSeen}: ${relativeTime(board.lastSeenAt, clock.now())}`),
        remaining ? h('span', { class: 'meta-strong' }, remaining) : null),
      h('div', { class: 'row' },
        h('button', { class: 'button button-unlock action', onClick: () => askMinutes(board, state.settings, unlock) }, T.unlock),
        h('button', { class: 'button action', disabled: board.status === 'locked', onClick: () => run(() => client.post(`/v1/admin/boards/${board.id}/lock`), T.lockSent) }, T.lock),
        h('button', {
          class: 'button action more-button',
          'aria-label': T.more,
          onClick: () => actionSheet(board.className, STATUS_TEXT[board.status], [
            { label: T.rename, run: () => askName(T.rename, board.className, rename) },
            { label: T.delete, danger: true, run: remove },
          ]),
        }, '···')));
  }

  function drawList() {
    const shown = state.boards.filter((board) => (state.filter === 'all' || board.status === state.filter) && matchesQuery([board.className], state.query));
    const empty = state.boards.length ? emptyState(T.noResults) : emptyState(T.noBoards, T.noBoardsHelp);
    if (!changedSince(list, [shown, state.boards.length, Math.floor(clock.now() / 60000)])) return;
    mount(list, ...(shown.length ? shown.map(card) : [empty]));
  }

  function drawFilters() {
    mount(filters, chipRow(FILTERS, state.filter, (id) => {
      state.filter = id;
      drawFilters();
      drawList();
    }));
  }

  function show(data, settings, fresh) {
    if (fresh) clock.update(data.serverTime);
    state.boards = data.boards;
    state.settings = settings.settings;
    drawList();
  }

  async function load() {
    try {
      const [data, settings] = await Promise.all([client.get('/v1/admin/boards'), client.get('/v1/admin/settings')]);
      show(data, settings, true);
    } catch (error) {
      showError(error);
    }
  }

  const pair = (code, className) => run(() => client.post('/v1/admin/boards/pair', { code, className }), T.boardAdded);
  const add = h('button', { class: 'button button-primary action', onClick: () => openPairDialog(pair) }, T.addBoard);
  const lockAll = h('button', { class: 'button action', onClick: () => run(() => client.post('/v1/admin/boards/lock-all'), T.lockAllDone) }, T.lockAll);
  const search = searchBox(T.searchBoards, (value) => {
    state.query = value;
    drawList();
  });
  mount(root, h('div', { class: 'row' }, add, lockAll), search, filters, list);
  drawFilters();
  const cachedBoards = client.peek('/v1/admin/boards');
  const cachedSettings = client.peek('/v1/admin/settings');
  if (cachedBoards && cachedSettings) show(cachedBoards, cachedSettings, false);
  return startPolling(load, REFRESH_MS);
}
