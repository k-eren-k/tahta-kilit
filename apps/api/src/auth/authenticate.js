import { ApiError } from '../http.js';
import { DuplicateKeyError } from '../db/errors.js';
import { readAccessToken } from './security.js';
import { verifyRequestSignature } from '@tahta/protocol/request-signing.js';

const NONCE_LIFETIME_MS = 240_000;
const MAX_SKEW_SECONDS = 180;
const PASSWORD_CHANGE_PATH = '/v1/auth/change-password';
const NONCE_CLEANUP_CHANCE = 0.02;

async function findUser(db, payload) {
  const collection = payload.role === 'admin' ? db.admins : db.teachers;
  const record = await collection.findOne({ id: payload.sub });
  if (!record || record.disabled) return null;
  return { id: record.id, role: payload.role, record };
}

async function authenticateUser(ctx, expectedRole) {
  const header = ctx.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token ? readAccessToken(ctx.school.secret, token, Math.floor(ctx.now() / 1000)) : null;
  const user = payload ? await findUser(ctx.db, payload) : null;
  if (!user) throw new ApiError(401, 'unauthorized');
  if (expectedRole && user.role !== expectedRole) throw new ApiError(403, 'forbidden');
  if (user.record.mustChangePassword && ctx.path !== PASSWORD_CHANGE_PATH) throw new ApiError(403, 'password_change_required');
  ctx.user = user;
}

async function rememberNonce(ctx, board) {
  const nowMs = ctx.now();
  if (Math.random() < NONCE_CLEANUP_CHANCE) await ctx.db.nonces.delete({ expiresAt: { $lte: nowMs } });
  const entry = { key: `${board.id}:${ctx.headers['x-nonce']}`, expiresAt: nowMs + NONCE_LIFETIME_MS, expireAt: new Date(nowMs + NONCE_LIFETIME_MS) };
  try {
    await ctx.db.nonces.insert(entry);
  } catch (error) {
    if (error instanceof DuplicateKeyError) throw new ApiError(401, 'replay');
    throw error;
  }
}

async function authenticateBoard(ctx) {
  const boardId = ctx.headers['x-board-id'];
  if (!boardId) throw new ApiError(401, 'unauthorized');
  const board = await ctx.db.boards.findOne({ id: boardId });
  if (!board) throw new ApiError(410, 'board_gone');
  await authenticateBoardKey(ctx, board);
  ctx.board = board;
}

export async function authenticateBoardKey(ctx, board) {
  const signed = verifyRequestSignature({
    method: ctx.method,
    path: ctx.path,
    body: ctx.rawBody,
    headers: ctx.headers,
    publicKey: board.publicKey,
  });
  if (!signed) throw new ApiError(401, 'bad_signature');
  const skew = Math.abs(Math.floor(ctx.now() / 1000) - Number(ctx.headers['x-timestamp']));
  if (!(skew <= MAX_SKEW_SECONDS)) throw new ApiError(401, 'clock_skew', { serverTime: ctx.now() });
  await rememberNonce(ctx, board);
}

export async function authenticate(ctx, level) {
  if (level === 'public') return;
  if (level === 'board') return authenticateBoard(ctx);
  if (level === 'user') return authenticateUser(ctx, null);
  return authenticateUser(ctx, level);
}
