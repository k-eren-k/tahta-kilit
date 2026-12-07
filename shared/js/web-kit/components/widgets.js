import { h } from '../dom.js';
import { icon } from './icons.js';
import { errorMessage } from './toast.js';
import { T } from '../i18n/tr.js';

export function statTile({ label, tone = 'neutral', onClick }) {
  const value = h('span', { class: 'tile-value' }, '–');
  const node = h(onClick ? 'button' : 'div', { class: `tile tile-${tone}`, type: onClick ? 'button' : false }, value, h('span', { class: 'tile-label' }, label));
  if (onClick) node.addEventListener('click', onClick);
  return {
    node,
    set(next) {
      const text = String(next);
      if (value.textContent !== text) value.textContent = text;
    },
    tone(next) {
      const classes = `tile tile-${next}`;
      if (node.className !== classes) node.className = classes;
    },
  };
}

export function emptyState({ iconName = 'boards', title, text, action }) {
  const button = action ? h('button', { type: 'button', class: 'btn btn-tonal', onClick: action.onClick }, action.label) : null;
  return h('div', { class: 'empty fade-in' }, h('span', { class: 'empty-icon' }, icon(iconName)), h('p', { class: 'empty-title' }, title), text ? h('p', { class: 'muted' }, text) : null, button);
}

export function skeletons(count, kind = 'card') {
  return Array.from({ length: count }, () => h('div', { class: `skeleton skeleton-${kind}`, 'aria-hidden': 'true' }));
}

export function notice(kind, text, ...extra) {
  const iconName = kind === 'good' ? 'check' : 'alert';
  return h('div', { class: `notice notice-${kind}`, role: 'status' }, icon(iconName), h('span', { class: 'grow' }, text), ...extra);
}

export function sectionLabel(text, ...tail) {
  if (tail.length === 0) return h('h3', { class: 'section-label' }, text);
  return h('div', { class: 'section-row' }, h('h3', { class: 'section-label' }, text), ...tail);
}

export function failureState(error, onRetry) {
  const network = error && (error.code === 'offline' || error.code === 'timeout');
  return emptyState({ iconName: 'offline', title: network ? T.connectionProblem : errorMessage(error), action: { label: T.retry, onClick: onRetry } });
}
