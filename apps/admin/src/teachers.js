import { matchesQuery } from '@tahta/web-kit/format.js';
import { h } from '@tahta/web-kit/dom.js';
import { searchInput } from '@tahta/web-kit/forms.js';
import { avatar, listOf, row } from '@tahta/web-kit/rows.js';
import { actionSheet, confirmSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { emptyState, failureState, skeletons } from '@tahta/web-kit/widgets.js';
import { createAttempt, createLoader } from './requests.js';
import { openCreateTeacherSheet, showTemporaryPassword } from './teacher-sheets.js';

const PATH = '/v1/admin/teachers';
const SEARCH_THRESHOLD = 6;

function teacherRow(teacher, onOpen) {
  const badges = [];
  if (teacher.mustChangePassword) badges.push(h('span', { class: 'badge badge-warn' }, A.mustChange));
  if (teacher.disabled) badges.push(h('span', { class: 'badge badge-bad' }, A.disabled));
  return row({ leading: avatar(teacher.fullName), title: teacher.fullName, subtitle: teacher.username, trailing: badges, onClick: () => onOpen(teacher) });
}

export function renderTeachers(host, { client, context, onSessionEnd }) {
  const attempt = createAttempt(onSessionEnd);
  const cached = client.peek(PATH);
  const state = { teachers: cached ? cached.teachers : null, query: '' };
  const listHost = h('div', { class: 'stack' });
  const search = searchInput({
    placeholder: A.searchTeachers,
    onInput: (value) => {
      state.query = value;
      draw();
    },
  });
  const searchBox = h('div', { hidden: true }, search.node);

  const guard = createLoader({ onSessionEnd, onFailure: (error) => (state.teachers ? showError(error) : listHost.replaceChildren(failureState(error, refresh))) });
  const refresh = () =>
    guard(async () => {
      state.teachers = (await client.get(PATH)).teachers;
      draw();
    });

  function draw() {
    const all = state.teachers;
    searchBox.hidden = all.length <= SEARCH_THRESHOLD;
    if (all.length === 0) return listHost.replaceChildren(emptyState({ iconName: 'teachers', title: A.noTeachers, text: A.teacherHint }));
    const shown = all.filter((teacher) => matchesQuery([teacher.fullName, teacher.username], state.query));
    if (shown.length === 0) return listHost.replaceChildren(emptyState({ iconName: 'search', title: T.noResults }));
    listHost.replaceChildren(listOf(shown.map((teacher) => teacherRow(teacher, openActions))));
  }

  async function reset(teacher) {
    if (!(await confirmSheet({ title: A.resetPassword, message: A.resetPasswordAsk(teacher.fullName), confirmLabel: A.resetPassword }))) return;
    const result = await attempt(() => client.post(`${PATH}/${teacher.id}/reset-password`, {}));
    if (result) showTemporaryPassword({ name: teacher.fullName, password: result.temporaryPassword });
  }

  async function toggle(teacher) {
    if (await attempt(() => client.patch(`${PATH}/${teacher.id}`, { disabled: !teacher.disabled }))) {
      toast(A.teacherSaved);
      refresh();
    }
  }

  async function remove(teacher) {
    if (!(await confirmSheet({ title: A.deleteTeacherTitle, message: `${teacher.fullName}. ${A.deleteTeacherText}`, confirmLabel: T.delete, danger: true }))) return;
    if (await attempt(() => client.remove(`${PATH}/${teacher.id}`))) {
      toast(A.teacherDeleted);
      refresh();
    }
  }

  function openActions(teacher) {
    actionSheet({
      title: teacher.fullName,
      subtitle: teacher.username,
      actions: [
        { label: A.resetPassword, icon: 'key', run: () => reset(teacher) },
        { label: teacher.disabled ? A.enable : A.disable, icon: 'power', run: () => toggle(teacher) },
        { label: T.delete, icon: 'trash', danger: true, run: () => remove(teacher) },
      ],
    });
  }

  function openCreate() {
    openCreateTeacherSheet({
      onSessionEnd,
      onCreate: async (body) => {
        const created = await client.post(PATH, body);
        refresh();
        return created;
      },
    });
  }

  host.append(searchBox, listHost);
  context.fab({ icon: 'plus', label: A.addTeacher, onClick: openCreate });
  if (state.teachers) draw();
  else listHost.replaceChildren(...skeletons(3, 'row'));
  refresh();
  return null;
}
