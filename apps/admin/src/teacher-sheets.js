import { copyText } from '@tahta/web-kit/clipboard.js';
import { h } from '@tahta/web-kit/dom.js';
import { field, textInput } from '@tahta/web-kit/forms.js';
import { formSheet, infoSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';

const USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/;

export function openTempPasswordSheet(name, password) {
  const copy = async () => toast((await copyText(password)) ? A.copied : T.genericError);
  const code = h('div', { class: 'secret-box' }, password);
  return infoSheet({
    title: A.tempPasswordTitle,
    subtitle: name,
    body: h('div', { class: 'stack' }, code, h('p', { class: 'muted' }, A.tempPasswordText)),
    extra: [h('button', { type: 'button', class: 'btn', onClick: copy }, A.copy)],
  });
}

export function openTeacherForm({ onCreate, onSessionEnd }) {
  const fullName = textInput({ maxlength: 100, name: 'fullName', autocomplete: 'off' });
  const username = textInput({ maxlength: 40, name: 'username', autocomplete: 'off' });
  const nameField = field(A.fullName, fullName);
  const userField = field(A.teacherUsername, username, { hint: A.teacherUsernameHint });
  return formSheet({
    title: A.addTeacher,
    body: h('div', { class: 'stack' }, nameField, userField, h('p', { class: 'muted' }, A.teacherHint)),
    submitLabel: A.addTeacher,
    onSubmit: async () => {
      const name = fullName.value.trim();
      const login = username.value.trim().toLowerCase();
      nameField.setError(name ? '' : A.nameRequired);
      userField.setError(USERNAME_PATTERN.test(login) ? '' : A.teacherUsernameHint);
      if (!name || !USERNAME_PATTERN.test(login)) return false;
      try {
        return await onCreate({ fullName: name, username: login });
      } catch (error) {
        if (error.status === 401) onSessionEnd();
        else if (error.status === 409) userField.setError(A.usernameTaken);
        else showError(error);
        return false;
      }
    },
    afterClose: ({ teacher, temporaryPassword }) => openTempPasswordSheet(teacher.fullName, temporaryPassword),
  });
}
