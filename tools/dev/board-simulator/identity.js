import { join } from 'node:path';
import { generateKeyPair } from '@tahta/protocol/keys.js';
import { readJson, removeFile, writeJson } from './store.js';

export function createIdentityStore(directory) {
  const file = join(directory, 'identity.json');
  const revocationFile = join(directory, 'revocations.json');

  return {
    load: () => readJson(file, null),
    save: (identity) => writeJson(file, identity),
    createKeys() {
      const identity = generateKeyPair();
      writeJson(file, identity);
      return identity;
    },
    clear() {
      removeFile(file);
      removeFile(revocationFile);
    },
    loadRevoked: () => new Set(readJson(revocationFile, [])),
    saveRevoked: (jtis) => writeJson(revocationFile, [...jtis]),
  };
}
