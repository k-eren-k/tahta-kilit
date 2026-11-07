const FIXED = {
  schoolHours: { start: '07:00', end: '17:00', days: [0, 1, 2, 3, 4, 5, 6] },
  autoLockAt: '17:00',
};

export const defaultSettings = () => ({ ...FIXED, schoolHours: { ...FIXED.schoolHours, days: [...FIXED.schoolHours.days] } });

export async function loadSettings() {
  return defaultSettings();
}
