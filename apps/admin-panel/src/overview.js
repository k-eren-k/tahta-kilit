import { commandProgress, countBoards, displayBoard, pendingOutcome, PENDING_MS } from '@tahta/web-kit/board-view.js';
import { h } from '@tahta/web-kit/dom.js';
import { createServerClock } from '@tahta/web-kit/format.js';
import { icon } from '@tahta/web-kit/icons.js';
import { createConnectionNotice } from '@tahta/web-kit/notices.js';
import { startPolling } from '@tahta/web-kit/poller.js';
import { confirmSheet } from '@tahta/web-kit/sheets.js';
import { toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { emptyState, failureState, notice, sectionLabel, skeletons, statTile } from '@tahta/web-kit/widgets.js';
import { createBoardActions } from './board-actions.js';
import { createOpenBoards } from './open-boards.js';
import { createLoader } from './requests.js';

const BOARDS_PATH = '/v1/admin/boards';
const OVERVIEW_PATH = '/v1/admin/overview';
const REFRESH_MS = 10_000;
const DETAIL_REFRESH_MS = 30_000;

export function renderOverview(screen, { client, context, onSessionEnd }) {
  const clock = createServerClock();
  const actions = createBoardActions({ client, onSessionEnd });
  const cachedBoards = client.peek(BOARDS_PATH);
  const state = { boards: cachedBoards ? cachedBoards.boards : null, overview: client.peek(OVERVIEW_PATH), pending: new Map(), open: [], detailAt: 0 };
  let poller = null;
  let statusKey = '';

  const go = (id, params) => () => context.go(id, params);
  const connection = createConnectionNotice(() => poller && poller.now());
  const tiles = {
    unlocked: statTile({ label: T.countOpen, onClick: go('boards', { filter: 'unlocked' }) }),
    locked: statTile({ label: T.countLocked, onClick: go('boards', { filter: 'locked' }) }),
    offline: statTile({ label: T.countOffline, onClick: go('boards', { filter: 'offline' }) }),
    keys: statTile({ label: A.countKeys, tone: 'brand', onClick: go('people', { segment: 'keys' }) }),
  };
  const statusHost = h('div');
  const openList = createOpenBoards({ onLock: lockOne });
  const lockAllButton = h('button', { type: 'button', class: 'btn btn-danger btn-small', onClick: lockAll }, icon('lock'), A.lockAll);
  const openEmpty = h('p', { class: 'muted' }, A.nothingOpen);
  const openLabel = sectionLabel(A.openNow, lockAllButton);
  const sections = h('div', { class: 'stack', hidden: true }, openLabel, openList.node, openEmpty);
  const diagnosticsBody = h('div', { class: 'stack', 'aria-live': 'polite' });
  const diagnostics = h('details', { class: 'stack' }, h('summary', {}, 'Bağlantı ve sürüm teşhisi'), diagnosticsBody);
  diagnostics.addEventListener('toggle', () => { if (diagnostics.open) loadDiagnostics(); });

  async function loadDiagnostics() {
    try {
      const data = await client.getFresh('/v1/admin/diagnostics');
      const items = (data.devices || []).map((device) => {
        const seen = device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : 'henüz bağlanmadı';
        const screen = !device.screen ? 'ekran onayı yok' : device.screen.applied ? `ekran ${device.screen.screen}` : 'ekran uygulama hatası';
        const version = device.version || 'sürüm bilinmiyor';
        return h('li', {}, [device.className, device.build ? `${version} (${device.build.slice(0, 7)})` : version,
          device.updateStage, screen, seen].filter(Boolean).join(' · '));
      });
      diagnosticsBody.replaceChildren(h('p', {}, `API ${data.version} · ${data.storage} · DB ${data.dbLatencyMs} ms`), h('ul', {}, ...items));
    } catch (error) {
      diagnosticsBody.replaceChildren(h('p', {}, `Teşhis verisi alınamadı (${error.code || 'server_error'}).${error.requestId ? ` İstek ${error.requestId}` : ''}`));
    }
  }

  function drawStatus(counts) {
    const key = counts.all === 0 ? 'none' : counts.offline > 0 ? `offline:${counts.offline}` : 'ok';
    if (key === statusKey) return;
    statusKey = key;
    if (key === 'none') return statusHost.replaceChildren(emptyState({ title: T.noBoards, text: A.noBoardsHelp, action: { label: A.addBoard, onClick: go('boards', { action: 'add' }) } }));
    if (key === 'ok') return statusHost.replaceChildren(notice('good', A.allGood));
    statusHost.replaceChildren(notice('warn', A.offlineWarning(counts.offline), h('button', { type: 'button', class: 'btn btn-small', onClick: go('boards', { filter: 'offline' }) }, A.showThem)));
  }

  function drawDetail() {
    if (state.overview) tiles.keys.set(state.overview.activeKeys);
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

  async function settle() {
    await Promise.all([...state.pending].map(async ([id, pending]) => {
      try { await commandProgress(client, BOARDS_PATH, id, pending); } catch (error) {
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

  function expectLock(commands) {
    for (const { boardId, commandId } of commands) state.pending.set(boardId, { kind: 'lock', commandId, expiresAt: clock.now() + PENDING_MS });
    state.detailAt = 0;
    draw();
    poller.nudge();
  }

  async function lockOne(view) {
    if (!(await confirmSheet({ title: view.className, message: T.confirmLock, confirmLabel: T.lock, danger: true }))) return;
    const result = await actions.lock(view.id);
    if (result) expectLock([{ boardId: view.id, commandId: result.commandId }]);
  }

  async function lockAll() {
    const result = await actions.lockAll();
    if (result) expectLock(result.commands || []);
  }

  async function fetchDetail() {
    state.overview = await client.get(OVERVIEW_PATH);
    state.detailAt = Date.now();
    drawDetail();
  }

  let consecutiveFailures = 0;
  const load = createLoader({
    onSessionEnd,
    onSuccess: () => {
      consecutiveFailures = 0;
      connection.show(null);
    },
    onFailure: (error) => {
      consecutiveFailures += 1;
      if (state.boards) {
        if (consecutiveFailures >= 2) connection.show(error);
        return;
      }
      statusKey = 'failed';
      statusHost.replaceChildren(failureState(error, () => poller.now()));
    },
  });

  function refresh() {
    const stale = !state.overview || Date.now() - state.detailAt > DETAIL_REFRESH_MS;
    return load(async () => {
      const [data] = await Promise.all([client.get(BOARDS_PATH), stale ? fetchDetail() : null]);
      clock.update(data.serverTime);
      state.boards = data.boards;
      await settle();
      draw();
    });
  }

  screen.append(connection.node, h('div', { class: 'tiles' }, ...Object.values(tiles).map((tile) => tile.node)), statusHost, sections, diagnostics);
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
