import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { KEY_ALIAS, SECRET_NAMES, generatePassword, missingSecrets, secretValues } from '../../../tools/android-key/index.js';
import { createKeystore, findOpenssl, gitRootFromExecPath, opensslCandidates } from '../../../tools/android-key/openssl.js';

function hasCommand(command, args) {
  return spawnSync(command, args, { encoding: 'utf8' }).status === 0;
}

describe('Android imza anahtarı aracı', () => {
  it('Git klasörünü exec-path içinden bulur', () => {
    assert.equal(gitRootFromExecPath('C:/Program Files/Git/mingw64/libexec/git-core'), 'C:\\Program Files\\Git');
    assert.equal(gitRootFromExecPath('/usr/lib/git-core'), '');
    assert.equal(gitRootFromExecPath(''), '');
  });

  it('OpenSSL adaylarında önce PATH sonra Git klasörleri gelir', () => {
    const candidates = opensslCandidates('C:/Program Files/Git/mingw64/libexec/git-core');
    assert.equal(candidates[0], 'openssl');
    assert.ok(candidates.some((entry) => entry.includes('Git') && entry.endsWith('openssl.exe')));
    assert.ok(opensslCandidates('').length >= 4);
  });

  it('eksik gizli anahtarları ve değerleri doğru hesaplar', () => {
    assert.deepEqual(missingSecrets([]), SECRET_NAMES);
    assert.deepEqual(missingSecrets(SECRET_NAMES), []);
    assert.deepEqual(missingSecrets(['ANDROID_KEY_ALIAS', 'BASKA']), ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_PASSWORD']);
    const values = secretValues({ keystore: Buffer.from('abc'), password: 'parola' });
    assert.deepEqual(Object.keys(values).sort(), [...SECRET_NAMES].sort());
    assert.equal(Buffer.from(values.ANDROID_KEYSTORE_BASE64, 'base64').toString(), 'abc');
    assert.equal(values.ANDROID_KEY_ALIAS, KEY_ALIAS);
    assert.equal(values.ANDROID_KEY_PASSWORD, values.ANDROID_KEYSTORE_PASSWORD);
    assert.notEqual(generatePassword(), generatePassword());
  });

  it('gerçek bir PKCS12 anahtar deposu üretir ve Java açabilir', (context) => {
    const opensslPath = findOpenssl();
    if (!opensslPath || !hasCommand('keytool', ['-help'])) return context.skip('openssl veya keytool yok');
    const directory = mkdtempSync(join(tmpdir(), 'anahtar-test-'));
    try {
      const password = generatePassword();
      const made = createKeystore({ opensslPath, directory, alias: KEY_ALIAS, password });
      assert.equal(made.ok, true, made.output);
      const listed = spawnSync('keytool', ['-list', '-keystore', made.file, '-storetype', 'PKCS12', '-storepass', password], { encoding: 'utf8' });
      assert.equal(listed.status, 0, listed.stdout + listed.stderr);
      assert.match(listed.stdout, new RegExp(KEY_ALIAS));
      assert.match(listed.stdout, /PrivateKeyEntry/);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
