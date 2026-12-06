import { createHash, randomUUID } from 'node:crypto';
import { encodeToken } from '@tahta/protocol/token.js';
import { DuplicateKeyError } from '../db/errors.js';
import { ApiError } from '../http.js';
import { activeSigningKey } from '../seed.js';

export const COMMAND_LIFETIME_SECONDS = 120;
export const OFFLINE_AFTER_MS = 150_000;
const COMMAND_RETENTION_MS = 60 * 60 * 1000;
const CONTROL = ['lock', 'unlock'];
const MAINTENANCE = ['update', 'uninstall'];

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
    version: board.version || null,
    updateStage: board.updateStage || null,
    screen: board.screen || null,
    unlockedUntil: boardStatus(board, nowMs) === 'unlocked' ? board.unlockedUntil || null : null,
    createdAt: board.createdAt,
  };
}

function buildPayload({ type, board, subject, key, nowMs, meta }) {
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
  if (type === 'update' && meta) payload.updateHash = updateHash(meta);
  return payload;
}

function updateHash(meta) {
  return createHash('sha256').update(JSON.stringify([meta.version, meta.windowsUrl, meta.linuxUrl, meta.sha256Windows, meta.sha256Linux])).digest('hex');
}

export function signCommand({ school }, { board, type, subject, nowMs, meta }) {
  const key = activeSigningKey(school);
  return encodeToken(buildPayload({ type, board, subject, key, nowMs, meta }), key.privateKey);
}

export async function queueCommand(ctx, { board, type, subject, createdBy, meta = null }) {
  const { db, now } = ctx;
  const nowMs = now();
  const id = ctx.operationId
    ? createHash('sha256').update(JSON.stringify([createdBy, board.id, type, ctx.operationId])).digest('hex')
    : randomUUID();
  if (ctx.operationId) {
    const existing = await db.commands.findOne({ id });
    if (existing) return existing;
  }
  const ordered = await db.boards.findOneAndUpdate({ id: board.id }, { $inc: { commandSequence: 1 } });
  if (!ordered) throw new ApiError(404, 'not_found');
  const token = signCommand(ctx, { board, type, subject, nowMs, meta });
  const command = {
    id,
    boardId: board.id,
    type,
    token,
    meta,
    createdBy,
    sequence: ordered.commandSequence,
    operationId: ctx.operationId || null,
    requestId: ctx.requestId || null,
    createdAt: nowMs,
    deliveredAt: null,
    ackedAt: null,
    expireAt: new Date(nowMs + COMMAND_RETENTION_MS),
  };
  try {
    await db.commands.insert(command);
  } catch (error) {
    if (!(error instanceof DuplicateKeyError) || !ctx.operationId) throw error;
    const existing = await db.commands.findOne({ id });
    if (!existing) throw error;
    return existing;
  }
  ctx.log?.('command_queued', { commandId: id, boardId: board.id });
  wake(board.id);
  return command;
}

function latestCommand(db, boardId, types) {
  return db.commands.findOne({ boardId, type: { $in: types } }, {
    sort: { sequence: -1, createdAt: -1, id: -1 },
  });
}

export async function nextCommand({ db, now }, boardId) {
  const nowMs = now();
  for (const types of [CONTROL, MAINTENANCE]) {
    const latest = await latestCommand(db, boardId, types);
    if (latest && latest.createdAt + COMMAND_LIFETIME_SECONDS * 1000 > nowMs && !latest.ackedAt && !latest.supersededAt) return latest;
  }
  return null;
}

export async function offerCommand(ctx, command) {
  if (!command) return null;
  const nowMs = ctx.now();
  const latest = await latestCommand(ctx.db, command.boardId, CONTROL.includes(command.type) ? CONTROL : MAINTENANCE);
  if (latest?.id !== command.id || latest.createdAt + COMMAND_LIFETIME_SECONDS * 1000 <= nowMs || latest.ackedAt || latest.supersededAt) return null;
  const offered = await ctx.db.commands.findOneAndUpdate(
    { id: command.id, ackedAt: null, supersededAt: null },
    { $set: { offeredAt: nowMs, deliveredAt: command.deliveredAt ?? nowMs }, $inc: { offers: 1 } },
  );
  if (!offered) return null;
  ctx.log?.('command_offered', { commandId: command.id, boardId: command.boardId, attempts: offered.offers });
  return { id: command.id, type: command.type, token: command.token, meta: command.meta };
}

export async function commandStatus(ctx, boardId) {
  const command = await ctx.db.commands.findOne({ boardId, id: ctx.params.commandId });
  if (!command) throw new ApiError(404, 'not_found');
  const nowMs = ctx.now();
  const latest = await latestCommand(ctx.db, boardId, CONTROL.includes(command.type) ? CONTROL : MAINTENANCE);
  let status = 'queued';
  if (command.ackedAt) status = command.ackStatus || (command.accepted === false ? 'rejected' : 'applied');
  else if (command.supersededAt || (latest && latest.id !== command.id)) status = 'superseded';
  else if (nowMs >= command.createdAt + COMMAND_LIFETIME_SECONDS * 1000) status = 'expired';
  else if (command.offeredAt || command.deliveredAt) status = 'offered';
  return { commandId: command.id, status, reason: command.ackReason || null, stage: command.updateStage || null, queuedAt: command.createdAt,
    offeredAt: command.offeredAt || command.deliveredAt, ackedAt: command.ackedAt };
}
