import { dateText } from '@tahta/web-kit/format.js';
import { h } from '@tahta/web-kit/dom.js';
import { avatar, listOf, row } from '@tahta/web-kit/rows.js';
import { actionSheet, confirmSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { emptyState, failureState, skeletons } from '@tahta/web-kit/widgets.js';
import { openIssueSheet } from './key-sheets.js';
import { createAttempt, createLoader } from './requests.js';

const PATH = '/v1/admin/usb-keys';
const ORDER = { active: 0, expired: 1, revoked: 2 };
const BADGES = { active: ['badge badge-good', A.keyActive], expired: ['badge', A.keyExpired], revoked: ['badge badge-bad', A.keyRevoked] };

function keyRow(key, onOpen) {
  const [className, text] = BADGES[key.status];
  return row({
    leading: avatar(key.teacherName),
    title: key.teacherName,
    subtitle: `${A.until} ${dateText(key.validUntil, { short: true })}`,
    trailing: h('span', { class: className }, text),
    onClick: key.status === 'active' ? () => onOpen(key) : null,
  });
}

export function renderKeys(host, { client, context, onSessionEnd }) {
  const attempt = createAttempt(onSessionEnd);
  const cached = client.peek(PATH);
  const state = { keys: cached ? cached.keys : null };
  const listHost = h('div', { class: 'stack' });
  const note = h('p', { class: 'muted', hidden: true }, A.keysInfo);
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
    const sorted = [...state.keys].sort((left, right) => ORDER[left.status] - ORDER[right.status] || right.validFrom - left.validFrom);
    listHost.replaceChildren(listOf(sorted.map((key) => keyRow(key, openActions))));
  }

  async function revoke(key) {
    if (!(await confirmSheet({ title: A.revoke, message: A.revokeAsk(key.teacherName), confirmLabel: A.revoke, danger: true }))) return;
    if (await attempt(() => client.post(`${PATH}/${key.jti}/revoke`, {}))) {
      toast(A.keyRevokedDone);
      refresh();
    }
  }

  function openActions(key) {
    actionSheet({ title: key.teacherName, subtitle: `${A.validUntil}: ${dateText(key.validUntil)}`, actions: [{ label: A.revoke, icon: 'close', danger: true, run: () => revoke(key) }] });
  }

  async function openIssue() {
    if (opening) return;
    opening = true;
    const loaded = await attempt(async () => {
      const [{ teachers }, { settings }] = await Promise.all([client.get('/v1/admin/teachers'), client.get('/v1/admin/settings')]);
      return { teachers: teachers.filter((teacher) => !teacher.disabled), settings };
    });
    if (!loaded) {
      opening = false;
      return;
    }
    if (loaded.teachers.length === 0) {
      opening = false;
      return toast(A.noActiveTeachers, 'error');
    }
    try {
      await openIssueSheet({
        ...loaded,
        onSessionEnd,
        onIssue: async (body) => {
          const issued = await client.post(`${PATH}/issue`, body);
          refresh();
          return issued;
        },
      });
    } finally {
      opening = false;
    }
  }

  host.append(note, listHost);
  context.fab({ icon: 'key', label: A.newKey, onClick: openIssue });
  if (state.keys) draw();
  else listHost.replaceChildren(...skeletons(3, 'row'));
  refresh();
  return null;
}
