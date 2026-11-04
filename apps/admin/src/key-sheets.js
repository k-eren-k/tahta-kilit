import { copyText } from '@tahta/web-kit/clipboard.js';
import { h } from '@tahta/web-kit/dom.js';
import { field, selectInput, textInput } from '@tahta/web-kit/forms.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { formSheet, infoSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { canShareKeyFile, downloadKeyFile, shareKeyFile } from './key-file.js';
import { isUsbFlashSupported, listUsbDrives, pickFlashFolder, requestDrivePermission, writeKeyToFlash } from './usb-flash.js';
const MIN_SERIAL_LENGTH = 3;

export async function openReadySheet(issued, teacherName) {
  const rows = [];
  if (canShareKeyFile(issued)) {
    const share = async () => {
      if (!(await shareKeyFile(issued))) toast(A.keyShareFailed, 'error');
    };
    rows.push(row({ leading: iconBadge('share'), title: A.shareKey, subtitle: issued.fileName, onClick: share }));
  }
  if (await isUsbFlashSupported()) {
    const writeToFlash = async () => {
      try {
        const uri = await pickFlashFolder();
        await writeKeyToFlash(uri, issued.token);
        toast(A.keyWritten);
      } catch (error) {
        toast(typeof error === 'string' ? error : error?.message || A.keyWriteFailed, 'error');
      }
    };
    rows.push(row({ leading: iconBadge('usb'), title: A.writeToFlash, subtitle: '.tahtakilit/anahtar.tkk', onClick: writeToFlash }));
  }
  rows.push(row({ leading: iconBadge('download'), title: A.download, subtitle: issued.fileName, onClick: () => downloadKeyFile(issued) }));
  rows.push(row({ leading: iconBadge('copy'), title: A.copyKey, onClick: async () => toast((await copyText(issued.token)) ? A.keyCopied : T.genericError) }));
  return infoSheet({
    title: A.keyReady,
    subtitle: teacherName,
    body: h('div', { class: 'stack' }, h('ol', { class: 'steps' }, ...A.keySteps.map((step) => h('li', {}, step))), listOf(rows), h('p', { class: 'muted' }, A.keyForOne)),
  });
}

export async function openIssueSheet({ teachers, onIssue, onSessionEnd }) {
  const teacher = selectInput(teachers.map((entry) => ({ id: entry.id, label: entry.fullName })), teachers[0].id);
  const serial = textInput({ maxlength: 100, autocapitalize: 'characters', name: 'serial' });
  const serialField = field(A.serialNumber, serial, { hint: A.serialHelp });
  const usbRows = [];
  const devicesHost = h('div', { class: 'stack' });
  if (await isUsbFlashSupported()) {
    const scan = row({
      leading: iconBadge('usb'),
      title: A.usbSelect,
      subtitle: A.usbDetectHint,
      onClick: async () => {
        try {
          const { pending = {}, granted = {} } = await listUsbDrives();
          const devices = [...Object.entries(granted), ...Object.entries(pending)];
          if (devices.length === 0) {
            devicesHost.replaceChildren();
            return toast(A.usbNone, 'info');
          }
          devicesHost.replaceChildren(listOf(devices.map(([deviceName, device]) => row({
            leading: iconBadge('usb'),
            title: device.name || device.product || A.usbSelect,
            subtitle: device.manufacturer || A.usbSelectHint,
            onClick: async () => {
              try {
                const detectedSerial = await requestDrivePermission(deviceName);
                if (detectedSerial.length < MIN_SERIAL_LENGTH) return toast(A.usbNoSerial, 'error');
                serial.value = detectedSerial;
                serialField.setError('');
                toast(A.usbSerialFilled);
              } catch (error) {
                toast(typeof error === 'string' ? error : error?.message || A.usbPermissionDenied, 'error');
              }
            },
          }))));
        } catch (error) {
          toast(typeof error === 'string' ? error : error?.message || A.usbPermissionDenied, 'error');
        }
      },
    });
    usbRows.push(scan);
  }
  const body = h('div', { class: 'stack' },
    field(A.teacher, teacher),
    ...(usbRows.length ? [listOf(usbRows)] : []),
    devicesHost,
    serialField,
    h('p', { class: 'muted' }, A.keyUnlimitedHelp),
  );
  return formSheet({
    title: A.newKey,
    body,
    submitLabel: A.createKey,
    focus: false,
    onSubmit: async () => {
      const serialNumber = serial.value.trim();
      serialField.setError(serialNumber.length >= MIN_SERIAL_LENGTH ? '' : A.serialTooShort);
      if (serialNumber.length < MIN_SERIAL_LENGTH) return false;
      try {
        const issued = await onIssue({ teacherId: teacher.value, serialNumber });
        return { issued, teacherName: teacher.selectedOptions[0].textContent };
      } catch (error) {
        if (error.status === 401) onSessionEnd();
        else showError(error);
        return false;
      }
    },
    afterClose: async ({ issued, teacherName }) => openReadySheet(issued, teacherName),
  });
}
