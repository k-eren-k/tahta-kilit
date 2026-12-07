import { h } from '../dom.js';
import { icon } from './icons.js';
import { T } from '../i18n/tr.js';

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function stepper({ value, min = 1, max = 999, step = 1, unit = '', onChange }) {
  const clamp = (number) => Math.min(max, Math.max(min, Math.round(number)));
  let current = clamp(value);
  const output = h('output', { class: 'stepper-value' });
  const down = h('button', { type: 'button', class: 'stepper-button', 'aria-label': T.decrease, onClick: () => set(current - step) }, icon('minus'));
  const up = h('button', { type: 'button', class: 'stepper-button', 'aria-label': T.increase, onClick: () => set(current + step) }, icon('plus'));

  function draw() {
    output.replaceChildren(String(current), unit ? h('span', { class: 'stepper-unit' }, unit) : null);
    down.disabled = current <= min;
    up.disabled = current >= max;
  }

  function set(next) {
    const clamped = clamp(next);
    if (clamped === current) return;
    current = clamped;
    draw();
    if (onChange) onChange(current);
  }

  draw();
  return {
    node: h('div', { class: 'stepper' }, down, output, up),
    get value() {
      return current;
    },
    set value(next) {
      set(next);
    },
  };
}

export function segmented(options, selectedId, onChange) {
  const buttons = new Map();
  const node = h('div', { class: 'segmented', role: 'tablist' });
  function mark(id) {
    for (const [key, button] of buttons) button.setAttribute('aria-selected', key === id ? 'true' : 'false');
  }
  for (const option of options) {
    const button = h('button', { type: 'button', class: 'segment', role: 'tab', onClick: () => {
      mark(option.id);
      onChange(option.id);
    } }, option.label);
    buttons.set(option.id, button);
    node.append(button);
  }
  mark(selectedId);
  return node;
}

export function filterChips(onChange) {
  const entries = new Map();
  const node = h('div', { class: 'chips', role: 'group' });
  let selected = null;

  function paint() {
    for (const [id, entry] of entries) entry.button.setAttribute('aria-pressed', id === selected ? 'true' : 'false');
  }

  function create(option) {
    const count = h('span', { class: 'chip-count' });
    const label = h('span');
    const button = h('button', { type: 'button', class: 'chip', onClick: () => {
      selected = option.id;
      paint();
      onChange(option.id);
    } }, label, count);
    node.append(button);
    return { button, label, count };
  }

  return {
    node,
    update(options, activeId) {
      selected = activeId;
      for (const option of options) {
        const entry = entries.get(option.id) || create(option);
        entries.set(option.id, entry);
        entry.label.textContent = option.label;
        entry.count.textContent = option.count === undefined ? '' : String(option.count);
        entry.count.hidden = option.count === undefined;
        entry.button.hidden = Boolean(option.hidden);
      }
      paint();
    },
  };
}

export function dayPicker(selectedDays, onChange) {
  const chosen = new Set(selectedDays);
  const buttons = WEEK_ORDER.map((day) => {
    const button = h('button', { type: 'button', class: 'day', 'aria-pressed': chosen.has(day) ? 'true' : 'false', 'aria-label': T.dayNames[day] }, T.dayNames[day]);
    button.addEventListener('click', () => {
      if (chosen.has(day)) chosen.delete(day);
      else chosen.add(day);
      button.setAttribute('aria-pressed', chosen.has(day) ? 'true' : 'false');
      if (onChange) onChange();
    });
    return button;
  });
  return {
    node: h('div', { class: 'days' }, ...buttons),
    get value() {
      return WEEK_ORDER.filter((day) => chosen.has(day));
    },
  };
}
