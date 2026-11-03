import { T } from './tr.js';

const QUICK_MINUTES = [15, 30, 45, 60, 90, 120];
const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function createServerClock(readNow = Date.now) {
  let offset = 0;
  return {
    update(serverTime) {
      if (Number.isFinite(serverTime)) offset = serverTime - readNow();
    },
    now: () => readNow() + offset,
  };
}

export function relativeTime(milliseconds, nowMs) {
  if (!milliseconds) return T.never;
  const elapsed = Math.max(0, nowMs - milliseconds);
  if (elapsed < 15 * SECOND_MS) return T.justNow;
  if (elapsed < MINUTE_MS) return T.secondsAgo(Math.floor(elapsed / SECOND_MS));
  if (elapsed < HOUR_MS) return T.minutesAgo(Math.floor(elapsed / MINUTE_MS));
  if (elapsed < DAY_MS) return T.hoursAgo(Math.floor(elapsed / HOUR_MS));
  return T.daysAgo(Math.floor(elapsed / DAY_MS));
}

export function remainingText(untilMs, nowMs) {
  if (!untilMs) return '';
  const left = untilMs - nowMs;
  if (left <= 0) return '';
  if (left < MINUTE_MS) return T.lessThanMinute;
  return T.minutesLeft(Math.ceil(left / MINUTE_MS));
}

export function quickMinutes(maximum) {
  const options = QUICK_MINUTES.filter((value) => value <= maximum);
  return options.length ? options : [maximum];
}

export function dayLabel(milliseconds, nowMs) {
  const startOfDay = (value) => new Date(value).setHours(0, 0, 0, 0);
  const difference = Math.round((startOfDay(nowMs) - startOfDay(milliseconds)) / DAY_MS);
  if (difference === 0) return T.today;
  if (difference === 1) return T.yesterday;
  return new Date(milliseconds).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
}

export function countdownText(remainingMs) {
  const total = Math.max(0, Math.ceil(remainingMs / SECOND_MS));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function clockTime(milliseconds) {
  return new Date(milliseconds).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export function matchesQuery(values, query) {
  const needle = query.trim().toLocaleLowerCase('tr-TR');
  if (!needle) return true;
  return values.some((value) => String(value || '').toLocaleLowerCase('tr-TR').includes(needle));
}

export function durationText(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} ${T.minutesShort}`;
  if (rest === 0) return `${hours} ${T.hoursShort}`;
  return `${hours} ${T.hoursShort} ${rest} ${T.minutesShort}`;
}

export function dateText(milliseconds, { short = false } = {}) {
  const options = short ? undefined : { day: 'numeric', month: 'long', year: 'numeric' };
  return new Date(milliseconds).toLocaleDateString('tr-TR', options);
}
