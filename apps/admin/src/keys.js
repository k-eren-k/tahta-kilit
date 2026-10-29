import { T } from '@tahta/web-kit/tr.js';
import { confirmDialog, dialog, field, formatTime, h, mount, showError } from '@tahta/web-kit/dom.js';
import { emptyState } from '@tahta/web-kit/widgets.js';
import { actionSheet, avatar, groupedList, row } from '@tahta/web-kit/rows.js';

const STATUS_TEXT = { active: T.keyActive, revoked: T.keyRevoked, expired: T.keyExpired };
const STATUS_CLASS = { active: 'unlocked', revoked: 'revoked', expired: 'locked' };
const STATUS_ORDER = { active: 0, expired: 1, revoked: 2 };

function downloadKey(token, fileName) {
  const url = URL.createObjectURL(new Blob([token], { type: 'application/octet-stream' }));
  const link = h('a', { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showReady(issued) {
  const again = h('button', { class: 'button action', onClick: () => downloadKey(issued.token, issued.fileName) }, T.download);
  const done = h('button', { class: 'button button-primary', onClick: () => node.close() }, T.ok);
  const steps = h('ol', { class: 'steps' }, ...T.keySteps.map((step) => h('li', {}, step)));
  const node = dialog(T.keyReady, h('div', { class: 'stack' }, h('p', {}, T.keyDownloaded), steps, h('p', { class: 'muted' }, T.keyForOne)), [again, done]);
}

function openIssueDialog(teachers, settings, onIssue) {
  const teacher = h('select', { 'aria-label': T.teacher }, ...teachers.map((entry) => h('option', { value: entry.id }, entry.fullName)));
  const serial = h('input', { type: 'text', autocapitalize: 'characters', autocomplete: 'off', maxlength: '100' });
  const days = h('input', { type: 'number', min: '1', max: '365', value: '30', inputmode: 'numeric' });
  const minutes = h('input', { type: 'number', min: '1', max: String(settings.maxUnlockMinutes * 6), value: '480', inputmode: 'numeric' });
  const cancel = h('button', { class: 'button', onClick: () => node.close() }, T.cancel);
  const create = h('button', {
    class: 'button button-primary action',
    onClick: async () => {
      const body = { teacherId: teacher.value, serialNumber: serial.value.trim(), validDays: Number(days.value), durationMinutes: Number(minutes.value) };
      if (await onIssue(body)) node.close();
    },
  }, T.createKey);
  const form = h('div', { class: 'stack' }, field(T.teacher, teacher), field(T.serialNumber, serial), h('p', { class: 'muted' }, T.serialHelp), field(T.validDays, days), field(T.keyMinutes, minutes));
  const node = dialog(T.newKey, form, [cancel, create]);
}

export function renderKeys(root, { client }) {
  const list = h('div', { class: 'stack' });

  async function revoke(key) {
    if (!(await confirmDialog(`${T.revoke}: ${key.teacherName}?`))) return;
    try {
      await client.post(`/v1/admin/usb-keys/${key.jti}/revoke`);
      await load();
    } catch (error) {
      showError(error);
    }
  }

  function card(key) {
    const badge = h('span', { class: `badge badge-${STATUS_CLASS[key.status]}` }, STATUS_TEXT[key.status]);
    const subtitle = `${T.validUntil}: ${formatTime(key.validUntil)}`;
    const open = key.status === 'active' ? () => actionSheet(key.teacherName, subtitle, [{ label: T.revoke, danger: true, run: () => revoke(key) }]) : null;
    return row({ leading: avatar(key.teacherName), title: key.teacherName, subtitle, trailing: badge, onClick: open });
  }

  async function load() {
    try {
      const { keys } = await client.get('/v1/admin/usb-keys');
      const sorted = [...keys].sort((left, right) => STATUS_ORDER[left.status] - STATUS_ORDER[right.status] || right.validFrom - left.validFrom);
      mount(list, sorted.length ? groupedList(sorted.map(card)) : emptyState(T.noKeys, T.keysInfo));
    } catch (error) {
      showError(error);
    }
  }

  async function issue(body) {
    try {
      const issued = await client.post('/v1/admin/usb-keys/issue', body);
      downloadKey(issued.token, issued.fileName);
      showReady(issued);
      await load();
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  async function openIssue() {
    try {
      const [{ teachers }, { settings }] = await Promise.all([client.get('/v1/admin/teachers'), client.get('/v1/admin/settings')]);
      const active = teachers.filter((teacher) => !teacher.disabled);
      if (active.length === 0) return showError({ message: T.noActiveTeachers });
      openIssueDialog(active, settings, issue);
    } catch (error) {
      showError(error);
    }
  }

  const add = h('button', { class: 'button button-primary action', onClick: openIssue }, T.newKey);
  mount(root, h('div', { class: 'row' }, add), h('p', { class: 'muted' }, T.keysInfo), list);
  load();
}
