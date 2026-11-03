import { copyText } from '@tahta/web-kit/clipboard.js';
import { h } from '@tahta/web-kit/dom.js';
import { field, textInput } from '@tahta/web-kit/forms.js';
import { icon } from '@tahta/web-kit/icons.js';
import { formSheet, infoSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';

const USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/;

export function showTemporaryPassword({ name, password }) {
  const copy = h('button', { type: 'button', class: 'btn btn-tonal', onClick: async () => toast((await copyText(password)) ? A.copied : T.genericError) }, icon('copy'), A.copy);
  return infoSheet({
    title: A.tempPasswordTitle,
    subtitle: name,
    body: h('div', { class: 'stack' }, h('div', { class: 'secret-box selectable' }, password), h('p', { class: 'muted' }, A.tempPasswordText)),
    extra: [copy],
  });
}

export function openCreateTeacherSheet({ onCreate, onSessionEnd }) {
  const fullName = textInput({ maxlength: 100, autocapitalize: 'words', name: 'fullName' });
  const username = textInput({ maxlength: 40, name: 'username' });
  const nameField = field(A.fullName, fullName);
  const userField = field(A.teacherUsername, username, { hint: A.teacherUsernameHint });

  function explain(error) {
    if (error.status === 401) return onSessionEnd();
    if (error.code === 'conflict') return userField.setError(error.message);
    showError(error);
  }

  return formSheet({
    title: A.addTeacher,
    subtitle: A.teacherHint,
    body: h('div', { class: 'stack' }, nameField, userField),
    submitLabel: A.addTeacher,
    onSubmit: async () => {
      const name = fullName.value.trim();
      const login = username.value.trim().toLowerCase();
      nameField.setError(name ? '' : T.required);
      userField.setError(USERNAME_PATTERN.test(login) ? '' : A.teacherUsernameHint);
      if (!name || !USERNAME_PATTERN.test(login)) return false;
      try {
        return await onCreate({ fullName: name, username: login });
      } catch (error) {
        explain(error);
        return false;
      }
    },
    afterClose: (created) => showTemporaryPassword({ name: created.teacher.fullName, password: created.temporaryPassword }),
  });
}
