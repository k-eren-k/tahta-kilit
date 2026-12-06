import { h } from '@tahta/web-kit/dom.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { confirmSheet, infoSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { T } from '@tahta/web-kit/tr.js';
import { canShareKeyFile, canVerifyKeySave, downloadKeyFile, shareKeyFile } from '@tahta/web-kit/key-file.js';
import { flashSupported, listDrives, writeKey } from './flash-bridge.js';

const CACHE_PREFIX = 'tahtakilit.teacher.usbKey.';
const MAX_CACHE_AGE_MS = 25 * 24 * 60 * 60 * 1000;

function cacheKeyFor(client) {
  const session = client.session && client.session();
  const userId = session && session.user && session.user.id ? session.user.id : 'default';
  return `${CACHE_PREFIX}${userId}`;
}

function readCachedKey(client) {
  try {
    const raw = localStorage.getItem(cacheKeyFor(client));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.token || !parsed.fileName) return null;
    if (parsed.savedAt && Date.now() - parsed.savedAt > MAX_CACHE_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedKey(client, issued) {
  try {
    localStorage.setItem(cacheKeyFor(client), JSON.stringify({ ...issued, savedAt: Date.now() }));
  } catch {}
}

async function resolveKey(client) {
  const cached = readCachedKey(client);
  if (cached) return cached;
  const issued = await client.post('/v1/teacher/usb-keys/issue', { prepare: true });
  writeCachedKey(client, issued);
  return issued;
}

async function activate(client, issued, verified) {
  if (!issued.pending) return true;
  if (!verified && !(await confirmSheet({
    title: T.flashTitle, message: T.flashConfirmSaved, confirmLabel: T.flashActivate,
  }))) return false;
  await client.post(`/v1/teacher/usb-keys/${encodeURIComponent(issued.jti)}/activate`, {});
  writeCachedKey(client, { ...issued, pending: false });
  return true;
}

function failureText(code) {
  if (code === 'verify_failed') return T.flashVerifyFailed;
  if (code === 'timeout') return T.flashTimeout;
  return T.flashWriteFailed;
}

async function issueAndWrite(client, drive, handle) {
  try {
    const issued = await resolveKey(client);
    const result = await writeKey(drive.id, issued.token);
    if (!result.ok) {
      toast(failureText(result.error), 'error');
      return false;
    }
    if (!(await activate(client, issued, true))) return false;
    handle.close();
    toast(T.flashWritten(drive.name), 'success');
    return true;
  } catch (error) {
    showError(error);
    return false;
  }
}

function driveRows(drives, onPick) {
  return listOf(drives.map((drive) => row({ leading: iconBadge('key', 'good'), title: drive.name, subtitle: T.flashTitle, onClick: () => onPick(drive) })));
}

export function openFlashSheet(client) {
  const supported = flashSupported();
  const body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, supported ? T.flashSearching : T.flashHelp));
  const handle = infoSheet({ title: T.flashTitle, subtitle: T.flashHelp, body, closeLabel: T.cancel });
  const show = (node) => body.replaceChildren(node);
  let busy = false;

  async function downloadKey() {
    if (busy) return;
    busy = true;
    try {
      const issued = await resolveKey(client);
      if ((await downloadKeyFile(issued)) && (await activate(client, issued, canVerifyKeySave()))) {
        handle.close();
        toast(T.flashDownloadSaved, 'success');
      }
    } catch (error) {
      showError(error);
    } finally {
      busy = false;
    }
  }

  async function shareKey() {
    if (busy) return;
    busy = true;
    try {
      const issued = await resolveKey(client);
      if (canShareKeyFile(issued) && (await shareKeyFile(issued)) && (await activate(client, issued, false))) {
        handle.close();
      } else if (!canShareKeyFile(issued) && (await downloadKeyFile(issued)) && (await activate(client, issued, canVerifyKeySave()))) {
        handle.close();
        toast(T.flashDownloadSaved, 'success');
      }
    } catch (error) {
      showError(error);
    } finally {
      busy = false;
    }
  }

  function actionButtons() {
    const cached = readCachedKey(client);
    const items = [h('button', { type: 'button', class: 'btn btn-primary btn-block', onClick: downloadKey }, T.flashDownload)];
    if (cached && canShareKeyFile(cached)) {
      items.push(h('button', { type: 'button', class: 'btn btn-tonal btn-block', onClick: shareKey }, T.save));
    }
    return h('div', { class: 'stack' }, ...items);
  }

  async function scan() {
    if (!supported) {
      show(h('div', { class: 'stack' }, actionButtons()));
      return;
    }
    show(h('div', { class: 'stack' }, actionButtons(), h('p', { class: 'muted' }, T.flashSearching)));
    let drives;
    try { drives = await listDrives(); } catch (error) {
      return show(h('div', { class: 'stack' }, actionButtons(), h('p', { role: 'alert' }, error.code === 'timeout' ? T.flashTimeout : T.flashScanFailed),
        h('button', { type: 'button', class: 'btn btn-tonal', onClick: scan }, T.flashRescan)));
    }
    if (drives.length === 0) {
      return show(
        h(
          'div',
          { class: 'stack' },
          actionButtons(),
          h('p', { class: 'muted' }, T.flashNone),
          h('button', { type: 'button', class: 'btn btn-tonal btn-block', onClick: scan }, T.flashRescan),
        ),
      );
    }
    show(
      h(
        'div',
        { class: 'stack' },
        actionButtons(),
        driveRows(drives, async (drive) => {
          show(h('p', { class: 'muted' }, T.flashWriting));
          if (!(await issueAndWrite(client, drive, handle))) scan();
        }),
      ),
    );
  }

  scan();
  return handle;
}
