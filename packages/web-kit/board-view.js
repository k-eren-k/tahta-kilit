import { matchesQuery } from './format.js';
import { T } from './tr.js';

export const EXTEND_STEP_MINUTES = 10;
export const PENDING_MS = 25_000;
const MINUTE_MS = 60_000;
const SLACK_MS = 2000;

export function liveUntil(board, nowMs) {
  return board.status === 'unlocked' && board.unlockedUntil && board.unlockedUntil > nowMs ? board.unlockedUntil : null;
}

export function pendingOutcome(board, pending, nowMs) {
  if (!pending) return 'none';
  const expired = board?.status === 'unlocked' && board.unlockedUntil != null && board.unlockedUntil <= nowMs;
  const status = board ? (expired ? 'locked' : board.status) : 'gone';
  if (pending.kind === 'unlock') {
    const until = board ? liveUntil(board, nowMs) : null;
    const confirmed = pending.until === null ? board && board.status === 'unlocked' && board.unlockedUntil == null : until >= pending.until - SLACK_MS;
    if (status === 'unlocked' && confirmed) return 'done';
  } else if (status !== 'unlocked') {
    return 'done';
  }
  return nowMs > pending.expiresAt ? 'expired' : 'waiting';
}

export function displayBoard(board, pending, nowMs) {
  const until = liveUntil(board, nowMs);
  const expired = board.status === 'unlocked' && board.unlockedUntil != null && board.unlockedUntil <= nowMs;
  const status = expired ? 'locked' : board.status;
  const base = { id: board.id, className: board.className, status, busy: null, until, lastSeenAt: board.lastSeenAt };
  if (pendingOutcome(board, pending, nowMs) !== 'waiting') return base;
  if (pending.kind === 'unlock') return { ...base, status: 'unlocked', busy: 'opening', until: pending.until };
  return { ...base, status: 'locked', busy: 'closing', until: null };
}

export function remainingMinutes(untilMs, nowMs) {
  return Math.max(0, Math.ceil((untilMs - nowMs) / MINUTE_MS));
}

export function extendMinutes(untilMs, nowMs, maximum, step = EXTEND_STEP_MINUTES) {
  return Math.min(maximum, remainingMinutes(untilMs, nowMs) + step);
}

export function canExtend(untilMs, nowMs, maximum, step = EXTEND_STEP_MINUTES) {
  return extendMinutes(untilMs, nowMs, maximum, step) > remainingMinutes(untilMs, nowMs);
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

export function clampMinutes(value, maximum, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 1) return Math.min(fallback, maximum);
  return Math.min(Math.round(number), maximum);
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
