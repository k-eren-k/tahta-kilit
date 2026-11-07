async function logs(ctx) {
  const limit = Math.min(Number(ctx.query.get('limit')) || 100, 500);
  const entries = await ctx.db.audit.find({}, { sort: { at: -1 }, limit });
  const ids = [...new Set(entries.map((entry) => entry.boardId).filter(Boolean))];
  const boards = ids.length ? await ctx.db.boards.find({ id: { $in: ids } }) : [];
  const names = new Map(boards.map((board) => [board.id, board.className]));
  return { logs: entries.map(({ expireAt, ...entry }) => ({ ...entry, className: names.get(entry.boardId) || null })) };
}

export function register(router) {
  const admin = { auth: 'admin' };
  router.add('GET', '/v1/admin/logs', logs, admin);
}
