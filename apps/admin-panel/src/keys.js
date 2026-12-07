import { dateText } from '@tahta/web-kit/format.js';
import { h } from '@tahta/web-kit/dom.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { actionSheet, confirmSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { emptyState, failureState, skeletons } from '@tahta/web-kit/widgets.js';
import { getRememberedKey, openIssueSheet, openReadySheet } from './key-sheets.js';
import { createAttempt, createLoader } from './requests.js';

const PATH = '/v1/admin/usb-keys';
const ORDER = { active: 0, expired: 1, revoked: 2 };
const BADGES = { active: ['badge badge-good', A.keyActive], expired: ['badge', A.keyExpired], revoked: ['badge badge-bad', A.keyRevoked] };

function keyRow(key, onOpen) {
  const [className, text] = BADGES[key.status];
  return row({
    leading: iconBadge('key', key.status === 'active' ? 'good' : ''),
    title: key.teacherName,
    subtitle: `${A.until} ${dateText(key.validUntil, { short: true })}`,
    trailing: h('span', { class: className }, text),
    onClick: key.status === 'active' ? () => onOpen(key) : null,
  });
}

export function renderKeys(screen, { client, context, onSessionEnd }) {
  const host = h('div', { class: 'stack' });
  screen.append(host);
  const attempt = createAttempt(onSessionEnd);
  const cached = client.peek(PATH);
  const state = { keys: cached ? cached.keys : null };
  const listHost = h('div', { class: 'stack' });
  const summary = h('div', { class: 'people-summary' });
  const note = h('p', { class: 'people-note', hidden: true }, A.keysInfo);
  let opening = false;

  const guard = createLoader({ onSessionEnd, onFailure: (error) => (state.keys ? showError(error) : listHost.replaceChildren(failureState(error, refresh))) });
  const refresh = () =>
    guard(async () => {
      state.keys = (await client.get(PATH)).keys;
      draw();
    });

  function draw() {
    note.hidden = state.keys.length === 0;
    if (state.keys.length === 0) return listHost.replaceChildren(emptyState({ iconName: 'keys', title: A.noKeys, text: A.keysInfo }));
    const countStatus = (status) => state.keys.filter((key) => key.status === status).length;
    summary.replaceChildren(
      h('div', { class: 'people-metric' }, h('span', { class: 'people-metric-value' }, String(state.keys.length)), h('span', { class: 'people-metric-label' }, A.keyCount)),
      h('div', { class: 'people-metric people-metric-good' }, h('span', { class: 'people-metric-value' }, String(countStatus('active'))), h('span', { class: 'people-metric-label' }, A.keyActive)),
      h('div', { class: 'people-metric people-metric-muted' }, h('span', { class: 'people-metric-value' }, String(countStatus('expired') + countStatus('revoked'))), h('span', { class: 'people-metric-label' }, A.keyInactive)),
    );
    const sorted = [...state.keys].sort((left, right) => ORDER[left.status] - ORDER[right.status] || right.validFrom - left.validFrom);
    const list = listOf(sorted.map((key) => keyRow(key, openActions)));
    list.classList.add('people-list');
    listHost.replaceChildren(list);
  }

  async function revoke(key) {
    if (!(await confirmSheet({ title: A.revoke, message: A.revokeAsk(key.teacherName), confirmLabel: A.revoke, danger: true }))) return;
    if (await attempt(() => client.post(`${PATH}/${key.jti}/revoke`, {}))) {
      toast(A.keyRevokedDone);
      refresh();
    }
  }

  function openActions(key) {
    const remembered = getRememberedKey(key.jti);
    const actions = [];
    if (remembered) {
      actions.push({ label: A.download, icon: 'download', run: () => openReadySheet(remembered, key.teacherName) });
    }
    actions.push({ label: A.revoke, icon: 'close', danger: true, run: () => revoke(key) });
    actionSheet({ title: key.teacherName, subtitle: `${A.validUntil}: ${dateText(key.validUntil)}`, actions });
  }

  async function openIssue() {
    if (opening) return;
    opening = true;
    const loaded = await attempt(async () => {
      const { teachers } = await client.get('/v1/admin/teachers');
      return { teachers: teachers.filter((teacher) => !teacher.disabled) };
    });
    opening = false;
    if (!loaded) return;
    if (loaded.teachers.length === 0) return toast(A.noActiveTeachers, 'error');
    openIssueSheet({
      ...loaded,
      onSessionEnd,
      onIssue: async (body) => {
        const issued = await client.post(`${PATH}/issue`, body);
        refresh();
        return issued;
      },
    });
  }

  host.append(summary, note, listHost);
  context.fab({ icon: 'key', label: A.newKey, onClick: openIssue });
  if (state.keys) draw();
  else listHost.replaceChildren(...skeletons(3, 'row'));
  refresh();
  return null;
}
