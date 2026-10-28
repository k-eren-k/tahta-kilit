import { randomUUID } from 'node:crypto';
import { AUDIT_RETENTION_SECONDS } from './db/collections.js';

export async function writeAudit(db, nowMs, { actor, action, boardId = null, method = null, meta = {} }) {
  await db.audit.insert({
    id: randomUUID(),
    at: nowMs,
    actor,
    action,
    boardId,
    method,
    meta,
    expireAt: new Date(nowMs + AUDIT_RETENTION_SECONDS * 1000),
  });
}
