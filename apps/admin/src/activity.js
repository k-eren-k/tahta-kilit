import { h } from '@tahta/web-kit/dom.js';
import { clockTime, dayLabel } from '@tahta/web-kit/format.js';
import { listOf, row, statusDot } from '@tahta/web-kit/rows.js';
import { actionNames } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';

const PROBLEM = /denied|revoked|failed|rejected/;

export function logName(action) {
  return actionNames[action] || action;
}

export function logTone(action) {
  if (PROBLEM.test(action)) return 'revoked';
  if (action.includes('unlock')) return 'unlocked';
  return 'locked';
}

export function logDetail(entry) {
  const meta = entry.meta || {};
  const place = entry.className || meta.className || null;
  const minutes = meta.minutes ? `${meta.minutes} ${T.minutesShort}` : null;
  return [place, meta.teacher, minutes].filter(Boolean).join(' · ');
}

export function logRow(entry, { withDay = false, nowMs = Date.now() } = {}) {
  const time = withDay ? `${dayLabel(entry.at, nowMs)} ${clockTime(entry.at)}` : clockTime(entry.at);
  return row({ leading: statusDot(logTone(entry.action)), title: logName(entry.action), subtitle: logDetail(entry) || null, trailing: h('span', { class: 'muted' }, time) });
}

export function logGroups(entries, nowMs = Date.now()) {
  const days = [];
  for (const entry of entries) {
    const label = dayLabel(entry.at, nowMs);
    if (days.length === 0 || days.at(-1).label !== label) days.push({ label, rows: [] });
    days.at(-1).rows.push(logRow(entry));
  }
  return days.flatMap((day) => [h('h3', { class: 'day-heading' }, day.label), listOf(day.rows)]);
}
