import { matchesQuery } from './format.js';
import { T } from './tr.js';

export const PENDING_MS = 25_000;

export function pendingOutcome(board, pending, nowMs) {
  if (!pending) return 'none';
  const status = board ? board.status : 'gone';
  const done = pending.kind === 'unlock' ? status === 'unlocked' : status !== 'unlocked';
  if (done) return 'done';
  return nowMs > pending.expiresAt ? 'expired' : 'waiting';
}

export function displayBoard(board, pending, nowMs) {
  const base = { id: board.id, className: board.className, status: board.status, busy: null, lastSeenAt: board.lastSeenAt };
  if (pendingOutcome(board, pending, nowMs) !== 'waiting') return base;
  if (pending.kind === 'unlock') return { ...base, status: 'unlocked', busy: 'opening' };
  return { ...base, status: 'locked', busy: 'closing' };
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
