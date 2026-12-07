import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const URL_FILE = resolve(import.meta.dirname, '..', '..', '..', '..', 'api-url.txt');

function fromFile() {
  if (!existsSync(URL_FILE)) return '';
  return readFileSync(URL_FILE, 'utf8').split(/\r?\n/)[0].trim();
}

export function readApiUrl(env = process.env) {
  const value = (env.VITE_API_URL || env.TAHTA_API_URL || fromFile()).trim().replace(/\/+$/, '');
  if (!value) return '';
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}
