import { openPasswordSheet } from '@tahta/web-kit/auth-views.js';
import { appFooter } from '@tahta/web-kit/account-panel.js';
import { h } from '@tahta/web-kit/dom.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { confirmSheet, infoSheet } from '@tahta/web-kit/sheets.js';
import { showError } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';

async function openRemovalCodeSheet(client, onSessionEnd) {
  try {
    const { code } = await client.get('/v1/admin/removal-code');
    infoSheet({ title: A.removalRow, body: h('div', { class: 'stack' }, h('div', { class: 'secret-box secret-danger' }, code), h('p', { class: 'muted' }, A.removalInfo)) });
  } catch (error) {
    if (error.status === 401) onSessionEnd();
    else showError(error);
  }
}

export function openProfileSheet({ client, onSessionEnd }) {
  const close = () => handle.close();
  const logout = async () => {
    if (await confirmSheet({ title: `${T.logout}?`, confirmLabel: T.logout, danger: true })) onSessionEnd();
  };
  const rows = listOf([
    row({ leading: iconBadge('key'), title: T.changePassword, onClick: () => { close(); openPasswordSheet({ client }); } }),
    row({ leading: iconBadge('trash', 'bad'), title: A.removalRow, subtitle: A.removalRowText, onClick: () => { close(); openRemovalCodeSheet(client, onSessionEnd); } }),
    row({ leading: iconBadge('logout'), title: T.logout, danger: true, onClick: () => { close(); logout(); } }),
  ]);
  const handle = infoSheet({ title: A.profile, body: h('div', { class: 'stack' }, rows, appFooter()) });
  return handle;
}
