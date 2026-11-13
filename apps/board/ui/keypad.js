import { element, svgElement } from './dom.js';
import { tr } from './tr.js';

const IDLE_MS = 25000;
const LAYOUT = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'clear'];
const states = {};

function lockGlyph(trash) {
  const svg = svgElement('svg', { viewBox: '0 0 48 56', class: 'keypad-glyph', 'aria-hidden': 'true' });
  if (trash) {
    svg.append(
      svgElement('path', { d: 'M8 14h32M18 14V8h12v6M12 14l2 36h20l2-36', fill: 'none', stroke: 'currentColor', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    );
    return svg;
  }
  svg.append(
    svgElement('rect', { x: 6, y: 22, width: 36, height: 30, rx: 7, fill: 'currentColor' }),
    svgElement('path', { d: 'M14 22v-6a10 10 0 0 1 20 0v6', fill: 'none', stroke: 'currentColor', 'stroke-width': 5, 'stroke-linecap': 'round' }),
  );
  return svg;
}

function keyLabel(key) {
  if (key === 'back') return '⌫';
  if (key === 'clear') return tr.codeClear;
  return key;
}

export function createKeypad({ name, length, title: heading, label, danger = false, onSubmit }) {
  const state = (states[name] = states[name] || { open: false, digits: '', timer: null });
  const tone = danger ? ' keypad-danger keypad-left' : '';
  const toggle = element('button', `keypad-toggle${tone}`);
  toggle.type = 'button';
  toggle.setAttribute('aria-label', label);
  toggle.append(lockGlyph(danger));
  const panel = element('div', `keypad${tone}`);
  const title = element('div', 'keypad-title', heading);
  const dots = element('div', `keypad-dots keypad-dots-${length}`);
  const grid = element('div', 'keypad-grid');
  const close = element('button', 'keypad-close', '×');
  close.type = 'button';
  panel.append(close, title, dots, grid);

  function idle() {
    clearTimeout(state.timer);
    state.timer = state.open ? setTimeout(() => setOpen(false), IDLE_MS) : null;
  }

  function paint() {
    panel.classList.toggle('keypad-open', state.open);
    toggle.classList.toggle('keypad-hidden', state.open);
    dots.replaceChildren(...Array.from({ length }, (_, index) => element('span', index < state.digits.length ? 'dot-fill' : 'dot-empty')));
  }

  function setOpen(open) {
    state.open = open;
    state.digits = '';
    idle();
    paint();
  }

  function press(key) {
    idle();
    if (key === 'clear') state.digits = '';
    else if (key === 'back') state.digits = state.digits.slice(0, -1);
    else if (state.digits.length < length) state.digits += key;
    paint();
    if (state.digits.length === length) {
      const code = state.digits;
      state.digits = '';
      onSubmit(code);
      setTimeout(paint, 200);
    }
  }

  for (const key of LAYOUT) {
    const button = element('button', key === 'back' || key === 'clear' ? 'keypad-key keypad-key-soft' : 'keypad-key', keyLabel(key));
    button.type = 'button';
    button.addEventListener('click', () => press(key));
    grid.append(button);
  }
  state.press = press;
  state.setOpen = setOpen;
  toggle.addEventListener('click', () => setOpen(true));
  close.addEventListener('click', () => setOpen(false));
  if (!state.boundKey) {
    state.boundKey = true;
    window.addEventListener('keydown', (event) => {
      if (!state.open) return;
      if (event.key >= '0' && event.key <= '9') state.press(event.key);
      else if (event.key === 'Backspace') state.press('back');
      else if (event.key === 'Escape') state.setOpen(false);
    });
  }
  paint();
  return { nodes: [panel, toggle] };
}
