export function register(router) {
  router.add('GET', '/v1/health', (ctx) => {
    const mem = process.memoryUsage();
    return {
      ok: true,
      storage: ctx.db.kind,
      serverTime: ctx.now(),
      version: process.env.npm_package_version || '0.3.0',
      node: process.version.replace(/^v/, ''),
      platform: process.platform,
      region: process.env.VERCEL_REGION || null,
      uptimeSeconds: Math.floor(process.uptime()),
      memory: { rssMb: Math.round(mem.rss / 1048576), heapMb: Math.round(mem.heapUsed / 1048576) },
      stats: ctx.stats
        ? { requests: ctx.stats.requests, errors: ctx.stats.errors, lastErrorAt: ctx.stats.lastErrorAt }
        : null,
    };
  }, { auth: 'public' });
}
