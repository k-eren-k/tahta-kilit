import { T, actionNames } from '@tahta/web-kit/tr.js';
import { confirmDialog, h, mount, showError, toast } from '@tahta/web-kit/dom.js';
import { clockTime, createServerClock, dayLabel } from '@tahta/web-kit/format.js';
import { emptyState, statTile } from '@tahta/web-kit/widgets.js';

const REFRESH_MS = 10_000;
const RECENT_COUNT = 6;

function statusCard(boards) {
  if (boards.total === 0) return emptyState(T.noBoards, T.noBoardsHelp);
  if (boards.offline > 0) return h('div', { class: 'card notice-card' }, T.offlineWarning(boards.offline));
  return h('div', { class: 'card ok-card' }, T.allGood);
}

function recentLine(entry, clock) {
  const name = actionNames[entry.action] || entry.action;
  const place = entry.className ? ` · ${entry.className}` : '';
  const when = `${dayLabel(entry.at, clock.now())} ${clockTime(entry.at)}`;
  return h('div', { class: 'log-line' }, h('div', {}, `${name}${place}`), h('div', { class: 'muted' }, when));
}

export function renderOverview(root, { client, go }) {
  const clock = createServerClock();
  const body = h('div', { class: 'stack' });
  mount(root, body);

  async function lockAll() {
    if (!(await confirmDialog(T.lockAll + '?'))) return;
    try {
      await client.post('/v1/admin/boards/lock-all');
      toast(T.lockAllDone);
    } catch (error) {
      showError(error);
    }
  }

  function draw(overview, logs) {
    const { boards } = overview;
    const hours = overview.schoolHours;
    const tiles = h('div', { class: 'tiles' },
      statTile(T.countOpen, boards.unlocked, 'success'),
      statTile(T.countLocked, boards.locked, 'neutral'),
      statTile(T.countOffline, boards.offline, boards.offline ? 'warning' : 'neutral'),
      statTile(T.countKeys, overview.activeKeys, 'primary'));
    const actions = h('div', { class: 'card stack' },
      h('h2', {}, T.quickActions),
      h('div', { class: 'row' },
        h('button', { class: 'button action', onClick: lockAll }, T.lockAll),
        h('button', { class: 'button action', onClick: () => go('boards') }, T.addBoard),
        h('button', { class: 'button action', onClick: () => go('keys') }, T.newKey)),
      h('p', { class: 'muted' }, T.schoolHoursInfo(hours.start, hours.end, overview.autoLockAt)));
    const recent = h('div', { class: 'card' }, h('h2', {}, T.recentActivity), ...(logs.length ? logs.map((entry) => recentLine(entry, clock)) : [h('p', { class: 'muted' }, T.noLogs)]));
    mount(body, tiles, statusCard(boards), actions, recent);
  }

  async function load() {
    try {
      const [overview, { logs }] = await Promise.all([client.get('/v1/admin/overview'), client.get(`/v1/admin/logs?limit=${RECENT_COUNT}`)]);
      clock.update(overview.serverTime);
      draw(overview, logs);
    } catch (error) {
      showError(error);
    }
  }

  load();
  const timer = setInterval(load, REFRESH_MS);
  return () => clearInterval(timer);
}
