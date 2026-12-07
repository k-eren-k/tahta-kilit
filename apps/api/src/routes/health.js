import { boardStatus } from '../boards/commands.js';
import { ApiError } from '../http.js';

const STARTED_AT = Date.now();
const PROBE_TIMEOUT_MS = 2000;

async function probe(ctx) {
  const start = Date.now();
  let timeout;
  try {
    await Promise.race([
      ctx.db.ping(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('database_probe_timeout')), PROBE_TIMEOUT_MS); }),
    ]);
    return { ok: true, storage: ctx.db.kind, serverTime: ctx.now(), dbLatencyMs: Math.max(1, Date.now() - start) };
  } catch {
    throw new ApiError(503, 'database_unavailable', { storage: ctx.db.kind });
  } finally {
    clearTimeout(timeout);
  }
}

async function diagnostics(ctx) {
  const ready = await probe(ctx);
  const nowMs = ctx.now();
  const [boards, teachers, activeKeys, pendingPairings, audits] = await Promise.all([
    ctx.db.boards.find({}), ctx.db.teachers.count({ disabled: { $ne: true } }),
    ctx.db.usbKeys.count({ revokedAt: null, validUntil: { $gt: nowMs } }),
    ctx.db.pairings.count({ status: 'pending', expiresAt: { $gt: nowMs } }), ctx.db.audit.count({}),
  ]);
  const counts = { total: boards.length, unlocked: 0, locked: 0, offline: 0 };
  for (const board of boards) counts[boardStatus(board, nowMs)] += 1;
  const devices = boards.map(({ id, className, version, build, updateStage, state, screen, lastSeenAt }) => ({ id, className, version, build, updateStage, state, screen, lastSeenAt }));
  const mem = process.memoryUsage();
  const requests = ctx.stats.requests;
  const errors = ctx.stats.errors;
  return {
    ...ready, startedAt: STARTED_AT, uptimeSeconds: Math.floor(process.uptime()),
    version: process.env.TAHTA_BUILD_SHA || process.env.VERCEL_GIT_COMMIT_SHA || process.env.npm_package_version || 'local',
    region: process.env.VERCEL_REGION || null, node: process.version, platform: process.platform, arch: process.arch,
    memory: { rssMb: Math.round(mem.rss / 1048576), heapMb: Math.round(mem.heapUsed / 1048576) },
    stats: { ...ctx.stats, successRate: requests ? Math.max(0, Math.round(100 * (requests - errors) / requests)) : 100 },
    overview: { boards: counts, teachers, activeKeys, pendingPairings, audits },
    devices,
  };
}

export function register(router) {
  router.add('GET', '/v1/health/live', (ctx) => ({ ok: true, serverTime: ctx.now() }), { auth: 'public' });
  router.add('GET', '/v1/health/ready', probe, { auth: 'public' });
  router.add('GET', '/v1/health', probe, { auth: 'public' });
  router.add('GET', '/v1/admin/diagnostics', diagnostics, { auth: 'admin' });
}
