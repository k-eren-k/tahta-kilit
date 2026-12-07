import { randomUUID } from 'node:crypto';
import { ApiError } from '../http.js';
import { isValidPublicKey } from '@tahta/protocol/keys.js';
import { pairingCode } from '../auth/security.js';
import { text } from '../validate.js';
import { publicSigningKeys } from '../seed.js';
import { loadSettings } from '../settings-store.js';
import { authenticateBoardKey } from '../auth/authenticate.js';

const PAIRING_LIFETIME_MS = 10 * 60 * 1000;
const MAX_PENDING = 200;
const CODE_ATTEMPTS = 20;

export async function boardConfig(ctx, board) {
  const settings = await loadSettings(ctx.db, ctx.school.id);
  return {
    className: board.className,
    schoolHours: settings.schoolHours,
    autoLockAt: settings.autoLockAt,
    signingKeys: publicSigningKeys(ctx.school),
    update: settings.boardUpdate || null,
  };
}

async function freshCode(db, nowMs) {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const code = pairingCode();
    if ((await db.pairings.count({ code, status: 'pending', expiresAt: { $gt: nowMs } })) === 0) return code;
  }
  throw new ApiError(429, 'too_many_attempts');
}

async function start(ctx) {
  const publicKey = text(ctx.body.publicKey, { min: 20, max: 200 });
  if (!isValidPublicKey(publicKey)) throw new ApiError(400, 'validation');
  const hostname = text(ctx.body.hostname || 'tahta', { min: 1, max: 80 });
  if (await ctx.db.boards.findOne({ publicKey })) throw new ApiError(409, 'conflict');
  const nowMs = ctx.now();
  await ctx.db.pairings.delete({ expiresAt: { $lt: nowMs - PAIRING_LIFETIME_MS } });
  if ((await ctx.db.pairings.count({ status: 'pending', expiresAt: { $gt: nowMs } })) >= MAX_PENDING) throw new ApiError(429, 'too_many_attempts');
  const pairing = {
    id: randomUUID(),
    boardPublicKey: publicKey,
    code: await freshCode(ctx.db, nowMs),
    hostname,
    status: 'pending',
    boardId: null,
    createdAt: nowMs,
    expiresAt: nowMs + PAIRING_LIFETIME_MS,
    expireAt: new Date(nowMs + 2 * PAIRING_LIFETIME_MS),
  };
  await ctx.db.pairings.insert(pairing);
  return { pairingId: pairing.id, code: pairing.code, expiresAt: pairing.expiresAt, serverTime: nowMs };
}

async function status(ctx) {
  const pairing = await ctx.db.pairings.findOne({ id: ctx.params.id });
  if (!pairing) throw new ApiError(404, 'not_found');
  if (pairing.status === 'approved') {
    const board = await ctx.db.boards.findOne({ id: pairing.boardId });
    if (!board) throw new ApiError(404, 'not_found');
    return { status: 'approved', boardId: board.id, className: board.className, config: await boardConfig(ctx, board) };
  }
  if (ctx.now() >= pairing.expiresAt) return { status: 'expired' };
  return { status: 'pending' };
}

async function recover(ctx) {
  const publicKey = text(ctx.body.publicKey, { min: 20, max: 200 });
  const board = await ctx.db.boards.findOne({ publicKey });
  if (!board) throw new ApiError(404, 'not_found');
  await authenticateBoardKey(ctx, board);
  ctx.log('pairing_recovered', { boardId: board.id });
  return { status: 'approved', boardId: board.id, className: board.className, config: await boardConfig(ctx, board) };
}

export function register(router) {
  router.add('POST', '/v1/pairing/start', start, { auth: 'public' });
  router.add('POST', '/v1/pairing/recover', recover, { auth: 'public' });
  router.add('GET', '/v1/pairing/:id/status', status, { auth: 'public' });
}
