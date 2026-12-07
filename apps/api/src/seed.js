import { randomBytes, randomUUID } from 'node:crypto';
import { generateKeyPair, publicKeyOf } from '@tahta/protocol/keys.js';
import { DuplicateKeyError } from './db/errors.js';
import { hashPassword, temporaryPassword } from './auth/security.js';
import { defaults } from './i18n/tr.js';
import { defaultSettings } from './settings-store.js';

const SIGNING_KEY_ID = 'sk1';

function requireSecrets(config) {
  if (!config.production) return;
  if (!config.schoolPrivateKey || !config.accessTokenSecret) throw new Error('SCHOOL_PRIVATE_KEY ve ACCESS_TOKEN_SECRET tanımlanmalı');
}

async function createSchool(db, config) {
  const generated = config.schoolPrivateKey ? null : generateKeyPair();
  const key = { skid: SIGNING_KEY_ID, publicKey: config.schoolPrivateKey ? publicKeyOf(config.schoolPrivateKey) : generated.publicKey, active: true };
  if (generated) key.privateKey = generated.privateKey;
  const school = { id: randomUUID(), name: defaults.schoolName, signingKeys: [key] };
  if (!config.accessTokenSecret) school.secret = randomBytes(32).toString('base64');
  try {
    await db.schools.insert(school);
  } catch (error) {
    if (!(error instanceof DuplicateKeyError)) throw error;
  }
  return school;
}

function resolveSchool(document, config) {
  const signingKeys = document.signingKeys.map((key) => {
    const privateKey = key.skid === SIGNING_KEY_ID && config.schoolPrivateKey ? config.schoolPrivateKey : key.privateKey;
    const publicKey = privateKey ? publicKeyOf(privateKey) : key.publicKey;
    return { skid: key.skid, publicKey, privateKey, active: key.active };
  });
  return { id: document.id, name: document.name, secret: config.accessTokenSecret || document.secret, signingKeys };
}

async function ensureAdmin(db, school, config) {
  if (await db.admins.findOne({})) return null;
  const plain = config.adminPass || temporaryPassword();
  const admin = {
    id: randomUUID(),
    schoolId: school.id,
    fullName: defaults.adminName,
    username: config.adminUser,
    passwordHash: hashPassword(plain),
    disabled: false,
    mustChangePassword: !config.adminPass,
  };
  try {
    await db.admins.insert(admin);
  } catch (error) {
    if (error instanceof DuplicateKeyError) return null;
    throw error;
  }
  return config.adminPass ? null : plain;
}

async function ensureSettings(db, school) {
  if (await db.settings.findOne({ schoolId: school.id })) return;
  await db.settings.insert({ schoolId: school.id, ...defaultSettings() });
}

export async function ensureSeed(db, config) {
  requireSecrets(config);
  const existing = await db.schools.findOne({});
  const document = existing || (await createSchool(db, config));
  const school = resolveSchool(document, config);
  const [, generatedPassword] = await Promise.all([ensureSettings(db, school), ensureAdmin(db, school, config)]);
  return { school, generatedPassword };
}

export function activeSigningKey(school) {
  return school.signingKeys.find((key) => key.active);
}

export function publicSigningKeys(school) {
  return school.signingKeys.map(({ skid, publicKey }) => ({ skid, publicKey }));
}
