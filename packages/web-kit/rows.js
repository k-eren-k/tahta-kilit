import { h } from './dom.js';
import { T } from './tr.js';

const AVATAR_TONES = ['#007aff', '#34c759', '#ff9500', '#af52de', '#ff2d55', '#5ac8fa'];

export function avatar(name) {
  const text = String(name || '?').trim();
  const initials = text.split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toLocaleUpperCase('tr-TR');
  const tone = AVATAR_TONES[[...text].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_TONES.length];
  return h('span', { class: 'avatar', style: `background:${tone}`, 'aria-hidden': 'true' }, initials);
}

export function row({ leading, title, subtitle, trailing, onClick }) {
  const body = h('span', { class: 'row-body' }, h('span', { class: 'row-title' }, title), subtitle ? h('span', { class: 'row-subtitle' }, subtitle) : null);
  const tail = h('span', { class: 'row-tail' }, trailing || null, onClick ? h('span', { class: 'row-chevron', 'aria-hidden': 'true' }, '›') : null);
  const tag = onClick ? 'button' : 'div';
  const node = h(tag, { class: onClick ? 'row-item row-item-action' : 'row-item', type: onClick ? 'button' : false }, leading || null, body, tail);
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export function groupedList(rows) {
  return h('div', { class: 'grouped' }, ...rows);
}

export function actionSheet(title, subtitle, actions) {
  const node = h('dialog', { class: 'dialog sheet' });
  const close = () => node.close();
  const buttons = actions.map(({ label, danger, run }) =>
    h('button', {
      class: danger ? 'sheet-action sheet-danger' : 'sheet-action',
      onClick: () => {
        close();
        run();
      },
    }, label));
  node.append(h('div', { class: 'sheet-head' }, h('h2', {}, title), subtitle ? h('p', { class: 'muted' }, subtitle) : null), h('div', { class: 'grouped' }, ...buttons), h('button', { class: 'button sheet-cancel', onClick: close }, T.cancel));
  node.addEventListener('click', (event) => event.target === node && close());
  node.addEventListener('close', () => node.remove());
  document.body.append(node);
  node.showModal();
  return node;
}

export function statusDot(tone) {
  return h('span', { class: `status-dot status-dot-${tone}`, 'aria-hidden': 'true' });
}
