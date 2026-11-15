const FIXED = {
  schoolHours: { start: '07:00', end: '17:00', days: [0, 1, 2, 3, 4, 5, 6] },
  autoLockAt: '17:00',
  boardUpdate: null,
};

const CACHE_TTL_MS = 10_000;
const settingsCache = new WeakMap();

export const defaultSettings = () => ({ ...FIXED, schoolHours: { ...FIXED.schoolHours, days: [...FIXED.schoolHours.days] } });

export function invalidateSettingsCache(db) {
  if (db) settingsCache.delete(db);
}

export async function loadSettings(db, schoolId) {
  const now = Date.now();
  const cached = db ? settingsCache.get(db) : null;
  if (cached && cached.schoolId === schoolId && now < cached.expiresAt) return cached.value;
  const fallback = defaultSettings();
  const stored = db?.settings ? await db.settings.findOne(schoolId ? { schoolId } : {}) : null;
  if (!stored) {
    if (db) settingsCache.set(db, { schoolId, expiresAt: now + CACHE_TTL_MS, value: fallback });
    return fallback;
  }
  const hours = stored.schoolHours && typeof stored.schoolHours === 'object' ? stored.schoolHours : {};
  const boardUpdate = stored.boardUpdate && typeof stored.boardUpdate === 'object' && typeof stored.boardUpdate.version === 'string'
    ? {
        version: stored.boardUpdate.version,
        windowsUrl: typeof stored.boardUpdate.windowsUrl === 'string' ? stored.boardUpdate.windowsUrl : null,
        linuxUrl: typeof stored.boardUpdate.linuxUrl === 'string' ? stored.boardUpdate.linuxUrl : null,
        sha256Windows: typeof stored.boardUpdate.sha256Windows === 'string' ? stored.boardUpdate.sha256Windows : null,
        sha256Linux: typeof stored.boardUpdate.sha256Linux === 'string' ? stored.boardUpdate.sha256Linux : null,
      }
    : null;
  const result = {
    schoolHours: {
      start: typeof hours.start === 'string' ? hours.start : fallback.schoolHours.start,
      end: typeof hours.end === 'string' ? hours.end : fallback.schoolHours.end,
      days: Array.isArray(hours.days) ? [...hours.days] : fallback.schoolHours.days,
    },
    autoLockAt: stored.autoLockAt === null || typeof stored.autoLockAt === 'string' ? stored.autoLockAt : fallback.autoLockAt,
    boardUpdate,
  };
  if (db) settingsCache.set(db, { schoolId, expiresAt: now + CACHE_TTL_MS, value: result });
  return result;
}
