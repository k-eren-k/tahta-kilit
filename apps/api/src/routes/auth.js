import { createHmac, randomUUID } from 'node:crypto';
import { ApiError } from '../http.js';
import { assertNotBlocked, clearFailures, recordFailure } from '../auth/rate-limit.js';
import {
  REFRESH_LIFETIME_MS,
  hashPassword,
  hashRefreshToken,
  issueAccessToken,
  newRefreshToken,
  verifyPassword,
} from '../auth/security.js';
import { writeAudit } from '../audit.js';
import { password, text } from '../validate.js';

function collectionFor(db, role) {
  return role === 'admin' ? db.admins : db.teachers;
}

function roleOf(value) {
  if (value !== 'admin' && value !== 'teacher') throw new ApiError(400, 'validation');
  return value;
}

function summarize(user) {
  return { id: user.id, fullName: user.fullName, username: user.username };
}

async function openSession(ctx, user, role) {
  const nowMs = ctx.now();
  const refresh = newRefreshToken();
  const expiresAt = nowMs + REFRESH_LIFETIME_MS;
  await ctx.db.refreshTokens.insert({
    id: randomUUID(),
    userId: user.id,
    role,
    tokenHash: refresh.hash,
    expiresAt,
    expireAt: new Date(expiresAt),
    replacedBy: null,
  });
  return sessionResponse(ctx, user, role, refresh.token, nowMs);
}

function sessionResponse(ctx, user, role, token, nowMs) {
  return {
    accessToken: issueAccessToken(ctx.school.secret, { sub: user.id, role }, Math.floor(nowMs / 1000)),
    refreshToken: token,
    role,
    user: summarize(user),
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

async function login(ctx) {
  const role = roleOf(ctx.body.role);
  const name = text(ctx.body.username, { max: 60 }).toLowerCase();
  const secret = typeof ctx.body.password === 'string' ? ctx.body.password : '';
  const limitKey = `${ctx.ip}|${role}|${name}`;
  await assertNotBlocked(ctx.db, limitKey, ctx.now());
  const user = await collectionFor(ctx.db, role).findOne({ username: name });
  const valid = user && !user.disabled && verifyPassword(secret, user.passwordHash);
  if (!valid) {
    await recordFailure(ctx.db, limitKey, ctx.now());
    await writeAudit(ctx.db, ctx.now(), { actor: `${role}:${name}`, action: 'login_failed', meta: { ip: ctx.ip } });
    throw new ApiError(401, 'invalid_credentials');
  }
  await clearFailures(ctx.db, limitKey);
  await writeAudit(ctx.db, ctx.now(), { actor: `${role}:${user.id}`, action: 'login' });
  return openSession(ctx, user, role);
}

async function refresh(ctx) {
  const presented = text(ctx.body.refreshToken, { max: 200 });
  const tokenHash = hashRefreshToken(presented);
  const nowMs = ctx.now();
  const token = ctx.operationId
    ? createHmac('sha256', ctx.school.secret).update(JSON.stringify(['refresh', presented, ctx.operationId])).digest('base64url')
    : newRefreshToken().token;
  const nextHash = hashRefreshToken(token);
  const current = await ctx.db.refreshTokens.findOne({ tokenHash, replacedBy: null, expiresAt: { $gt: nowMs } });
  if (current) {
    const user = await collectionFor(ctx.db, current.role).findOne({ id: current.userId });
    if (!user || user.disabled) throw new ApiError(401, 'unauthorized');
    const expiresAt = nowMs + REFRESH_LIFETIME_MS;
    const rotated = await ctx.db.refreshTokens.findOneAndUpdate({ id: current.id, tokenHash, replacedBy: null }, {
      $set: { tokenHash: nextHash, previousTokenHashes: [tokenHash, ...(current.previousTokenHashes || [])].slice(0, 8),
        rotationId: ctx.operationId || null, expiresAt, expireAt: new Date(expiresAt) },
    });
    if (rotated) return sessionResponse(ctx, user, current.role, token, nowMs);
  }
  const reused = await ctx.db.refreshTokens.findOne({ previousTokenHashes: tokenHash, expiresAt: { $gt: nowMs } });
  if (ctx.operationId && reused?.rotationId === ctx.operationId && reused.tokenHash === nextHash) {
    const user = await collectionFor(ctx.db, reused.role).findOne({ id: reused.userId });
    if (user && !user.disabled) return sessionResponse(ctx, user, reused.role, token, nowMs);
  }
  if (reused) {
    await ctx.db.refreshTokens.delete({ id: reused.id });
    ctx.log('refresh_reuse', { status: 'session_revoked' });
  }
  throw new ApiError(401, 'unauthorized');
}

async function logout(ctx) {
  const presented = typeof ctx.body.refreshToken === 'string' ? ctx.body.refreshToken : '';
  await ctx.db.refreshTokens.delete({ tokenHash: hashRefreshToken(presented) });
  return { ok: true };
}

async function changePassword(ctx) {
  const { record, role } = ctx.user;
  if (!verifyPassword(String(ctx.body.currentPassword || ''), record.passwordHash)) throw new ApiError(401, 'invalid_credentials');
  const passwordHash = hashPassword(password(ctx.body.newPassword));
  await collectionFor(ctx.db, role).update({ id: record.id }, { $set: { passwordHash, mustChangePassword: false } });
  await ctx.db.refreshTokens.delete({ userId: record.id });
  await writeAudit(ctx.db, ctx.now(), { actor: `${role}:${record.id}`, action: 'password_changed' });
  return openSession(ctx, { ...record, mustChangePassword: false }, role);
}

export function register(router) {
  router.add('POST', '/v1/auth/login', login, { auth: 'public' });
  router.add('POST', '/v1/auth/refresh', refresh, { auth: 'public' });
  router.add('POST', '/v1/auth/logout', logout, { auth: 'public' });
  router.add('POST', '/v1/auth/change-password', changePassword, { auth: 'user' });
}
