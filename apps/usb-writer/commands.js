import { resolve } from 'node:path';
import { listUsbDrives } from '@tahta/protocol/drives.js';
import { call, loginAdmin } from './api.js';
import { writeKeyFile } from './key-writer.js';
import { tr } from './tr.js';

function required(options, name) {
  if (!options[name]) throw new Error(tr.missingOption(name));
  return options[name];
}

async function session(options) {
  const api = required(options, 'api').replace(/\/+$/, '');
  const token = await loginAdmin(api, required(options, 'user'), required(options, 'pass'));
  return { api, token };
}

function detectSerial(target) {
  const wanted = resolve(target);
  const drive = listUsbDrives().find((entry) => entry.mountpoints.some((point) => resolve(point) === wanted));
  return drive ? drive.serial : null;
}

export function showDrives() {
  const drives = listUsbDrives();
  if (drives.length === 0) return tr.noDrives;
  return drives.map((drive) => `${drive.name}  seri: ${drive.serial}  yol: ${drive.mountpoints.join(', ') || '-'}`).join('\n');
}

export async function issueKey(options) {
  const { api, token } = await session(options);
  const target = required(options, 'target');
  const serial = options.serial || detectSerial(target);
  if (!serial) throw new Error(tr.serialNotFound);
  const { teachers } = await call(api, 'GET', '/v1/admin/teachers', undefined, token);
  const teacher = teachers.find((entry) => entry.username === required(options, 'teacher').toLowerCase());
  if (!teacher) throw new Error(tr.teacherNotFound);
  const body = { teacherId: teacher.id, serialNumber: serial };
  if (options.days) body.validDays = Number(options.days);
  if (options.minutes) body.durationMinutes = Number(options.minutes);
  const issued = await call(api, 'POST', '/v1/admin/usb-keys/issue', body, token);
  try {
    return tr.written(writeKeyFile(target, issued.token));
  } catch {
    await call(api, 'POST', `/v1/admin/usb-keys/${issued.jti}/revoke`, {}, token);
    throw new Error(tr.verifyFailed);
  }
}

export async function listKeys(options) {
  const { api, token } = await session(options);
  const { keys } = await call(api, 'GET', '/v1/admin/usb-keys', undefined, token);
  return keys.map((key) => `${key.jti}  ${key.teacherName}  ${key.status}  ${new Date(key.validUntil).toLocaleDateString('tr-TR')}`).join('\n');
}

export async function revokeKey(jti, options) {
  const { api, token } = await session(options);
  await call(api, 'POST', `/v1/admin/usb-keys/${jti}/revoke`, {}, token);
  return tr.revoked;
}
