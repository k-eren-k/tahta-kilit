import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { generateKeyPair } from '@tahta/protocol/keys.js';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomText(length) {
  const bytes = randomBytes(length);
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

export function createState() {
  return {
    projectName: `tahta-kilit-${randomBytes(3).toString('hex')}`,
    adminPass: randomText(14),
    schoolPrivateKey: generateKeyPair().privateKey,
    accessTokenSecret: randomBytes(32).toString('base64url'),
    mongoUri: '',
  };
}

export function loadState(file) {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

export function homeStateFile(home = homedir()) {
  return join(home, '.tahtakilit', 'kurulum.json');
}

export function saveState(file, state) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
}

export function projectUrl(state) {
  return `https://${state.projectName}.vercel.app`;
}

export function mongoUriProblem(value) {
  const text = String(value || '').trim();
  if (!/^mongodb(\+srv)?:\/\//.test(text)) return 'Adres mongodb+srv:// ile başlamalı.';
  if (/[<>]/.test(text) || text.includes('...')) return 'Adreste <db_password> gibi doldurulmamış bir yer var; gerçek parolayı yazın.';
  return '';
}
