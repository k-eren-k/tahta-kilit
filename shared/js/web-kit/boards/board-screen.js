import { createBoardCard } from './board-card.js';
import { createEmptyHost } from './board-empty.js';
import { chipOptions, commandProgress, countBoards, displayBoard, filterBoards, pendingOutcome, PENDING_MS, sortBoards } from './board-view.js';
import { filterChips } from '../components/choices.js';
import { h, vibrate } from '../dom.js';
import { searchInput } from '../components/forms.js';
import { createServerClock } from '../format.js';
import { createKeyedList } from '../components/list.js';
import { createConnectionNotice } from '../components/notices.js';
import { startPolling } from '../poller.js';
import { confirmSheet } from '../components/sheets.js';
import { readSet, writeJson } from '../storage.js';
import { showError, toast } from '../components/toast.js';
import { T } from '../i18n/tr.js';
import { skeletons } from '../components/widgets.js';
import { ClientError } from '../api/api.js';

const REFRESH_MS = 8000;

export function createBoardScreen(screen, options) {
  const { client, onSessionEnd, listPath, commandPath, preferenceKey, fetchData = () => client.get(listPath), peekData = () => client.peek(listPath) } = options;
  const { useFavorites = false, searchThreshold = 0, tool: customTool = null, onDraw = null, renderEmpty = null, top = [] } = options;
  const clock = createServerClock();
  const favoritesKey = `${preferenceKey}.favorites`;
  const state = { boards: null, pending: new Map(), favorites: useFavorites ? readSet(favoritesKey) : new Set(), query: '', filter: 'all' };
  let poller = null;
  let loadingShown = false;

  const notice = createConnectionNotice(() => poller && poller.now());
  const listNode = h('div', { class: 'board-list' });
  const empty = createEmptyHost({ renderEmpty, onRetry: () => poller.now() });
  const chips = filterChips((id) => {
    state.filter = id;
    draw();
  });
  chips.node.classList.add('board-filters');
  const search = searchInput({
    placeholder: T.searchBoards,
    onInput: (value) => {
      state.query = value;
      draw();
    },
  });
  const toolbar = h('div', { class: 'stack', hidden: true }, search.node, chips.node);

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
      const pending = state.pending.get(id);
      const result = await client.postCommand(commandPath(id, type), body);
      if (state.pending.get(id) === pending) pending.commandId = result.commandId;
      poller.nudge();
    } catch (error) {
      state.pending.delete(id);
      draw();
      if (error.status === 401) return onSessionEnd();
      showError(error);
    }
  }

  function unlock(view) {
    expect(view.id, { kind: 'unlock' });
    return send(view.id, 'unlock', {});
  }

  async function lock(view) {
    if (!(await confirmSheet({ title: view.className, message: T.confirmLock, confirmLabel: T.lock, danger: true }))) return;
    expect(view.id, { kind: 'lock' });
    await send(view.id, 'lock', {});
  }

  const cards = createKeyedList(listNode, {
    key: (view) => view.id,
    create: createBoardCard({
      clock,
      actions: { unlock, lock },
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

  async function settlePending() {
    await Promise.all([...state.pending].map(async ([id, pending]) => {
      try { await commandProgress(client, listPath, id, pending); } catch (error) {
        if (error.status === 401) throw error;
      }
    }));
    const now = clock.now();
    for (const [id, pending] of [...state.pending]) {
      const outcome = pendingOutcome(state.boards.find((board) => board.id === id), pending, now);
      if (outcome === 'waiting') continue;
      state.pending.delete(id);
      if (outcome === 'expired') toast(T.noResponse, 'error');
      if (outcome === 'rejected' || outcome === 'superseded') toast(T.commandRejected, 'error');
    }
  }

  function accept(data, fresh) {
    if (!Array.isArray(data.boards)) throw new ClientError('invalid_response', 200);
    if (fresh) clock.update(data.serverTime);
    state.boards = data.boards;
    draw();
  }

  function showFailure(error) {
    loadingShown = false;
    listNode.replaceChildren();
    empty.failure(error);
  }

  let consecutiveFailures = 0;

  async function load() {
    try {
      accept(await fetchData(), true);
      await settlePending();
      draw();
      consecutiveFailures = 0;
      notice.show(null);
    } catch (error) {
      if (error.status === 401) return onSessionEnd();
      consecutiveFailures += 1;
      if (state.boards === null) showFailure(error);
      else if (consecutiveFailures >= 2) notice.show(error);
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
    track(commands, kind) {
      for (const { boardId, commandId } of commands) state.pending.set(boardId, { kind, commandId, expiresAt: clock.now() + PENDING_MS });
      draw();
      poller.nudge();
    },
    views: () => (state.boards ? views() : []),
  };
}
