import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';

export function writeKeyFile(mountpoint, token) {
  const directory = join(mountpoint, '.tahtakilit');
  mkdirSync(directory, { recursive: true });
  const file = join(directory, 'anahtar.tkk');
  const descriptor = openSync(file, 'w');
  try {
    writeSync(descriptor, token);
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
  if (readFileSync(file, 'utf8') !== token) throw new Error('verify_failed');
  return file;
}
