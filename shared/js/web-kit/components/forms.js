import { h } from '../dom.js';
import { icon } from './icons.js';
import { T } from '../i18n/tr.js';

function controlOf(node) {
  return node.matches('input, select, textarea') ? node : node.querySelector('input, select, textarea');
}

export function field(label, control, { hint } = {}) {
  const error = h('span', { class: 'field-error', role: 'alert', hidden: true });
  const node = h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('span', { class: 'field-hint' }, hint) : null, error);
  node.setError = (text) => {
    error.textContent = text || '';
    error.hidden = !text;
    const target = controlOf(control);
    if (target) target.setAttribute('aria-invalid', text ? 'true' : 'false');
  };
  return node;
}

export function fieldGroup(label, control, { hint } = {}) {
  return h('div', { class: 'field', role: 'group' }, h('span', { class: 'field-label' }, label), control, hint ? h('span', { class: 'field-hint' }, hint) : null);
}

export function textInput({ value = '', placeholder, maxlength, type = 'text', autocomplete = 'off', inputmode, autocapitalize = 'none', name } = {}) {
  return h('input', { class: 'input', type, value, placeholder, maxlength, autocomplete, inputmode, autocapitalize, spellcheck: 'false', name });
}

export function passwordInput({ autocomplete = 'current-password', placeholder, name } = {}) {
  const input = h('input', { class: 'input', type: 'password', autocomplete, placeholder, name, autocapitalize: 'none', spellcheck: 'false' });
  const toggle = h('button', { type: 'button', class: 'input-action' });
  let visible = false;
  function draw() {
    toggle.replaceChildren(icon(visible ? 'eyeOff' : 'eye'));
    toggle.setAttribute('aria-label', visible ? T.hidePassword : T.showPassword);
    input.type = visible ? 'text' : 'password';
  }
  toggle.addEventListener('click', () => {
    visible = !visible;
    draw();
    input.focus();
  });
  draw();
  return { input, node: h('div', { class: 'input-wrap' }, input, toggle) };
}

export function searchInput({ placeholder, onInput }) {
  const input = h('input', { class: 'input', type: 'search', placeholder, 'aria-label': placeholder, autocomplete: 'off', enterkeyhint: 'search' });
  const glass = icon('search');
  glass.classList.add('search-icon');
  const clear = h('button', { type: 'button', class: 'input-action', 'aria-label': T.clear, hidden: true }, icon('close'));
  input.addEventListener('input', () => {
    clear.hidden = input.value === '';
    onInput(input.value);
  });
  clear.addEventListener('click', () => {
    input.value = '';
    clear.hidden = true;
    onInput('');
    input.focus();
  });
  return { input, node: h('div', { class: 'search' }, glass, input, clear) };
}

export function selectInput(options, selected) {
  const select = h('select', { class: 'input' }, ...options.map((option) => h('option', { value: option.id, selected: option.id === selected }, option.label)));
  return select;
}
