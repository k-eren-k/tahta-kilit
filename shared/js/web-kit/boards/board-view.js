import { matchesQuery } from '../format.js';
import { T } from '../i18n/tr.js';

export const PENDING_MS = 125_000;

export function pendingOutcome(_board, pending, nowMs) {
  if (!pending) return 'none';
  if (pending.status === 'applied' || pending.status === 'installed') return 'done';
  if (pending.status === 'rejected' || pending.status === 'superseded' || pending.status === 'expired') return pending.status;
  return nowMs > pending.expiresAt ? 'expired' : 'waiting';
}

export async function commandProgress(client, listPath, boardId, pending) {
  if (!pending.commandId) return;
  const path = `${listPath}/${encodeURIComponent(boardId)}/commands/${encodeURIComponent(pending.commandId)}`;
  const result = await client.getFresh(path);
  if (result.status === 'scheduled' && pending.status !== 'scheduled') pending.expiresAt += 15 * 60_000;
  pending.status = result.status;
  pending.reason = result.reason;
}

export function displayBoard(board, pending, nowMs) {
  const base = { ...board, busy: null, commandStatus: pending?.status, commandId: pending?.commandId };
  if (pendingOutcome(board, pending, nowMs) !== 'waiting') return base;
  const busy = { unlock: 'opening', lock: 'closing', update: 'updating', uninstall: 'removing' }[pending.kind];
  return { ...base, busy };
}

export function sortBoards(views) {
  return views.map((view, index) => ({ view, index })).sort((left, right) => Number(Boolean(right.view.favorite)) - Number(Boolean(left.view.favorite)) || left.index - right.index).map((entry) => entry.view);
}

export function filterBoards(views, { query = '', filter = 'all' } = {}) {
  return views.filter((view) => {
    if (!matchesQuery([view.className], query)) return false;
    if (view.busy) return true;
    if (filter === 'favorites') return Boolean(view.favorite);
    if (['unlocked', 'locked', 'offline'].includes(filter)) return view.status === filter;
    return true;
  });
}

export function countBoards(views) {
  const counts = { all: views.length, unlocked: 0, locked: 0, offline: 0, favorites: 0 };
  for (const view of views) {
    counts[view.status] += 1;
    if (view.favorite) counts.favorites += 1;
  }
  return counts;
}

export function chipOptions(counts, activeFilter, useFavorites) {
  const options = [{ id: 'all', label: T.filterAll, count: counts.all }];
  if (useFavorites) options.push({ id: 'favorites', label: T.favorites, count: counts.favorites, hidden: counts.favorites === 0 && activeFilter !== 'favorites' });
  options.push(
    { id: 'unlocked', label: T.countOpen, count: counts.unlocked },
    { id: 'locked', label: T.countLocked, count: counts.locked },
    { id: 'offline', label: T.countOffline, count: counts.offline, hidden: counts.offline === 0 && activeFilter !== 'offline' },
  );
  return options;
}
