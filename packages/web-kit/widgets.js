import { T } from './tr.js';
import { h } from './dom.js';
import { quickMinutes } from './format.js';

export function statTile(label, value, tone = 'neutral') {
  return h('div', { class: `tile tile-${tone}` }, h('div', { class: 'tile-value' }, String(value)), h('div', { class: 'tile-label' }, label));
}

export function chipRow(values, selected, onPick) {
  const buttons = values.map((value) =>
    h('button', {
      type: 'button',
      class: value.id === selected ? 'chip chip-active' : 'chip',
      'aria-pressed': value.id === selected ? 'true' : 'false',
      onClick: () => onPick(value.id),
    }, value.label),
  );
  return h('div', { class: 'chips', role: 'group' }, ...buttons);
}

export function searchBox(placeholder, onInput) {
  const input = h('input', { type: 'search', class: 'search', placeholder, 'aria-label': placeholder, autocomplete: 'off' });
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

export function emptyState(title, help) {
  return h('div', { class: 'empty' }, h('p', { class: 'empty-title' }, title), help ? h('p', { class: 'muted' }, help) : null);
}

export function pageHeader(title, subtitle, ...actions) {
  const text = h('div', {}, h('h1', {}, title), subtitle ? h('p', { class: 'muted' }, subtitle) : null);
  return h('header', { class: 'row spread header' }, text, h('div', { class: 'row' }, ...actions));
}

export function accountCard({ name, onPassword, onLogout }) {
  return h('div', { class: 'card stack account' },
    h('div', {}, h('h2', {}, name || T.appName), h('p', { class: 'muted' }, T.appName)),
    h('div', { class: 'row' },
      h('button', { class: 'button', onClick: onPassword }, T.myPassword),
      h('button', { class: 'button button-danger', onClick: onLogout }, T.logout)));
}

export function minutePicker({ maximum, fallback }) {
  const input = h('input', { type: 'number', min: '1', max: String(maximum), value: String(fallback), inputmode: 'numeric', 'aria-label': T.minutes });
  const holder = h('div', { class: 'stack' });
  const draw = () => holder.replaceChildren(chipRow(quickMinutes(maximum).map((value) => ({ id: value, label: `${value} dk` })), Number(input.value), (value) => {
    input.value = String(value);
    draw();
  }));
  input.addEventListener('input', draw);
  draw();
  return { input, node: h('div', { class: 'stack' }, h('span', { class: 'field-label' }, T.quickMinutes), holder, h('label', { class: 'field' }, h('span', { class: 'field-label' }, T.minutes), input)) };
}
