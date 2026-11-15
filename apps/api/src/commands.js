import { randomUUID } from 'node:crypto';
import { encodeToken } from '@tahta/protocol/token.js';
import { activeSigningKey } from './seed.js';

export const COMMAND_LIFETIME_SECONDS = 120;
export const OFFLINE_AFTER_MS = 150_000;
const COMMAND_RETENTION_MS = 60 * 60 * 1000;

const sleepers = new Map();

export function waitForWake(boardId, ms) {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      sleepers.get(boardId)?.delete(finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    if (!sleepers.has(boardId)) sleepers.set(boardId, new Set());
    sleepers.get(boardId).add(finish);
  });
}

export function wake(boardId) {
  for (const finish of [...(sleepers.get(boardId) || [])]) finish();
}

export function boardStatus(board, nowMs) {
  if (!board.lastSeenAt || nowMs - board.lastSeenAt > OFFLINE_AFTER_MS) return 'offline';
  return board.state === 'unlocked' ? 'unlocked' : 'locked';
}

export function describeBoard(board, nowMs) {
  return {
    id: board.id,
    className: board.className,
    status: boardStatus(board, nowMs),
    lastSeenAt: board.lastSeenAt,
    unlockedUntil: boardStatus(board, nowMs) === 'unlocked' ? board.unlockedUntil || null : null,
    createdAt: board.createdAt,
  };
}

function buildPayload({ type, board, subject, key, nowMs }) {
  const issuedAt = Math.floor(nowMs / 1000);
  const payload = {
    v: 1,
    typ: type,
    jti: randomUUID(),
    skid: key.skid,
    bid: board.id,
    sub: subject,
    src: 'phone',
    iat: issuedAt,
    exp: issuedAt + COMMAND_LIFETIME_SECONDS,
  };
  return payload;
}

export function signCommand({ school }, { board, type, subject, nowMs }) {
  const key = activeSigningKey(school);
  return encodeToken(buildPayload({ type, board, subject, key, nowMs }), key.privateKey);
}

export async function queueCommand(ctx, { board, type, subject, createdBy, meta = null }) {
  const { db, now } = ctx;
  const nowMs = now();
  const token = signCommand(ctx, { board, type, subject, nowMs });
  const id = randomUUID();
  const command = {
    id,
    boardId: board.id,
    type,
    token,
    meta,
    createdBy,
    createdAt: nowMs,
    deliveredAt: null,
    ackedAt: null,
    expireAt: new Date(nowMs + COMMAND_RETENTION_MS),
  };
  await Promise.all([
    db.commands.delete({ id: { $ne: id }, $or: [{ createdAt: { $lt: nowMs - COMMAND_RETENTION_MS } }, { boardId: board.id, deliveredAt: null }] }),
    db.commands.insert(command),
  ]);
  wake(board.id);
  return command;
}

export async function takeNextCommand({ db, now }, boardId) {
  const nowMs = now();
  const filter = { boardId, deliveredAt: null, createdAt: { $gt: nowMs - COMMAND_LIFETIME_SECONDS * 1000 } };
  const next = await db.commands.findOneAndUpdate(filter, { $set: { deliveredAt: nowMs } }, { sort: { createdAt: 1 } });
  return next ? { id: next.id, type: next.type, token: next.token } : null;
}
