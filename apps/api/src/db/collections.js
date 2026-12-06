export const COLLECTIONS = {
  schools: 'schools',
  settings: 'settings',
  admins: 'admins',
  teachers: 'teachers',
  boards: 'boards',
  pairings: 'pairing_sessions',
  commands: 'commands',
  usbKeys: 'usb_keys',
  refreshTokens: 'refresh_tokens',
  audit: 'audit_logs',
  rateLimits: 'rate_limits',
  nonces: 'nonces',
};

const DAY_SECONDS = 24 * 60 * 60;

export const INDEXES = [
  { collection: COLLECTIONS.admins, keys: { username: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.admins, keys: { id: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.teachers, keys: { username: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.teachers, keys: { id: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.boards, keys: { id: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.boards, keys: { publicKey: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.pairings, keys: { id: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.pairings, keys: { expireAt: 1 }, options: { expireAfterSeconds: 0 }, ttl: true },
  { collection: COLLECTIONS.commands, keys: { id: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.commands, keys: { boardId: 1, deliveredAt: 1 } },
  { collection: COLLECTIONS.commands, keys: { boardId: 1, type: 1, sequence: -1, createdAt: -1 } },
  { collection: COLLECTIONS.commands, keys: { expireAt: 1 }, options: { expireAfterSeconds: 0 }, ttl: true },
  { collection: COLLECTIONS.usbKeys, keys: { jti: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.refreshTokens, keys: { tokenHash: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.refreshTokens, keys: { userId: 1 } },
  { collection: COLLECTIONS.refreshTokens, keys: { previousTokenHashes: 1 } },
  { collection: COLLECTIONS.refreshTokens, keys: { expireAt: 1 }, options: { expireAfterSeconds: 0 }, ttl: true },
  { collection: COLLECTIONS.audit, keys: { at: -1 } },
  { collection: COLLECTIONS.audit, keys: { id: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.audit, keys: { expireAt: 1 }, options: { expireAfterSeconds: 0 }, ttl: true },
  { collection: COLLECTIONS.rateLimits, keys: { key: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.rateLimits, keys: { expireAt: 1 }, options: { expireAfterSeconds: 0 }, ttl: true },
  { collection: COLLECTIONS.nonces, keys: { key: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.nonces, keys: { expireAt: 1 }, options: { expireAfterSeconds: 0 }, ttl: true },
];

export const AUDIT_RETENTION_SECONDS = 180 * DAY_SECONDS;
