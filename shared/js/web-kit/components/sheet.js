import { h } from '../dom.js';
import { onExternalBack, popEntry, pushEntry } from '../history-stack.js';

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const CLOSE_DISTANCE = 90;
const ANIMATION_MS = 300;
const stack = [];
let counter = 0;
let wired = false;

function wire() {
  if (wired) return;
  wired = true;
  onExternalBack(() => {
    const top = stack.at(-1);
    if (top) top.dispose(true);
  });
}

function enableDrag(head, node, close) {
  let startY = null;
  let startTime = 0;
  head.addEventListener('pointerdown', (event) => {
    startY = event.clientY;
    startTime = performance.now();
    node.classList.add('is-dragging');
    head.setPointerCapture(event.pointerId);
  });
  head.addEventListener('pointermove', (event) => {
    if (startY === null) return;
    node.style.transform = `translateY(${Math.max(0, event.clientY - startY)}px)`;
  });
  const release = (event) => {
    if (startY === null) return;
    const distance = event.clientY - startY;
    const fast = distance > 30 && performance.now() - startTime < 220;
    startY = null;
    node.classList.remove('is-dragging');
    node.style.transform = '';
    if (distance > CLOSE_DISTANCE || fast) close();
  };
  head.addEventListener('pointerup', release);
  head.addEventListener('pointercancel', release);
}

function trapFocus(node, event) {
  if (event.key !== 'Tab') return;
  const items = [...node.querySelectorAll(FOCUSABLE)];
  if (items.length === 0) return event.preventDefault();
  const first = items[0];
  const last = items.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function closeAllSheets() {
  for (const entry of [...stack].reverse()) entry.dispose(false);
}

export function openSheet({ title, subtitle, body, footer, onClose, focus = false }) {
  wire();
  counter += 1;
  const titleId = `sheet-title-${counter}`;
  const previous = document.activeElement;
  const scrim = h('div', { class: 'scrim' });
  const head = h('div', { class: 'sheet-head' }, h('div', { class: 'sheet-grip' }), title ? h('h2', { class: 'sheet-title', id: titleId }, title) : null, subtitle ? h('p', { class: 'sheet-sub' }, subtitle) : null);
  const content = h('div', { class: 'sheet-body' }, body);
  const foot = footer && footer.length ? h('div', { class: 'sheet-foot' }, ...footer) : null;
  const node = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': title ? titleId : false, tabindex: '-1' }, head, content, foot);
  let closed = false;

  function dispose(fromHistory) {
    if (closed) return;
    closed = true;
    stack.splice(stack.indexOf(entry), 1);
    document.removeEventListener('keydown', onKey);
    node.classList.remove('is-open');
    scrim.classList.remove('is-open');
    if (stack.length === 0) document.documentElement.style.overflow = '';
    setTimeout(() => {
      node.remove();
      scrim.remove();
    }, ANIMATION_MS);
    if (!fromHistory) popEntry();
    if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus({ preventScroll: true });
    if (onClose) onClose();
  }

  function onKey(event) {
    if (stack.at(-1) !== entry) return;
    if (event.key === 'Escape') dispose(false);
    else trapFocus(node, event);
  }

  const entry = { dispose };
  stack.push(entry);
  pushEntry();
  scrim.addEventListener('click', () => dispose(false));
  enableDrag(head, node, () => dispose(false));
  document.addEventListener('keydown', onKey);
  document.body.append(scrim, node);
  document.documentElement.style.overflow = 'hidden';
  requestAnimationFrame(() => {
    scrim.classList.add('is-open');
    node.classList.add('is-open');
    const target = focus ? node.querySelector('input, select, textarea') : null;
    (target || node).focus({ preventScroll: true });
  });
  return { node, close: () => dispose(false) };
}
