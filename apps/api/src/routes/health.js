import { boardStatus } from '../commands.js';

const STARTED_AT = Date.now();
const SUMMARY_TTL_MS = 2000;
const KEEPALIVE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const summaryCache = new WeakMap();
const keepaliveCache = new WeakMap();

async function touchKeepalive(ctx, nowMs) {
  const lastAt = keepaliveCache.get(ctx.db) || 0;
  if (nowMs - lastAt < KEEPALIVE_INTERVAL_MS) return;
  keepaliveCache.set(ctx.db, nowMs);
  await ctx.db.rateLimits.delete({ key: 'system:keepalive' }).catch(() => null);
  await ctx.db.rateLimits
    .insert({
      key: 'system:keepalive',
      count: 1,
      resetAt: nowMs + 86_400_000,
      expireAt: new Date(nowMs + 86_400_000),
    })
    .catch(() => null);
}

async function collectOverview(ctx) {
  const nowMs = ctx.now();
  await touchKeepalive(ctx, nowMs);
  const cached = summaryCache.get(ctx.db);
  if (cached && nowMs - cached.at < SUMMARY_TTL_MS) {
    return cached.value;
  }
  const dbStart = Date.now();
  try {
    const [boards, teachers, activeKeys, pendingPairings, audits] = await Promise.all([
      ctx.db.boards.find({}),
      ctx.db.teachers.count({ disabled: { $ne: true } }),
      ctx.db.usbKeys.count({ revokedAt: null, validUntil: { $gt: nowMs } }),
      ctx.db.pairings.count({ status: 'pending', expiresAt: { $gt: nowMs } }),
      ctx.db.audits.count({}),
    ]);
    const dbLatencyMs = Math.max(1, Date.now() - dbStart);
    const counts = { total: boards.length, unlocked: 0, locked: 0, offline: 0 };
    for (const board of boards) {
      const state = boardStatus(board, nowMs);
      counts[state] = (counts[state] || 0) + 1;
    }
    const value = {
      dbLatencyMs,
      boards: counts,
      teachers,
      activeKeys,
      pendingPairings,
      audits,
    };
    summaryCache.set(ctx.db, { at: nowMs, value });
    return value;
  } catch {
    return null;
  }
}

export function register(router) {
  router.add('GET', '/v1/health', async (ctx) => {
    const mem = process.memoryUsage();
    const overview = await collectOverview(ctx);
    const uptimeSeconds = Math.floor(process.uptime());
    const requests = ctx.stats ? ctx.stats.requests : 0;
    const errors = ctx.stats ? ctx.stats.errors : 0;
    const successRate = requests > 0 ? Math.max(0, Math.min(100, Number((((requests - errors) / requests) * 100).toFixed(1)))) : 100;
    return {
      ok: true,
      storage: ctx.db.kind,
      serverTime: ctx.now(),
      startedAt: STARTED_AT,
      version: process.env.npm_package_version || '0.3.0',
      node: process.version.replace(/^v/, ''),
      platform: process.platform,
      arch: process.arch,
      region: process.env.VERCEL_REGION || null,
      uptimeSeconds,
      dbLatencyMs: overview ? overview.dbLatencyMs : null,
      memory: {
        rssMb: Math.round(mem.rss / 1048576),
        heapMb: Math.round(mem.heapUsed / 1048576),
        heapTotalMb: Math.round(mem.heapTotal / 1048576),
        externalMb: Math.round((mem.external || 0) / 1048576),
      },
      stats: ctx.stats
        ? {
            requests,
            errors,
            lastErrorAt: ctx.stats.lastErrorAt,
            successRate,
          }
        : null,
      overview: overview
        ? {
            boards: overview.boards,
            teachers: overview.teachers,
            activeKeys: overview.activeKeys,
            pendingPairings: overview.pendingPairings,
            audits: overview.audits,
          }
        : null,
    };
  }, { auth: 'public' });
}
