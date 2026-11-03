import { accountRows, appFooter } from '@tahta/web-kit/account-panel.js';
import { h, mount } from '@tahta/web-kit/dom.js';
import { avatar } from '@tahta/web-kit/rows.js';
import { T } from '@tahta/web-kit/tr.js';

export function renderAccount(screen, { client, onLogout }) {
  const session = client.session();
  const user = (session && session.user) || {};
  const head = h('div', { class: 'account-head' }, avatar(user.fullName, true), h('h2', { class: 'account-name' }, user.fullName || T.roleTeacher), h('p', { class: 'muted' }, user.username || ''));
  mount(screen, head, accountRows({ client, onLogout }), appFooter());
}
