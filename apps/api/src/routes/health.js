export function register(router) {
  router.add('GET', '/v1/health', (ctx) => ({ ok: true, storage: ctx.db.kind, serverTime: ctx.now() }), { auth: 'public' });
}
