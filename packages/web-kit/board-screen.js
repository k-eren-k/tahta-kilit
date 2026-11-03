import { createBoardCard } from './board-card.js';
import { createEmptyHost } from './board-empty.js';
import { chipOptions, clampMinutes, countBoards, displayBoard, extendMinutes, filterBoards, pendingOutcome, PENDING_MS, sortBoards } from './board-view.js';
import { filterChips } from './choices.js';
import { h, vibrate } from './dom.js';
import { openDurationSheet } from './duration-sheet.js';
import { searchInput } from './forms.js';
import { createServerClock } from './format.js';
import { createKeyedList } from './list.js';
import { createConnectionNotice } from './notices.js';
import { startPolling } from './poller.js';
import { confirmSheet } from './sheets.js';
import { readJson, readSet, writeJson } from './storage.js';
import { showError, toast } from './toast.js';
import { T } from './tr.js';
import { skeletons } from './widgets.js';

const REFRESH_MS = 2000;
const MINUTE_MS = 60_000;

export function createBoardScreen(screen, options) {
  const { client, onSessionEnd, listPath, commandPath, preferenceKey, fetchData = () => client.get(listPath), peekData = () => client.peek(listPath) } = options;
  const { useFavorites = false, searchThreshold = 0, tool: customTool = null, onDraw = null, renderEmpty = null, top = [] } = options;
  const clock = createServerClock();
  const favoritesKey = `${preferenceKey}.favorites`;
  const minutesKey = `${preferenceKey}.minutes`;
  const state = { boards: null, pending: new Map(), favorites: useFavorites ? readSet(favoritesKey) : new Set(), query: '', filter: 'all', defaults: { fallback: 40, max: 120 }, minutes: readJson(minutesKey, null) };
  let poller = null;
  let loadingShown = false;

  const notice = createConnectionNotice(() => poller && poller.now());
  const listNode = h('div', { class: 'board-list' });
  const empty = createEmptyHost({ renderEmpty, onRetry: () => poller.now() });
  const chips = filterChips((id) => {
    state.filter = id;
    draw();
  });
  const search = searchInput({
    placeholder: T.searchBoards,
    onInput: (value) => {
      state.query = value;
      draw();
    },
  });
  const toolbar = h('div', { class: 'stack', hidden: true }, search.node, chips.node);

  const getMinutes = () => clampMinutes(state.minutes, state.defaults.max, state.defaults.fallback);

  function toggleFavorite(view) {
    if (state.favorites.has(view.id)) state.favorites.delete(view.id);
    else state.favorites.add(view.id);
    writeJson(favoritesKey, [...state.favorites]);
    vibrate(8);
    draw();
  }

  const favoriteTool = {
    describe: (view) => ({ icon: view.favorite ? 'starFill' : 'star', label: view.favorite ? T.removeFavorite : T.addFavorite, pressed: Boolean(view.favorite) }),
    run: toggleFavorite,
  };

  function expect(id, pending) {
    state.pending.set(id, { ...pending, expiresAt: clock.now() + PENDING_MS });
    vibrate();
    draw();
    poller.nudge();
  }

  async function send(id, type, body) {
    try {
      await client.post(commandPath(id, type), body);
      poller.nudge();
    } catch (error) {
      state.pending.delete(id);
      draw();
      if (error.status === 401) return onSessionEnd();
      showError(error);
    }
  }

  function unlock(view, minutes) {
    state.minutes = minutes;
    writeJson(minutesKey, minutes);
    expect(view.id, { kind: 'unlock', until: clock.now() + minutes * MINUTE_MS });
    return send(view.id, 'unlock', { minutes });
  }

  function extend(view) {
    const minutes = extendMinutes(view.until, clock.now(), state.defaults.max);
    expect(view.id, { kind: 'unlock', until: clock.now() + minutes * MINUTE_MS });
    return send(view.id, 'unlock', { minutes });
  }

  async function lock(view) {
    if (!(await confirmSheet({ title: view.className, message: T.confirmLock, confirmLabel: T.lock, danger: true }))) return;
    expect(view.id, { kind: 'lock' });
    await send(view.id, 'lock', {});
  }

  const pick = (view) => openDurationSheet({ title: view.className, maximum: state.defaults.max, selected: getMinutes(), onPick: (minutes) => unlock(view, minutes) });

  const cards = createKeyedList(listNode, {
    key: (view) => view.id,
    create: createBoardCard({
      clock,
      getMinutes,
      getMaximum: () => state.defaults.max,
      actions: { unlock, pick, extend, lock, expired: () => draw() },
      tool: customTool || (useFavorites ? favoriteTool : null),
    }),
  });

  function views() {
    const now = clock.now();
    return sortBoards(state.boards.map((board) => ({ ...displayBoard(board, state.pending.get(board.id), now), favorite: state.favorites.has(board.id) })));
  }

  function draw() {
    if (state.boards === null) return;
    if (loadingShown) {
      listNode.replaceChildren();
      loadingShown = false;
    }
    const all = views();
    const counts = countBoards(all);
    if (state.filter === 'favorites' && counts.favorites === 0) state.filter = 'all';
    const shown = filterBoards(all, state);
    toolbar.hidden = all.length <= searchThreshold;
    chips.update(chipOptions(counts, state.filter, useFavorites), state.filter);
    cards.set(shown);
    empty.update(all.length, shown.length);
    if (onDraw) onDraw(all, counts);
  }

  function settlePending() {
    const now = clock.now();
    for (const [id, pending] of [...state.pending]) {
      const outcome = pendingOutcome(state.boards.find((board) => board.id === id), pending, now);
      if (outcome === 'waiting') continue;
      state.pending.delete(id);
      if (outcome === 'expired') toast(T.noResponse, 'error');
    }
  }

  function accept(data, fresh) {
    if (fresh) clock.update(data.serverTime);
    state.defaults = { fallback: data.defaultUnlockMinutes || 40, max: data.maxUnlockMinutes || 120 };
    state.boards = Array.isArray(data.boards) ? data.boards : [];
    if (fresh) settlePending();
    draw();
  }

  function showFailure(error) {
    loadingShown = false;
    listNode.replaceChildren();
    empty.failure(error);
  }

  async function load() {
    try {
      accept(await fetchData(), true);
      notice.show(null);
    } catch (error) {
      if (error.status === 401) return onSessionEnd();
      if (state.boards === null) showFailure(error);
      else notice.show(error);
    }
  }

  screen.replaceChildren(notice.node, ...top, toolbar, listNode, empty.node);
  const cached = peekData();
  if (cached && Array.isArray(cached.boards)) accept(cached, false);
  else {
    loadingShown = true;
    listNode.append(...skeletons(2));
  }
  poller = startPolling(load, REFRESH_MS);

  return {
    stop() {
      poller();
      cards.clear();
    },
    refresh: () => poller.now(),
    setFilter(id) {
      state.filter = id;
      draw();
    },
    markLocking(ids) {
      for (const id of ids) state.pending.set(id, { kind: 'lock', expiresAt: clock.now() + PENDING_MS });
      draw();
      poller.nudge();
    },
    views: () => (state.boards ? views() : []),
    settings: () => ({ ...state.defaults, minutes: getMinutes() }),
  };
}
