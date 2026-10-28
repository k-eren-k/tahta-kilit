export const defaultSettings = () => ({
  maxUnlockMinutes: 120,
  defaultUnlockMinutes: 40,
  schoolHours: { start: '08:30', end: '16:00', days: [1, 2, 3, 4, 5] },
  autoLockAt: '17:00',
});

const FIELDS = ['maxUnlockMinutes', 'defaultUnlockMinutes', 'schoolHours', 'autoLockAt'];

export function publicSettings(document) {
  return Object.fromEntries(FIELDS.map((field) => [field, document[field]]));
}

export async function loadSettings(db, schoolId) {
  const document = await db.settings.findOne({ schoolId });
  return publicSettings(document || defaultSettings());
}
