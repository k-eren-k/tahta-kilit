import { openPasswordSheet } from './auth-views.js';
import { h } from '../dom.js';
import { getServerUrl, hasBuiltInServer } from '../api/server.js';
import { iconBadge, listOf, row } from '../components/rows.js';
import { confirmSheet } from '../components/sheets.js';
import { T } from '../i18n/tr.js';
import { APP_VERSION } from '../version.js';

export function accountRows({ client, onLogout }) {
  const logout = async () => {
    if (await confirmSheet({ title: `${T.logout}?`, confirmLabel: T.logout, danger: true })) onLogout();
  };
  return listOf([
    row({ leading: iconBadge('key'), title: T.changePassword, onClick: () => openPasswordSheet({ client }) }),
    row({ leading: iconBadge('logout'), title: T.logout, danger: true, onClick: logout }),
  ]);
}

export function appFooter() {
  const server = hasBuiltInServer() ? null : h('p', { class: 'muted' }, `${T.serverLabel}: ${getServerUrl() || '-'}`);
  return h('div', { class: 'app-footer' }, h('p', { class: 'muted' }, `${T.appName} · ${T.version} ${APP_VERSION}`), server);
}
