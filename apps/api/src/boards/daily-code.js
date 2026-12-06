import { createHmac, timingSafeEqual } from 'node:crypto';

const ZONE = 'Europe/Istanbul';
const DIGITS = 4;
const SPACE = 10 ** DIGITS;
const formatter = new Intl.DateTimeFormat('sv-SE', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export function dayKey(nowMs) {
  return formatter.format(new Date(nowMs));
}

export function dailyCode(school, nowMs) {
  const digest = createHmac('sha256', school.secret).update(`daily-code:${dayKey(nowMs)}`).digest();
  return String(digest.readUInt32BE(0) % SPACE).padStart(DIGITS, '0');
}

export function codeMatches(school, nowMs, candidate) {
  const expected = Buffer.from(dailyCode(school, nowMs));
  const given = Buffer.from(String(candidate));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
