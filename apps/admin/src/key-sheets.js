import { copyText } from '@tahta/web-kit/clipboard.js';
import { h } from '@tahta/web-kit/dom.js';
import { durationText } from '@tahta/web-kit/format.js';
import { field, selectInput, textInput } from '@tahta/web-kit/forms.js';
import { iconBadge, listOf, row } from '@tahta/web-kit/rows.js';
import { formSheet, infoSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { canShareKeyFile, downloadKeyFile, shareKeyFile } from './key-file.js';
import { isUsbFlashSupported, listUsbDrives, pickFlashFolder, requestDrivePermission, writeKeyToFlash } from './usb-flash.js';
const VALID_DAYS = [7, 30, 90, 180, 365];
const KEY_MINUTES = [60, 120, 240, 480, 720];
const DEFAULT_DAYS = 30;
const DEFAULT_MINUTES = 480;
const MIN_SERIAL_LENGTH = 3;

export function minuteOptions(settings) {
  const ceiling = settings.maxUnlockMinutes * 6;
  const fitting = KEY_MINUTES.filter((minutes) => minutes <= ceiling);
  return (fitting.length ? fitting : [ceiling]).map((minutes) => ({ id: minutes, label: durationText(minutes) }));
}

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
      } catch {
        toast(A.keyWriteFailed, 'error');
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

export async function openIssueSheet({ teachers, settings, onIssue, onSessionEnd }) {
  const teacher = selectInput(teachers.map((entry) => ({ id: entry.id, label: entry.fullName })), teachers[0].id);
  const serial = textInput({ maxlength: 100, autocapitalize: 'characters', name: 'serial' });
  const days = selectInput(VALID_DAYS.map((count) => ({ id: count, label: `${count} ${A.daysShort}` })), DEFAULT_DAYS);
  const minutes = selectInput(minuteOptions(settings), DEFAULT_MINUTES);
  const serialField = field(A.serialNumber, serial, { hint: A.serialHelp });
  const usbRows = [];
  if (await isUsbFlashSupported()) {
    const detect = row({
      leading: iconBadge('usb'),
      title: A.usbDetect,
      subtitle: A.usbDetectHint,
      onClick: async () => {
        try {
          const { pending } = await listUsbDrives();
          const names = Object.keys(pending);
          if (names.length === 0) return toast(A.usbNone, 'info');
          const detectedSerial = await requestDrivePermission(names[0]);
          if (detectedSerial.length >= MIN_SERIAL_LENGTH) {
            serial.value = detectedSerial;
            serialField.setError('');
            toast(A.usbSerialFilled);
          } else {
            toast(A.usbNoSerial, 'error');
          }
        } catch {
          toast(A.usbPermissionDenied, 'error');
        }
      },
    });
    usbRows.push(detect);
  }
  const body = h('div', { class: 'stack' },
    field(A.teacher, teacher),
    ...(usbRows.length ? [listOf(usbRows)] : []),
    serialField,
    field(A.validDays, days),
    field(A.keyMinutes, minutes),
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
        const issued = await onIssue({ teacherId: teacher.value, serialNumber, validDays: Number(days.value), durationMinutes: Number(minutes.value) });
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
