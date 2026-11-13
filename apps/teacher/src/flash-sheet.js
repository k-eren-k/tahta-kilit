import { h } from '@tahta/web-kit/dom.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { infoSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { T } from '@tahta/web-kit/tr.js';
import { canShareKeyFile, downloadKeyFile, shareKeyFile } from '@tahta/web-kit/key-file.js';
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

export async function warmFlashKey(client) {
  if (readCachedKey(client)) return;
  try {
    const issued = await client.post('/v1/teacher/usb-keys/issue', {});
    writeCachedKey(client, issued);
  } catch {}
}

async function resolveKey(client) {
  const cached = readCachedKey(client);
  if (cached) return cached;
  const issued = await client.post('/v1/teacher/usb-keys/issue', {});
  writeCachedKey(client, issued);
  return issued;
}

function failureText(code) {
  if (code === 'verify_failed') return T.flashVerifyFailed;
  if (code === 'timeout') return T.flashTimeout;
  return T.flashWriteFailed;
}

async function issueAndWrite(client, drive, handle) {
  let issued;
  try {
    issued = await resolveKey(client);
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
      if (await downloadKeyFile(issued)) {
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
      if (canShareKeyFile(issued) && (await shareKeyFile(issued))) {
        handle.close();
      } else if (await downloadKeyFile(issued)) {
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
    const drives = await listDrives();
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
