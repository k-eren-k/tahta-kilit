import { countBoards, displayBoard, pendingOutcome, PENDING_MS } from '@tahta/web-kit/board-view.js';
import { h } from '@tahta/web-kit/dom.js';
import { createServerClock } from '@tahta/web-kit/format.js';
import { icon } from '@tahta/web-kit/icons.js';
import { createConnectionNotice } from '@tahta/web-kit/notices.js';
import { startPolling } from '@tahta/web-kit/poller.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { confirmSheet } from '@tahta/web-kit/sheets.js';
import { toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { emptyState, failureState, notice, sectionLabel, skeletons, statTile } from '@tahta/web-kit/widgets.js';
import { logRow } from './activity.js';
import { createBoardActions } from './board-actions.js';
import { createOpenBoards } from './open-boards.js';
import { createLoader } from './requests.js';

const BOARDS_PATH = '/v1/admin/boards';
const OVERVIEW_PATH = '/v1/admin/overview';
const LOGS_PATH = '/v1/admin/logs?limit=6';
const REFRESH_MS = 6000;
const DETAIL_REFRESH_MS = 20_000;

export function renderOverview(screen, { client, context, onSessionEnd }) {
  const clock = createServerClock();
  const actions = createBoardActions({ client, onSessionEnd });
  const cachedBoards = client.peek(BOARDS_PATH);
  const cachedLogs = client.peek(LOGS_PATH);
  const state = { boards: cachedBoards ? cachedBoards.boards : null, overview: client.peek(OVERVIEW_PATH), logs: cachedLogs ? cachedLogs.logs : null, pending: new Map(), open: [], detailAt: 0 };
  let poller = null;
  let statusKey = '';
  let recentKey = '';

  const go = (id, params) => () => context.go(id, params);
  const connection = createConnectionNotice(() => poller && poller.now());
  const tiles = {
    unlocked: statTile({ label: T.countOpen, onClick: go('boards', { filter: 'unlocked' }) }),
    locked: statTile({ label: T.countLocked, onClick: go('boards', { filter: 'locked' }) }),
    offline: statTile({ label: T.countOffline, onClick: go('boards', { filter: 'offline' }) }),
    keys: statTile({ label: A.countKeys, tone: 'brand', onClick: go('people', { segment: 'keys' }) }),
  };
  const statusHost = h('div');
  const openList = createOpenBoards({ clock, onLock: lockOne });
  const lockAllButton = h('button', { type: 'button', class: 'btn btn-danger btn-small', onClick: lockAll }, icon('lock'), A.lockAll);
  const openEmpty = h('p', { class: 'muted' }, A.nothingOpen);
  const recentHost = h('div');
  const hoursHost = h('div');
  const seeAll = h('button', { type: 'button', class: 'btn btn-small', onClick: go('logs') }, A.tabLogs);
  const openLabel = sectionLabel(A.openNow, lockAllButton);
  const sections = h('div', { class: 'stack', hidden: true }, openLabel, openList.node, openEmpty, sectionLabel(A.recentActivity, seeAll), recentHost, hoursHost);

  function drawStatus(counts) {
    const key = counts.all === 0 ? 'none' : counts.offline > 0 ? `offline:${counts.offline}` : 'ok';
    if (key === statusKey) return;
    statusKey = key;
    if (key === 'none') return statusHost.replaceChildren(emptyState({ title: T.noBoards, text: A.noBoardsHelp, action: { label: A.addBoard, onClick: go('boards', { action: 'add' }) } }));
    if (key === 'ok') return statusHost.replaceChildren(notice('good', A.allGood));
    statusHost.replaceChildren(notice('warn', A.offlineWarning(counts.offline), h('button', { type: 'button', class: 'btn btn-small', onClick: go('boards', { filter: 'offline' }) }, A.showThem)));
  }

  function drawRecent() {
    if (!state.logs) return;
    const key = state.logs.map((entry) => entry.id).join('|');
    if (key === recentKey) return;
    recentKey = key;
    const nowMs = clock.now();
    recentHost.replaceChildren(state.logs.length ? listOf(state.logs.map((entry) => logRow(entry, { withDay: true, nowMs }))) : h('p', { class: 'muted' }, A.noLogs));
  }

  function drawDetail() {
    if (!state.overview) return;
    const { schoolHours, autoLockAt, activeKeys } = state.overview;
    tiles.keys.set(activeKeys);
    hoursHost.replaceChildren(listOf([row({ leading: iconBadge('clock'), title: `${A.schoolHoursTitle} ${schoolHours.start} - ${schoolHours.end}`, subtitle: `${A.autoLockTitle} ${autoLockAt}`, onClick: go('settings') })]));
    drawRecent();
  }

  function draw() {
    if (!state.boards) return;
    const now = clock.now();
    const views = state.boards.map((board) => displayBoard(board, state.pending.get(board.id), now));
    const counts = countBoards(views);
    tiles.unlocked.set(counts.unlocked);
    tiles.unlocked.tone(counts.unlocked > 0 ? 'good' : 'neutral');
    tiles.locked.set(counts.locked);
    tiles.offline.set(counts.offline);
    tiles.offline.tone(counts.offline > 0 ? 'warn' : 'neutral');
    drawStatus(counts);
    state.open = views.filter((view) => view.status === 'unlocked' || view.busy === 'closing');
    openList.set(state.open);
    lockAllButton.hidden = state.open.length === 0;
    openLabel.hidden = counts.all === 0;
    openEmpty.hidden = counts.all === 0 || state.open.length > 0;
    sections.hidden = false;
  }

  function settle() {
    const now = clock.now();
    for (const [id, pending] of [...state.pending]) {
      const outcome = pendingOutcome(state.boards.find((board) => board.id === id), pending, now);
      if (outcome === 'waiting') continue;
      state.pending.delete(id);
      if (outcome === 'expired') toast(T.noResponse, 'error');
    }
  }

  function expectLock(ids) {
    for (const id of ids) state.pending.set(id, { kind: 'lock', expiresAt: clock.now() + PENDING_MS });
    state.detailAt = 0;
    draw();
    poller.nudge();
  }

  async function lockOne(view) {
    if (!(await confirmSheet({ title: view.className, message: T.confirmLock, confirmLabel: T.lock, danger: true }))) return;
    expectLock([view.id]);
    if (await actions.lock(view.id)) return;
    state.pending.delete(view.id);
    draw();
  }

  async function lockAll() {
    const ids = state.open.map((view) => view.id);
    if (await actions.lockAll()) expectLock(ids);
  }

  async function fetchDetail() {
    const [overview, logs] = await Promise.all([client.get(OVERVIEW_PATH), client.get(LOGS_PATH)]);
    state.overview = overview;
    state.logs = logs.logs;
    state.detailAt = Date.now();
    drawDetail();
  }

  const load = createLoader({
    onSessionEnd,
    onSuccess: () => connection.show(null),
    onFailure: (error) => {
      if (state.boards) return connection.show(error);
      statusKey = 'failed';
      statusHost.replaceChildren(failureState(error, () => poller.now()));
    },
  });

  function refresh() {
    const stale = !state.overview || !state.logs || Date.now() - state.detailAt > DETAIL_REFRESH_MS;
    return load(async () => {
      const [data] = await Promise.all([client.get(BOARDS_PATH), stale ? fetchDetail() : null]);
      clock.update(data.serverTime);
      state.boards = data.boards;
      settle();
      draw();
    });
  }

  screen.append(connection.node, h('div', { class: 'tiles' }, ...Object.values(tiles).map((tile) => tile.node)), statusHost, sections);
  if (state.boards) {
    draw();
    drawDetail();
  } else {
    statusHost.replaceChildren(...skeletons(2));
  }
  poller = startPolling(refresh, REFRESH_MS);
  return () => {
    poller();
    openList.clear();
  };
}
