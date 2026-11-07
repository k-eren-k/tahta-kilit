import { h } from '@tahta/web-kit/dom.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { infoSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { T } from '@tahta/web-kit/tr.js';
import { flashSupported, listDrives, writeKey } from './flash-bridge.js';

function failureText(code) {
  if (code === 'verify_failed') return T.flashVerifyFailed;
  if (code === 'timeout') return T.flashTimeout;
  return T.flashWriteFailed;
}

async function issueAndWrite(client, drive, handle) {
  let issued;
  try {
    issued = await client.post('/v1/teacher/usb-keys/issue', {});
  } catch (error) {
    showError(error);
    return false;
  }
  const result = await writeKey(drive.id, issued.token);
  if (!result.ok) return toast(failureText(result.error), 'error') || false;
  handle.close();
  toast(T.flashWritten(drive.name), 'success');
  return true;
}

function driveRows(drives, onPick) {
  return listOf(drives.map((drive) => row({ leading: iconBadge('key'), title: drive.name, onClick: () => onPick(drive) })));
}

export function openFlashSheet(client) {
  if (!flashSupported()) return toast(T.flashUnsupported, 'error');
  const body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, T.flashSearching));
  const handle = infoSheet({ title: T.flashTitle, subtitle: T.flashHelp, body, closeLabel: T.cancel });
  const show = (node) => body.replaceChildren(node);
  async function scan() {
    show(h('p', { class: 'muted' }, T.flashSearching));
    const drives = await listDrives();
    if (drives.length === 0) return show(h('div', { class: 'stack' }, h('p', { class: 'muted' }, T.flashNone), h('button', { type: 'button', class: 'btn', onClick: scan }, T.flashRescan)));
    show(driveRows(drives, async (drive) => {
      show(h('p', { class: 'muted' }, T.flashWriting));
      if (!(await issueAndWrite(client, drive, handle))) scan();
    }));
  }
  scan();
  return handle;
}
