import { filterChips } from '@tahta/web-kit/choices.js';
import { h } from '@tahta/web-kit/dom.js';
import { matchesQuery } from '@tahta/web-kit/format.js';
import { searchInput } from '@tahta/web-kit/forms.js';
import { createConnectionNotice } from '@tahta/web-kit/notices.js';
import { changedSince, startPolling } from '@tahta/web-kit/poller.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { emptyState, failureState, skeletons } from '@tahta/web-kit/widgets.js';
import { logDetail, logGroups, logName } from './activity.js';
import { createLoader } from './requests.js';

const PATH = '/v1/admin/logs?limit=300';
const REFRESH_MS = 20_000;
const FILTERS = [
  { id: 'all', label: A.logFilterAll, test: () => true },
  { id: 'login', label: A.logFilterLogin, test: (action) => action.startsWith('login') || action === 'password_changed' },
  { id: 'board', label: A.logFilterBoard, test: (action) => action.startsWith('board') || action.includes('lock') },
  { id: 'teacher', label: A.logFilterTeacher, test: (action) => action.startsWith('teacher') },
  { id: 'key', label: A.logFilterKey, test: (action) => action.startsWith('usb') },
  { id: 'settings', label: A.logFilterSettings, test: (action) => action === 'settings_updated' },
];

export function renderLogs(screen, { client, onSessionEnd }) {
  const cached = client.peek(PATH);
  const state = { logs: cached ? cached.logs : null, filter: 'all', query: '' };
  let poller = null;

  const connection = createConnectionNotice(() => poller && poller.now());
  const listHost = h('div', { class: 'stack' });
  const search = searchInput({
    placeholder: A.searchLogs,
    onInput: (value) => {
      state.query = value;
      draw();
    },
  });
  const chips = filterChips((id) => {
    state.filter = id;
    draw();
  });
  chips.update(FILTERS, state.filter);

  function draw() {
    if (!state.logs) return;
    const rule = FILTERS.find((entry) => entry.id === state.filter);
    const shown = state.logs.filter((entry) => rule.test(entry.action) && matchesQuery([logName(entry.action), entry.action, logDetail(entry)], state.query));
    listHost.replaceChildren(...(shown.length ? logGroups(shown) : [emptyState({ iconName: 'logs', title: A.noLogs })]));
  }

  const guard = createLoader({
    onSessionEnd,
    onSuccess: () => connection.show(null),
    onFailure: (error) => (state.logs ? connection.show(error) : listHost.replaceChildren(failureState(error, () => poller.now()))),
  });

  const refresh = () =>
    guard(async () => {
      const { logs } = await client.get(PATH);
      const first = logs[0];
      if (state.logs && !changedSince(state, `${logs.length}:${first ? first.id : ''}`)) return;
      state.logs = logs;
      draw();
    });

  screen.append(connection.node, search.node, chips.node, listHost);
  if (state.logs) draw();
  else listHost.replaceChildren(...skeletons(4, 'row'));
  poller = startPolling(refresh, REFRESH_MS);
  return () => poller();
}
