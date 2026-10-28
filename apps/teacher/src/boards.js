import { T } from '@tahta/web-kit/tr.js';
import { renderChangePassword } from '@tahta/web-kit/auth-views.js';
import { confirmDialog, dialog, h, mount, showError, toast } from '@tahta/web-kit/dom.js';
import { createServerClock, matchesQuery, relativeTime, remainingText } from '@tahta/web-kit/format.js';
import { emptyState, minutePicker, navBar, searchBox, statTile } from '@tahta/web-kit/widgets.js';

const REFRESH_MS = 4000;
const SEARCH_THRESHOLD = 5;
const STATUS_TEXT = { locked: T.statusLocked, unlocked: T.statusUnlocked, offline: T.statusOffline };

function boardCard(board, clock, actions) {
  const remaining = remainingText(board.unlockedUntil, clock.now());
  const unlock = h('button', { class: 'button button-unlock action', disabled: board.status === 'offline', onClick: () => actions.unlock(board) }, T.unlock);
  const lock = h('button', { class: 'button action', disabled: board.status !== 'unlocked', onClick: () => actions.lock(board) }, T.lock);
  return h('div', { class: `card stack board-card board-card-${board.status}` },
    h('div', { class: 'row spread' }, h('h2', { class: 'board-name' }, board.className), h('span', { class: `badge badge-${board.status}` }, STATUS_TEXT[board.status])),
    h('div', { class: 'meta' },
      board.status === 'offline' ? h('span', {}, `${T.lastSeen}: ${relativeTime(board.lastSeenAt, clock.now())}`) : null,
      remaining ? h('span', { class: 'meta-strong' }, remaining) : null),
    h('div', { class: 'row' }, unlock, lock));
}

function openUnlockDialog(board, defaults, send) {
  const picker = minutePicker({ maximum: defaults.max, fallback: defaults.fallback });
  const cancel = h('button', { class: 'button', onClick: () => node.close() }, T.cancel);
  const confirm = h('button', {
    class: 'button button-unlock action',
    onClick: async () => {
      if (await send(board, Number(picker.input.value))) node.close();
    },
  }, T.unlock);
  const node = dialog(`${T.unlockTitle}: ${board.className}`, picker.node, [cancel, confirm]);
}

function summary(boards) {
  const count = (status) => boards.filter((board) => board.status === status).length;
  return h('div', { class: 'tiles tiles-3' }, statTile(T.countOpen, count('unlocked'), 'success'), statTile(T.countLocked, count('locked'), 'neutral'), statTile(T.countOffline, count('offline'), count('offline') ? 'warning' : 'neutral'));
}

export function renderBoards(root, { client, onLogout }) {
  const clock = createServerClock();
  const state = { boards: [], query: '', defaults: { fallback: 40, max: 120 } };
  const list = h('div', { class: 'stack' }, h('p', { class: 'muted' }, T.loading));
  const tiles = h('div');
  const searchHolder = h('div');
  let timer = null;

  async function post(path, body, message) {
    try {
      await client.post(path, body);
      toast(message);
      await load();
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  const actions = {
    unlock: (board) => openUnlockDialog(board, state.defaults, (target, minutes) => post(`/v1/teacher/boards/${target.id}/unlock`, { minutes }, T.unlockSent)),
    lock: async (board) => (await confirmDialog(`${board.className}: ${T.confirmLock}`)) && post(`/v1/teacher/boards/${board.id}/lock`, {}, T.lockSent),
  };

  function draw() {
    const shown = state.boards.filter((board) => matchesQuery([board.className], state.query));
    const empty = state.boards.length ? emptyState(T.noResults) : emptyState(T.noBoards);
    mount(tiles, ...(state.boards.length ? [summary(state.boards)] : []));
    mount(searchHolder, ...(state.boards.length > SEARCH_THRESHOLD ? [search] : []));
    mount(list, ...(shown.length ? shown.map((board) => boardCard(board, clock, actions)) : [empty]));
  }

  async function load() {
    try {
      const data = await client.get('/v1/teacher/boards');
      clock.update(data.serverTime);
      state.defaults = { fallback: data.defaultUnlockMinutes, max: data.maxUnlockMinutes };
      state.boards = data.boards;
      draw();
    } catch (error) {
      if (error.status === 401) return leave();
      showError(error);
    }
  }

  function leave() {
    clearInterval(timer);
    client.logout().then(onLogout);
  }

  const search = searchBox(T.searchBoards, (value) => {
    state.query = value;
    draw();
  });
  const name = client.session() && client.session().user ? client.session().user.fullName : '';
  const password = h('button', { class: 'nav-link', onClick: () => onPassword(timer) }, T.myPassword);
  const logout = h('button', { class: 'nav-link', onClick: leave }, T.logout);
  mount(root, h('main', { class: 'page' }, navBar(T.teacherTitle, T.hello(name), password, logout), tiles, searchHolder, list));
  load();
  timer = setInterval(load, REFRESH_MS);

  function onPassword(current) {
    clearInterval(current);
    const back = () => renderBoards(root, { client, onLogout });
    renderChangePassword(root, { client, onDone: back, onCancel: back });
  }
}
