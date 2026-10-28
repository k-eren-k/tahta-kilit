import { generateKeyPairSync, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';

export function generateKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
  };
}

function loadPrivateKey(encoded) {
  return createPrivateKey({ key: Buffer.from(encoded, 'base64'), format: 'der', type: 'pkcs8' });
}

function loadPublicKey(encoded) {
  return createPublicKey({ key: Buffer.from(encoded, 'base64'), format: 'der', type: 'spki' });
}

export function signBytes(bytes, privateKey) {
  return sign(null, bytes, loadPrivateKey(privateKey));
}

export function verifyBytes(bytes, signature, publicKey) {
  try {
    return verify(null, bytes, loadPublicKey(publicKey), signature);
  } catch {
    return false;
  }
}

export function isValidPublicKey(encoded) {
  try {
    const key = loadPublicKey(encoded);
    return key.asymmetricKeyType === 'ed25519';
  } catch {
    return false;
  }
}

export function publicKeyOf(privateKeyEncoded) {
  return createPublicKey(loadPrivateKey(privateKeyEncoded)).export({ type: 'spki', format: 'der' }).toString('base64');
}
