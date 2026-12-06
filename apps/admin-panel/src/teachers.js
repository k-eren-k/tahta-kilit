import { h } from '@tahta/web-kit/dom.js';
import { searchInput } from '@tahta/web-kit/forms.js';
import { avatar, listOf, row } from '@tahta/web-kit/rows.js';
import { actionSheet, confirmSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { emptyState, failureState, skeletons } from '@tahta/web-kit/widgets.js';
import { createAttempt, createLoader } from './requests.js';
import { openTeacherForm, openTempPasswordSheet } from './teacher-sheets.js';

const PATH = '/v1/admin/teachers';

function badgeFor(teacher) {
  if (teacher.disabled) return h('span', { class: 'badge badge-bad' }, A.disabled);
  if (teacher.mustChangePassword) return h('span', { class: 'badge' }, A.mustChange);
  return null;
}

export function renderTeachers(screen, { client, context, onSessionEnd }) {
  const attempt = createAttempt(onSessionEnd);
  const cached = client.peek(PATH);
  const state = { teachers: cached ? cached.teachers : null, query: '' };
  const summary = h('div', { class: 'people-summary' });
  const listHost = h('div', { class: 'stack' });
  const search = searchInput({ placeholder: A.searchTeachers, onInput: (value) => { state.query = value.trim().toLowerCase(); draw(); } });

  const guard = createLoader({ onSessionEnd, onFailure: (error) => (state.teachers ? showError(error) : listHost.replaceChildren(failureState(error, refresh))) });
  const refresh = () =>
    guard(async () => {
      state.teachers = (await client.get(PATH)).teachers;
      draw();
    });

  function draw() {
    const activeCount = state.teachers.filter((teacher) => !teacher.disabled).length;
    const disabledCount = state.teachers.length - activeCount;
    summary.replaceChildren(
      h('div', { class: 'people-metric' }, h('span', { class: 'people-metric-value' }, String(state.teachers.length)), h('span', { class: 'people-metric-label' }, A.teacherCount)),
      h('div', { class: 'people-metric people-metric-good' }, h('span', { class: 'people-metric-value' }, String(activeCount)), h('span', { class: 'people-metric-label' }, A.activeTeachers)),
      h('div', { class: 'people-metric people-metric-muted' }, h('span', { class: 'people-metric-value' }, String(disabledCount)), h('span', { class: 'people-metric-label' }, A.disabledTeachers)),
    );
    if (state.teachers.length === 0) return listHost.replaceChildren(emptyState({ iconName: 'teachers', title: A.noTeachers, text: A.teacherHint }));
    const shown = state.teachers.filter((teacher) => `${teacher.fullName} ${teacher.username}`.toLowerCase().includes(state.query));
    if (shown.length === 0) return listHost.replaceChildren(emptyState({ iconName: 'teachers', title: A.noTeacherMatches, text: A.noTeacherMatchesHint }));
    const list = listOf(shown.map((teacher) => row({ leading: avatar(teacher.fullName), title: teacher.fullName, subtitle: teacher.username, trailing: badgeFor(teacher), onClick: () => openActions(teacher) })));
    list.classList.add('people-list');
    listHost.replaceChildren(list);
  }

  async function reset(teacher) {
    if (!(await confirmSheet({ title: A.resetPassword, message: A.resetPasswordAsk(teacher.fullName), confirmLabel: A.resetPassword }))) return;
    const result = await attempt(() => client.post(`${PATH}/${teacher.id}/reset-password`, {}));
    if (result) {
      openTempPasswordSheet(teacher.fullName, result.temporaryPassword);
      refresh();
    }
  }

  async function toggle(teacher) {
    if (await attempt(() => client.patch(`${PATH}/${teacher.id}`, { disabled: !teacher.disabled }))) {
      toast(A.teacherSaved);
      refresh();
    }
  }

  async function remove(teacher) {
    if (!(await confirmSheet({ title: A.deleteTeacherTitle, message: A.deleteTeacherText, confirmLabel: T.delete, danger: true }))) return;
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
        { label: teacher.disabled ? A.enable : A.disable, icon: 'teachers', run: () => toggle(teacher) },
        { label: T.delete, icon: 'close', danger: true, run: () => remove(teacher) },
      ],
    });
  }

  screen.append(summary, search.node, listHost);
  context.fab({ icon: 'plus', label: A.addTeacher, onClick: () => openTeacherForm({ onSessionEnd, onCreate: async (body) => { const created = await client.post(PATH, body); refresh(); return created; } }) });
  if (state.teachers) draw();
  else listHost.replaceChildren(...skeletons(4, 'row'));
  refresh();
  return null;
}
