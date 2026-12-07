import { ApiError } from '../http.js';
import { DuplicateKeyError } from '../db/errors.js';

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function assertNotBlocked(db, key, nowMs) {
  const entry = await db.rateLimits.findOne({ key, windowEnd: { $gt: nowMs } });
  if (entry && entry.count >= MAX_FAILURES) throw new ApiError(429, 'too_many_attempts');
}

export async function recordFailure(db, key, nowMs) {
  const live = { key, windowEnd: { $gt: nowMs } };
  if ((await db.rateLimits.update(live, { $inc: { count: 1 } })).matched) return;
  await db.rateLimits.delete({ key });
  const entry = { key, count: 1, windowEnd: nowMs + WINDOW_MS, expireAt: new Date(nowMs + WINDOW_MS) };
  try {
    await db.rateLimits.insert(entry);
  } catch (error) {
    if (!(error instanceof DuplicateKeyError)) throw error;
    await db.rateLimits.update(live, { $inc: { count: 1 } });
  }
}

export async function clearFailures(db, key) {
  await db.rateLimits.delete({ key });
}
