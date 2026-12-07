import { createHash, randomUUID } from 'node:crypto';
import { AUDIT_RETENTION_SECONDS } from './db/collections.js';
import { DuplicateKeyError } from './db/errors.js';

export async function writeAudit(db, nowMs, { actor, action, boardId = null, method = null, meta = {}, eventId }) {
  const stable = eventId || meta.commandId;
  const id = stable ? createHash('sha256').update(JSON.stringify([actor, boardId, action, stable])).digest('hex') : randomUUID();
  try {
    await db.audit.insert({
      id, at: nowMs, actor, action, boardId, method, meta,
      expireAt: new Date(nowMs + AUDIT_RETENTION_SECONDS * 1000),
    });
  } catch (error) {
    if (!stable || !(error instanceof DuplicateKeyError)) throw error;
  }
}
