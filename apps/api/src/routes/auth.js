import { randomUUID } from 'node:crypto';
import { ApiError } from '../http.js';
import { assertNotBlocked, clearFailures, recordFailure } from '../rate-limit.js';
import {
  REFRESH_LIFETIME_MS,
  hashPassword,
  hashRefreshToken,
  issueAccessToken,
  newRefreshToken,
  verifyPassword,
} from '../security.js';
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
  return {
    accessToken: issueAccessToken(ctx.school.secret, { sub: user.id, role }, Math.floor(nowMs / 1000)),
    refreshToken: refresh.token,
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
  const claimed = await ctx.db.refreshTokens.findOneAndUpdate(
    { tokenHash, replacedBy: null, expiresAt: { $gt: nowMs } },
    { $set: { replacedBy: 'rotated' } },
  );
  if (!claimed) {
    const reused = await ctx.db.refreshTokens.findOne({ tokenHash });
    if (reused) await ctx.db.refreshTokens.delete({ userId: reused.userId });
    throw new ApiError(401, 'unauthorized');
  }
  const user = await collectionFor(ctx.db, claimed.role).findOne({ id: claimed.userId });
  if (!user || user.disabled) throw new ApiError(401, 'unauthorized');
  return openSession(ctx, user, claimed.role);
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
