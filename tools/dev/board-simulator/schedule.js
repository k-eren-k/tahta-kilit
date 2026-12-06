function minutesOf(clockText) {
  const [hours, minutes] = clockText.split(':').map(Number);
  return hours * 60 + minutes;
}

export function inSchoolHours(config, nowMs) {
  const date = new Date(nowMs);
  const hours = config && config.schoolHours;
  if (!hours || !hours.days.includes(date.getDay())) return false;
  const current = date.getHours() * 60 + date.getMinutes();
  return current >= minutesOf(hours.start) && current < minutesOf(hours.end);
}

export function shouldAutoLock(config, unlockedAtMs, nowMs) {
  if (!config || !config.autoLockAt) return false;
  const limit = new Date(unlockedAtMs);
  const [hours, minutes] = config.autoLockAt.split(':').map(Number);
  limit.setHours(hours, minutes, 0, 0);
  if (unlockedAtMs >= limit.getTime()) limit.setDate(limit.getDate() + 1);
  return nowMs >= limit.getTime();
}
