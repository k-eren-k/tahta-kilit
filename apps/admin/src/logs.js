import { T, actionNames } from '@tahta/web-kit/tr.js';
import { h, mount, showError } from '@tahta/web-kit/dom.js';
import { clockTime, createServerClock, dayLabel, matchesQuery } from '@tahta/web-kit/format.js';
import { chipRow, emptyState, searchBox } from '@tahta/web-kit/widgets.js';

const FILTERS = [
  { id: 'all', label: T.logFilterAll, test: () => true },
  { id: 'login', label: T.logFilterLogin, test: (action) => action.startsWith('login') || action === 'password_changed' },
  { id: 'board', label: T.logFilterBoard, test: (action) => action.startsWith('board') || action.includes('lock') },
  { id: 'teacher', label: T.logFilterTeacher, test: (action) => action.startsWith('teacher') },
  { id: 'key', label: T.logFilterKey, test: (action) => action.startsWith('usb') },
  { id: 'settings', label: T.logFilterSettings, test: (action) => action === 'settings_updated' },
];

function line(entry) {
  const name = actionNames[entry.action] || entry.action;
  const place = entry.className ? ` · ${entry.className}` : '';
  return h('div', { class: 'log-line' }, h('div', {}, `${name}${place}`), h('div', { class: 'muted' }, clockTime(entry.at)));
}

function grouped(entries, nowMs) {
  const nodes = [];
  let current = '';
  for (const entry of entries) {
    const label = dayLabel(entry.at, nowMs);
    if (label !== current) {
      current = label;
      nodes.push(h('h3', { class: 'day-heading' }, label));
    }
    nodes.push(line(entry));
  }
  return nodes;
}

export function renderLogs(root, { client }) {
  const clock = createServerClock();
  const state = { logs: [], filter: 'all', query: '' };
  const list = h('div', { class: 'card' }, h('p', { class: 'muted' }, T.loading));
  const filters = h('div');

  function draw() {
    const rule = FILTERS.find((entry) => entry.id === state.filter);
    const shown = state.logs.filter((entry) => rule.test(entry.action) && matchesQuery([actionNames[entry.action], entry.action, entry.className], state.query));
    mount(list, ...(shown.length ? grouped(shown, clock.now()) : [emptyState(T.noLogs)]));
  }

  function drawFilters() {
    mount(filters, chipRow(FILTERS, state.filter, (id) => {
      state.filter = id;
      drawFilters();
      draw();
    }));
  }

  const search = searchBox(T.searchLogs, (value) => {
    state.query = value;
    draw();
  });
  mount(root, search, filters, list);
  drawFilters();
  Promise.all([client.get('/v1/admin/logs?limit=300'), client.get('/v1/admin/overview')])
    .then(([{ logs }, overview]) => {
      clock.update(overview.serverTime);
      state.logs = logs;
      draw();
    })
    .catch(showError);
}
