import { createHmac, timingSafeEqual } from 'node:crypto';

const DIGITS = 8;

export function removalCode(school) {
  const digest = createHmac('sha256', school.secret).update('removal-code').digest();
  return String(digest.readUInt32BE(0) * 100 + digest[4] % 100).slice(-DIGITS).padStart(DIGITS, '0');
}

export function removalMatches(school, candidate) {
  const expected = Buffer.from(removalCode(school));
  const given = Buffer.from(String(candidate));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
