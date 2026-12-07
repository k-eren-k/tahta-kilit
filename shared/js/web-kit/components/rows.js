import { h } from '../dom.js';
import { icon } from './icons.js';

const TONES = ['#1f4fd8', '#0f9d58', '#e07b00', '#8e44ad', '#d6336c', '#0e8fb0'];

export function initials(name) {
  const text = String(name || '?').trim();
  return text.split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toLocaleUpperCase('tr-TR');
}

export function avatar(name, large = false) {
  const text = String(name || '?');
  const tone = TONES[[...text].reduce((sum, char) => sum + char.charCodeAt(0), 0) % TONES.length];
  return h('span', { class: large ? 'avatar avatar-large' : 'avatar', style: `background:${tone}`, 'aria-hidden': 'true' }, initials(text));
}

export function iconBadge(name, tone = '') {
  return h('span', { class: tone ? `item-icon item-icon-${tone}` : 'item-icon' }, icon(name));
}

export function row({ leading, title, subtitle, trailing, onClick, danger = false }) {
  const body = h('span', { class: 'item-body' }, h('span', { class: 'item-title' }, title), subtitle ? h('span', { class: 'item-sub' }, subtitle) : null);
  const chevron = onClick && !danger ? icon('chevron') : null;
  if (chevron) chevron.classList.add('item-chevron');
  const tail = trailing || chevron ? h('span', { class: 'item-tail' }, trailing || null, chevron) : null;
  const classes = ['item', onClick ? 'item-press' : '', danger ? 'item-danger' : ''].filter(Boolean).join(' ');
  const node = h(onClick ? 'button' : 'div', { class: classes, type: onClick ? 'button' : false }, leading || null, body, tail);
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export function listOf(rows) {
  return h('div', { class: 'list' }, ...rows);
}

export function statusDot(tone) {
  return h('span', { class: `status status-${tone}`, 'aria-hidden': 'true' });
}
