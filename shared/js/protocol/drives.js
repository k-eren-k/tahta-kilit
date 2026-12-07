import { execFileSync } from 'node:child_process';

function collectMountpoints(device) {
  const own = device.mountpoint ? [device.mountpoint] : [];
  const nested = (device.children || []).flatMap(collectMountpoints);
  return [...own, ...nested];
}

export function parseLsblk(jsonText) {
  const parsed = JSON.parse(jsonText);
  return (parsed.blockdevices || [])
    .filter((device) => device.tran === 'usb' && device.serial)
    .map((device) => ({
      name: device.name,
      serial: String(device.serial).trim(),
      mountpoints: collectMountpoints(device),
    }));
}

export function listUsbDrives(run = execFileSync) {
  try {
    const output = run('lsblk', ['-J', '-o', 'NAME,SERIAL,MOUNTPOINT,TRAN'], { encoding: 'utf8' });
    return parseLsblk(output);
  } catch {
    return [];
  }
}

export function normalizeSerial(serial) {
  return String(serial).trim().toUpperCase();
}
