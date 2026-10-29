import { T } from './tr.js';
import { field, h, mount, showError, toast } from './dom.js';
import { ICON_URL } from './brand.js';
import { checkServer, getServerUrl, hasBuiltInServer, isNativeApp, normalizeServerUrl, setServerUrl } from './server.js';

export function renderLogin(root, { title, role, client, onDone }) {
  const username = h('input', { type: 'text', autocomplete: 'username', autocapitalize: 'none', required: true, placeholder: T.username, 'aria-label': T.username });
  const password = h('input', { type: 'password', autocomplete: 'current-password', required: true, placeholder: T.password, 'aria-label': T.password });
  const submit = h('button', { type: 'submit', class: 'button button-primary button-large action' }, T.login);
  const change = isNativeApp() && !hasBuiltInServer() ? h('button', { type: 'button', class: 'button pill-button', onClick: () => renderServerSetup(root, { client, onDone: () => renderLogin(root, { title, role, client, onDone }) }) }, `${T.serverCurrent(getServerUrl())} · ${T.serverChange}`) : null;
  const form = h('form', { class: 'login', onSubmit: handleSubmit },
    h('img', { class: 'brand-login', src: ICON_URL, alt: '' }),
    h('div', { class: 'login-heading' }, h('h1', {}, T.appName), h('p', { class: 'muted' }, title)),
    h('div', { class: 'group' }, username, password),
    submit,
    change);

  async function handleSubmit(event) {
    event.preventDefault();
    submit.disabled = true;
    try {
      await client.login(role, username.value.trim(), password.value);
      onDone();
    } catch (error) {
      showError(error);
      submit.disabled = false;
    }
  }

  mount(root, h('main', { class: 'page narrow' }, form));
}

export function renderChangePassword(root, { client, onDone, onCancel }) {
  const current = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const next = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: '8' });
  const submit = h('button', { type: 'submit', class: 'button button-primary action' }, T.save);
  const cancel = onCancel ? h('button', { type: 'button', class: 'button', onClick: onCancel }, T.cancel) : null;
  const form = h('form', { class: 'card stack', onSubmit: handleSubmit }, h('h1', {}, T.changePasswordTitle), h('p', {}, T.changePasswordHelp), field(T.currentPassword, current), field(T.newPassword, next), h('div', { class: 'row' }, submit, cancel));

  async function handleSubmit(event) {
    event.preventDefault();
    submit.disabled = true;
    try {
      await client.changePassword(current.value, next.value);
      onDone();
    } catch (error) {
      showError(error);
      submit.disabled = false;
    }
  }

  mount(root, h('main', { class: 'page narrow' }, form));
}

export function renderServerSetup(root, { client, onDone }) {
  const input = h('input', { type: 'url', inputmode: 'url', autocapitalize: 'none', autocomplete: 'off', value: getServerUrl(), required: true });
  const test = h('button', { type: 'button', class: 'button', onClick: runTest }, T.serverTest);
  const submit = h('button', { type: 'submit', class: 'button button-primary' }, T.save);
  const form = h('form', { class: 'card stack', onSubmit: handleSubmit }, h('h1', {}, T.serverTitle), h('p', {}, T.serverHelp), field(T.serverUrl, input), h('div', { class: 'row' }, submit, test));

  async function runTest() {
    toast((await checkServer(input.value)) ? T.serverOk : T.serverFail, 'info');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!(await checkServer(input.value))) return toast(T.serverFail, 'error');
    const changed = normalizeServerUrl(input.value) !== getServerUrl();
    setServerUrl(input.value);
    if (changed && client) await client.logout();
    onDone();
  }

  mount(root, h('main', { class: 'page narrow' }, form));
}
