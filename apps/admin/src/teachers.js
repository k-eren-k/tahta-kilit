import { T } from '@tahta/web-kit/tr.js';
import { confirmDialog, dialog, field, h, mount, showError } from '@tahta/web-kit/dom.js';
import { matchesQuery } from '@tahta/web-kit/format.js';
import { emptyState, searchBox } from '@tahta/web-kit/widgets.js';
import { actionSheet, avatar, groupedList, row } from '@tahta/web-kit/rows.js';

function showSecret(message, secret) {
  const close = h('button', { class: 'button button-primary', onClick: () => node.close() }, T.ok);
  const node = dialog(message, h('div', { class: 'secret' }, secret), [close]);
}

function openCreateDialog(onSave) {
  const fullName = h('input', { type: 'text', maxlength: '100' });
  const username = h('input', { type: 'text', autocapitalize: 'none', maxlength: '40' });
  const cancel = h('button', { class: 'button', onClick: () => node.close() }, T.cancel);
  const save = h('button', {
    class: 'button button-primary action',
    onClick: async () => {
      if (await onSave(fullName.value.trim(), username.value.trim())) node.close();
    },
  }, T.save);
  const node = dialog(T.addTeacher, h('div', { class: 'stack' }, field(T.fullName, fullName), field(T.username, username)), [cancel, save]);
}

export function renderTeachers(root, { client }) {
  const list = h('div', { class: 'stack' });
  let teachers = [];
  let query = '';

  async function run(task) {
    try {
      const result = await task();
      await load();
      return result || true;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  async function reset(teacher) {
    const result = await run(() => client.post(`/v1/admin/teachers/${teacher.id}/reset-password`));
    if (result && result.temporaryPassword) showSecret(T.teacherCreated, result.temporaryPassword);
  }

  function openActions(teacher) {
    actionSheet(teacher.fullName, teacher.username, [
      { label: T.resetPassword, run: () => reset(teacher) },
      { label: teacher.disabled ? T.enable : T.disable, run: () => run(() => client.patch(`/v1/admin/teachers/${teacher.id}`, { disabled: !teacher.disabled })) },
      { label: T.delete, danger: true, run: async () => (await confirmDialog(T.confirmDeleteTeacher)) && run(() => client.remove(`/v1/admin/teachers/${teacher.id}`)) },
    ]);
  }

  function card(teacher) {
    const badges = h('span', { class: 'row-badges' },
      teacher.mustChangePassword ? h('span', { class: 'badge badge-offline' }, T.mustChangeBadge) : null,
      teacher.disabled ? h('span', { class: 'badge badge-revoked' }, T.disabled) : null);
    return row({ leading: avatar(teacher.fullName), title: teacher.fullName, subtitle: teacher.username, trailing: badges, onClick: () => openActions(teacher) });
  }

  function draw() {
    const shown = teachers.filter((teacher) => matchesQuery([teacher.fullName, teacher.username], query));
    const empty = teachers.length ? emptyState(T.noResults) : emptyState(T.noTeachers, T.teacherHint);
    mount(list, shown.length ? groupedList(shown.map(card)) : empty);
  }

  async function load() {
    try {
      ({ teachers } = await client.get('/v1/admin/teachers'));
      draw();
    } catch (error) {
      showError(error);
    }
  }

  async function create(fullName, username) {
    const result = await run(() => client.post('/v1/admin/teachers', { fullName, username }));
    if (result && result.temporaryPassword) showSecret(T.teacherCreated, result.temporaryPassword);
    return Boolean(result);
  }

  const add = h('button', { class: 'button button-primary action', onClick: () => openCreateDialog(create) }, T.addTeacher);
  const search = searchBox(T.searchTeachers, (value) => {
    query = value;
    draw();
  });
  mount(root, h('div', { class: 'row' }, add), search, list);
  load();
}
