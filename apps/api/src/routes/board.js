import { ApiError } from '../http.js';
import { takeNextCommand } from '../commands.js';
import { writeAudit } from '../audit.js';
import { boardConfig } from './pairing.js';
import { text } from '../validate.js';

const MAX_EVENTS = 100;
const MAX_UNLOCK_REPORT_MS = 24 * 60 * 60 * 1000;

async function revokedList(ctx) {
  const keys = await ctx.db.usbKeys.find({ revokedAt: { $ne: null }, validUntil: { $gt: ctx.now() } });
  return keys.map((key) => key.jti);
}

function reportedExpiry(ctx) {
  const value = Number(ctx.body.unlockedUntil);
  const nowMs = ctx.now();
  return Number.isFinite(value) && value > nowMs && value < nowMs + MAX_UNLOCK_REPORT_MS ? value : null;
}

async function poll(ctx) {
  const reported = ctx.body.state === 'unlocked' ? 'unlocked' : 'locked';
  const unlockedUntil = reported === 'unlocked' ? reportedExpiry(ctx) : null;
  await ctx.db.boards.update({ id: ctx.board.id }, { $set: { lastSeenAt: ctx.now(), state: reported, unlockedUntil } });
  return {
    serverTime: ctx.now(),
    command: await takeNextCommand(ctx, ctx.board.id),
    revokedJtis: await revokedList(ctx),
    config: await boardConfig(ctx, ctx.board),
  };
}

async function acknowledge(ctx) {
  const commandId = text(ctx.body.commandId, { min: 1, max: 80 });
  const command = await ctx.db.commands.findOne({ id: commandId, boardId: ctx.board.id });
  if (!command) throw new ApiError(404, 'not_found');
  await ctx.db.commands.update({ id: command.id }, { $set: { ackedAt: ctx.now() } });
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
  for (const event of list) {
    await writeAudit(ctx.db, ctx.now(), {
      actor: `board:${ctx.board.id}`,
      action: String(event.action || 'event').slice(0, 60),
      boardId: ctx.board.id,
      method: 'usb',
      meta: { at: Number(event.at) || null, jti: String(event.jti || '').slice(0, 80), reason: String(event.reason || '').slice(0, 80) },
    });
  }
  return { accepted: list.length };
}

export function register(router) {
  router.add('POST', '/v1/board/poll', poll, { auth: 'board' });
  router.add('POST', '/v1/board/command-ack', acknowledge, { auth: 'board' });
  router.add('POST', '/v1/board/events', events, { auth: 'board' });
}
