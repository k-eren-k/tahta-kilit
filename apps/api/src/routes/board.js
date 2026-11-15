import { ApiError } from '../http.js';
import { takeNextCommand, waitForWake, wake } from '../commands.js';
import { writeAudit } from '../audit.js';
import { boardConfig } from './pairing.js';
import { text } from '../validate.js';

const MAX_EVENTS = 100;
const MAX_WAIT_MS = 15_000;
const CHECK_EVERY_MS = 600;
const MAX_UNLOCK_REPORT_MS = 24 * 60 * 60 * 1000;
const REVOKED_TTL_MS = 10_000;
const revokedCache = new WeakMap();

export function invalidateRevokedCache(db) {
  if (db) revokedCache.delete(db);
}

async function revokedList(ctx) {
  const nowMs = ctx.now();
  const cached = ctx.db ? revokedCache.get(ctx.db) : null;
  if (cached && nowMs >= cached.at && nowMs - cached.at < REVOKED_TTL_MS) return cached.value;
  const keys = await ctx.db.usbKeys.find({ revokedAt: { $ne: null }, validUntil: { $gt: nowMs } });
  const value = keys.map((key) => key.jti);
  if (ctx.db) revokedCache.set(ctx.db, { at: nowMs, value });
  return value;
}

function reportedExpiry(ctx) {
  const value = Number(ctx.body.unlockedUntil);
  const nowMs = ctx.now();
  return Number.isFinite(value) && value > nowMs && value < nowMs + MAX_UNLOCK_REPORT_MS ? value : null;
}

function requestedWait(ctx) {
  const value = Number(ctx.body.waitMs);
  return Number.isFinite(value) && value > 0 ? Math.min(value, MAX_WAIT_MS) : 0;
}

async function waitForCommand(ctx, waitMs) {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const command = await takeNextCommand(ctx, ctx.board.id);
    if (command || Date.now() + CHECK_EVERY_MS >= deadline) return command;
    await waitForWake(ctx.board.id, CHECK_EVERY_MS);
  }
}

async function poll(ctx) {
  const reported = ctx.body.state === 'unlocked' ? 'unlocked' : 'locked';
  const unlockedUntil = reported === 'unlocked' ? reportedExpiry(ctx) : null;
  if (ctx.board.state === 'unlocked' && reported === 'locked') {
    await ctx.db.commands.delete({ boardId: ctx.board.id, type: 'unlock', deliveredAt: null });
    wake(ctx.board.id);
  }
  await ctx.db.boards.update({ id: ctx.board.id }, { $set: { lastSeenAt: ctx.now(), state: reported, unlockedUntil } });
  const command = await waitForCommand(ctx, requestedWait(ctx));
  if (command) {
    await ctx.db.boards.update({ id: ctx.board.id }, { $set: { lastSeenAt: ctx.now() } });
  }
  const [revokedJtis, config] = await Promise.all([revokedList(ctx), boardConfig(ctx, ctx.board)]);
  return { serverTime: ctx.now(), command, revokedJtis, config };
}

async function applyAcknowledged(ctx, command) {
  if (command.type === 'uninstall') {
    await Promise.all([ctx.db.boards.delete({ id: ctx.board.id }), ctx.db.commands.delete({ boardId: ctx.board.id, id: { $ne: command.id } })]);
    return;
  }
  const unlocking = command.type === 'unlock';
  await ctx.db.boards.update({ id: ctx.board.id }, { $set: { lastSeenAt: ctx.now(), state: unlocking ? 'unlocked' : 'locked', unlockedUntil: null } });
}

async function acknowledge(ctx) {
  const commandId = text(ctx.body.commandId, { min: 1, max: 80 });
  const command = await ctx.db.commands.findOneAndUpdate({ id: commandId, boardId: ctx.board.id }, { $set: { ackedAt: ctx.now() } });
  if (!command) throw new ApiError(404, 'not_found');
  if (ctx.body.ok) await applyAcknowledged(ctx, command);
  const action = ctx.body.ok ? `command_${command.type}_applied` : `command_${command.type}_rejected`;
  await writeAudit(ctx.db, ctx.now(), {
    actor: `board:${ctx.board.id}`,
    action,
    boardId: ctx.board.id,
    method: 'phone',
    meta: { reason: String(ctx.body.reason || '').slice(0, 80) },
  });
  return { ok: true };
}

async function events(ctx) {
  const list = Array.isArray(ctx.body.events) ? ctx.body.events.slice(0, MAX_EVENTS) : [];
  await Promise.all(list.map((event) =>
    writeAudit(ctx.db, ctx.now(), {
      actor: `board:${ctx.board.id}`,
      action: String(event.action || 'event').slice(0, 60),
      boardId: ctx.board.id,
      method: 'usb',
      meta: { at: Number(event.at) || null, jti: String(event.jti || '').slice(0, 80), reason: String(event.reason || '').slice(0, 80) },
    })));
  return { accepted: list.length };
}

export function register(router) {
  router.add('POST', '/v1/board/poll', poll, { auth: 'board' });
  router.add('POST', '/v1/board/command-ack', acknowledge, { auth: 'board' });
  router.add('POST', '/v1/board/events', events, { auth: 'board' });
}
