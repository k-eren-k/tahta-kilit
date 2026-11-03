import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createKeystore, findOpenssl } from './openssl.js';

export const KEY_ALIAS = 'tahtakilit';
export const SECRET_NAMES = ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];

export function generatePassword() {
  return randomBytes(16).toString('hex');
}

export function secretValues({ keystore, password }) {
  return {
    ANDROID_KEYSTORE_BASE64: Buffer.from(keystore).toString('base64'),
    ANDROID_KEYSTORE_PASSWORD: password,
    ANDROID_KEY_ALIAS: KEY_ALIAS,
    ANDROID_KEY_PASSWORD: password,
  };
}

export function missingSecrets(existingNames) {
  const present = new Set(existingNames);
  return SECRET_NAMES.filter((name) => !present.has(name));
}

function backupFolder(home = homedir()) {
  return join(home, '.tahtakilit', 'android');
}

export function readBackup(home = homedir()) {
  const folder = backupFolder(home);
  const keystoreFile = join(folder, 'release.p12');
  const passwordFile = join(folder, 'parola.txt');
  if (!existsSync(keystoreFile) || !existsSync(passwordFile)) return null;
  return { keystore: readFileSync(keystoreFile), password: readFileSync(passwordFile, 'utf8').trim() };
}

function writeBackup(file, password, home = homedir()) {
  const folder = backupFolder(home);
  mkdirSync(folder, { recursive: true });
  copyFileSync(file, join(folder, 'release.p12'));
  writeFileSync(join(folder, 'parola.txt'), `${password}\n`);
}

function listSecretNames() {
  const result = spawnSync('gh', ['secret', 'list', '--json', 'name', '--jq', '.[].name'], { encoding: 'utf8' });
  if (result.status !== 0) return null;
  return result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function setSecret(name, value) {
  return spawnSync('gh', ['secret', 'set', name], { input: value, encoding: 'utf8' }).status === 0;
}

function generate() {
  const opensslPath = findOpenssl();
  if (!opensslPath) return { error: 'OpenSSL bulunamadi. Git for Windows kurulu olmali.' };
  const directory = mkdtempSync(join(tmpdir(), 'tahta-anahtar-'));
  try {
    const password = generatePassword();
    const made = createKeystore({ opensslPath, directory, alias: KEY_ALIAS, password });
    if (!made.ok) return { error: made.output };
    writeBackup(made.file, password);
    return { keystore: readFileSync(made.file), password };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function pushSecrets(values, names) {
  const failed = names.filter((name) => !setSecret(name, values[name]));
  return failed.length === 0;
}

function main() {
  const existing = listSecretNames();
  if (existing === null) {
    console.log('GitHub gizli anahtar listesi okunamadi. APK test anahtariyla imzalanacak, telefonda guncelleme yerine silip yeniden kurmak gerekir.');
    return 0;
  }
  const missing = missingSecrets(existing);
  if (missing.length === 0) {
    console.log('Android imza anahtari hazir.');
    return 0;
  }
  const material = readBackup() || generate();
  if (material.error) {
    console.log(`Android imza anahtari olusturulamadi: ${material.error}`);
    console.log('APK test anahtariyla imzalanacak, telefonda guncelleme yerine silip yeniden kurmak gerekir.');
    return 0;
  }
  if (!pushSecrets(secretValues(material), SECRET_NAMES)) {
    console.log('Android imza anahtari GitHub a yuklenemedi. APK test anahtariyla imzalanacak.');
    return 0;
  }
  console.log(`Android imza anahtari olusturuldu. Yedegi: ${backupFolder()}`);
  console.log('Bu klasoru saklayin. Kaybolursa telefondaki uygulamalari silip yeniden kurmak gerekir.');
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
