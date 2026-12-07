import { copyText } from '@tahta/web-kit/clipboard.js';
import { h } from '@tahta/web-kit/dom.js';
import { field, selectInput } from '@tahta/web-kit/forms.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { formSheet, infoSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { canShareKeyFile, downloadKeyFile, shareKeyFile } from '@tahta/web-kit/key-file.js';

const VALID_DAYS = [7, 30, 90, 180, 365];
const DEFAULT_DAYS = 30;
const KEY_CACHE_PREFIX = 'tahtakilit.admin.usbKey.';

export function rememberIssuedKey(issued) {
  if (!issued || !issued.jti || !issued.token) return;
  try {
    localStorage.setItem(`${KEY_CACHE_PREFIX}${issued.jti}`, JSON.stringify(issued));
  } catch {}
}

export function getRememberedKey(jti) {
  try {
    const raw = localStorage.getItem(`${KEY_CACHE_PREFIX}${jti}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function openReadySheet(issued, teacherName) {
  rememberIssuedKey(issued);
  const rows = [];
  if (canShareKeyFile(issued)) {
    const share = async () => {
      if (!(await shareKeyFile(issued))) toast(A.keyShareFailed, 'error');
    };
    rows.push(row({ leading: iconBadge('share'), title: A.shareKey, subtitle: issued.fileName, onClick: share }));
  }
  rows.push(row({
    leading: iconBadge('download'),
    title: A.download,
    subtitle: issued.fileName,
    onClick: async () => {
      try {
        if (await downloadKeyFile(issued)) toast(T.flashDownloadSaved, 'success');
      } catch (error) {
        showError(error);
      }
    },
  }));
  rows.push(row({ leading: iconBadge('copy'), title: A.copyKey, onClick: async () => toast((await copyText(issued.token)) ? A.keyCopied : T.genericError) }));
  return infoSheet({
    title: A.keyReady,
    subtitle: teacherName,
    body: h('div', { class: 'stack' }, h('ol', { class: 'steps' }, ...A.keySteps.map((step) => h('li', {}, step))), listOf(rows), h('p', { class: 'muted' }, A.keyForOne)),
  });
}

export function openIssueSheet({ teachers, onIssue, onSessionEnd }) {
  const teacher = selectInput(teachers.map((entry) => ({ id: entry.id, label: entry.fullName })), teachers[0].id);
  const days = selectInput(VALID_DAYS.map((count) => ({ id: count, label: `${count} ${A.daysShort}` })), DEFAULT_DAYS);
  const body = h('div', { class: 'stack' }, field(A.teacher, teacher), field(A.validDays, days));

  return formSheet({
    title: A.newKey,
    body,
    submitLabel: A.createKey,
    focus: false,
    onSubmit: async () => {
      try {
        const issued = await onIssue({ teacherId: teacher.value, validDays: Number(days.value) });
        rememberIssuedKey(issued);
        return { issued, teacherName: teacher.selectedOptions[0].textContent };
      } catch (error) {
        if (error.status === 401) onSessionEnd();
        else showError(error);
        return false;
      }
    },
    afterClose: ({ issued, teacherName }) => openReadySheet(issued, teacherName),
  });
}
