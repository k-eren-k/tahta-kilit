import { ICON_URL } from '../brand.js';
import { guarded, h, mount } from '../dom.js';
import { field, passwordInput, textInput } from '../components/forms.js';
import { checkServer, getServerUrl, hasBuiltInServer, isNativeApp, normalizeServerUrl, setServerUrl } from '../api/server.js';
import { formSheet } from '../components/sheets.js';
import { readJson, writeJson } from '../storage.js';
import { errorMessage, showError, toast } from '../components/toast.js';
import { T } from '../i18n/tr.js';

let rememberedPassword = null;

function brand(roleLabel) {
  return h('div', { class: 'auth-brand' }, h('img', { class: 'auth-logo', src: ICON_URL, alt: '' }), h('h1', { class: 'auth-title' }, T.appName), roleLabel ? h('span', { class: 'auth-role' }, roleLabel) : null);
}

function shake(form) {
  form.classList.remove('shake');
  void form.offsetWidth;
  form.classList.add('shake');
}

export function renderLogin(root, { role, label, client, onDone }) {
  const userKey = `tahtakilit.lastUser.${role}`;
  const username = textInput({ value: readJson(userKey, ''), autocomplete: 'username', name: 'username' });
  const secret = passwordInput({ name: 'password' });
  const problem = h('p', { class: 'form-error', role: 'alert' });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, T.login);
  const form = h('form', { class: 'auth-form', novalidate: true }, field(T.username, username), field(T.password, secret.node), problem, submit);
  const change = isNativeApp() && !hasBuiltInServer()
    ? h('button', { type: 'button', class: 'btn btn-small', onClick: () => renderServerSetup(root, { client, onDone: () => renderLogin(root, { role, label, client, onDone }) }) }, `${T.serverLabel}: ${getServerUrl() || '-'} · ${T.serverChange}`)
    : null;

  function fail(text) {
    problem.textContent = text;
    shake(form);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    problem.textContent = '';
    const name = username.value.trim();
    if (!name || !secret.input.value) return fail(T.fieldsRequired);
    await guarded(submit, async () => {
      try {
        await client.login(role, name, secret.input.value);
        writeJson(userKey, name);
        rememberedPassword = secret.input.value;
        try {
          onDone();
        } finally {
          rememberedPassword = null;
        }
      } catch (error) {
        fail(errorMessage(error));
      }
    });
  });

  mount(root, h('main', { class: 'auth' }, brand(label), form, change));
}

function passwordFields({ known }) {
  const current = passwordInput({ autocomplete: 'current-password' });
  const next = passwordInput({ autocomplete: 'new-password' });
  const again = passwordInput({ autocomplete: 'new-password' });
  const currentField = field(T.currentPassword, current.node);
  const nextField = field(T.newPassword, next.node, { hint: T.passwordRule });
  const againField = field(T.repeatPassword, again.node);

  function validate() {
    nextField.setError('');
    againField.setError('');
    if (next.input.value.length < 8) nextField.setError(T.passwordTooShort);
    else if (again.input.value !== next.input.value) againField.setError(T.passwordMismatch);
    else return true;
    return false;
  }

  return {
    nodes: [known ? null : currentField, nextField, againField],
    validate,
    values: () => ({ current: known || current.input.value, next: next.input.value }),
  };
}

async function submitPassword(client, fields) {
  if (!fields.validate()) return false;
  const { current, next } = fields.values();
  try {
    await client.changePassword(current, next);
    return true;
  } catch (error) {
    showError(error);
    return false;
  }
}

export function renderForcedPassword(root, { client, onDone, onLogout }) {
  const fields = passwordFields({ known: rememberedPassword });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, T.save);
  const form = h('form', { class: 'auth-form', novalidate: true }, ...fields.nodes, submit);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const done = await guarded(submit, () => submitPassword(client, fields));
    if (done) onDone();
  });
  const leave = h('button', { type: 'button', class: 'btn btn-small', onClick: onLogout }, T.logout);
  mount(root, h('main', { class: 'auth' }, h('div', { class: 'auth-brand' }, h('h1', { class: 'auth-title' }, T.forcedPasswordTitle), h('p', { class: 'auth-help' }, T.forcedPasswordHelp)), form, leave));
}

export function openPasswordSheet({ client, onDone }) {
  const fields = passwordFields({ known: null });
  return formSheet({
    title: T.changePassword,
    body: h('div', { class: 'stack' }, ...fields.nodes),
    onSubmit: async () => {
      const done = await submitPassword(client, fields);
      if (done) {
        toast(T.passwordChanged, 'good');
        if (onDone) onDone();
      }
      return done;
    },
  });
}

export function renderServerSetup(root, { client, onDone }) {
  const input = textInput({ type: 'url', inputmode: 'url', value: getServerUrl(), name: 'server' });
  const test = h('button', { type: 'button', class: 'btn btn-block' }, T.serverTest);
  const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, T.save);
  const form = h('form', { class: 'auth-form', novalidate: true }, field(T.serverUrl, input), test, submit);
  test.addEventListener('click', () => guarded(test, async () => toast((await checkServer(input.value)) ? T.serverOk : T.serverFail, 'info')));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    await guarded(submit, async () => {
      if (!(await checkServer(input.value))) return toast(T.serverFail, 'error');
      const changed = normalizeServerUrl(input.value) !== getServerUrl();
      setServerUrl(input.value);
      if (changed && client) await client.logout();
      onDone();
    });
  });
  mount(root, h('main', { class: 'auth' }, h('div', { class: 'auth-brand' }, h('h1', { class: 'auth-title' }, T.serverTitle), h('p', { class: 'auth-help' }, T.serverHelp)), form));
}
