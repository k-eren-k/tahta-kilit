const FIXED = {
  schoolHours: { start: '07:00', end: '17:00', days: [0, 1, 2, 3, 4, 5, 6] },
  autoLockAt: '17:00',
};

export const defaultSettings = () => ({ ...FIXED, schoolHours: { ...FIXED.schoolHours, days: [...FIXED.schoolHours.days] } });

export async function loadSettings(db, schoolId) {
  const fallback = defaultSettings();
  const stored = db?.settings ? await db.settings.findOne(schoolId ? { schoolId } : {}) : null;
  if (!stored) return fallback;
  const hours = stored.schoolHours && typeof stored.schoolHours === 'object' ? stored.schoolHours : {};
  return {
    schoolHours: {
      start: typeof hours.start === 'string' ? hours.start : fallback.schoolHours.start,
      end: typeof hours.end === 'string' ? hours.end : fallback.schoolHours.end,
      days: Array.isArray(hours.days) ? [...hours.days] : fallback.schoolHours.days,
    },
    autoLockAt: stored.autoLockAt === null || typeof stored.autoLockAt === 'string' ? stored.autoLockAt : fallback.autoLockAt,
  };
}
