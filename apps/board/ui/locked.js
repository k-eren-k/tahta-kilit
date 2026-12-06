import { element, svgElement } from './dom.js';
import { createKeypad } from './keypad.js';
import { tr } from './tr.js';

const DRIFT_STEPS = [[0, 0], [1.6, -1.2], [-1.4, 1.5], [1.2, 1.8], [-1.8, -1.4]];

function lockIcon(onOpen) {
  const svg = svgElement('svg', { viewBox: '0 0 48 56', class: 'lock-icon', role: 'button', tabindex: '0', 'aria-label': tr.codeOpen });
  svg.append(
    svgElement('rect', { x: 6, y: 22, width: 36, height: 30, rx: 7, fill: 'currentColor' }),
    svgElement('path', { class: 'shackle', d: 'M14 22v-6a10 10 0 0 1 20 0v6', fill: 'none', stroke: 'currentColor', 'stroke-width': 5, 'stroke-linecap': 'round' }),
    svgElement('circle', { cx: 24, cy: 37, r: 4, fill: '#f5f5f7' }),
  );
  svg.addEventListener('click', (event) => {
    event.stopPropagation();
    onOpen();
  });
  svg.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen();
    }
  });
  return svg;
}

function bindDoubleTap(root) {
  if (root._doubleTapBound) return;
  root._doubleTapBound = true;
  let lastTap = { at: 0, x: 0, y: 0 };
  const insideControl = (target) => Boolean(target && target.closest('.keypad, .keypad-toggle, .lock-icon'));
  root.addEventListener('dblclick', (event) => {
    if (!root.classList.contains('screen-locked') || insideControl(event.target)) return;
    lastTap.at = 0;
    root._onDoubleTapOpen?.(event.clientX, event.clientY);
  });
  root.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'mouse' || !root.classList.contains('screen-locked') || insideControl(event.target)) return;
    const now = Date.now();
    const dist = Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y);
    if (lastTap.at && now - lastTap.at <= 360 && dist <= 48) {
      lastTap.at = 0;
      root._onDoubleTapOpen?.(event.clientX, event.clientY);
    } else {
      lastTap = { at: now, x: event.clientX, y: event.clientY };
    }
  });
}

function noticeFor(kind) {
  if (kind === 'usb_denied') return { text: tr.usbDenied, tone: 'notice-danger' };
  if (kind === 'usb_blocked') return { text: tr.usbBlocked, tone: 'notice-warning' };
  if (kind === 'code_wrong') return { text: tr.codeWrong, tone: 'notice-danger' };
  if (kind === 'code_connection_error') return { text: tr.codeConnectionError, tone: 'notice-warning' };
  if (kind === 'code_response_error') return { text: tr.codeResponseError, tone: 'notice-warning' };
  if (kind === 'code_blocked') return { text: tr.codeBlocked, tone: 'notice-warning' };
  return null;
}

function timeText(now) {
  return now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function dateText(now) {
  return now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function buildNotice(kind) {
  const found = noticeFor(kind);
  const node = element('div', found ? `notice notice-visible ${found.tone}` : 'notice', found ? found.text : '');
  node.setAttribute('role', 'status');
  return node;
}

function buildStatus(view) {
  const status = element('div', view.online ? 'status status-online' : 'status');
  status.append(element('span', 'dot'), element('span', '', view.online ? tr.online : tr.offline));
  return status;
}

export function buildSchoolCorner() {
  const corner = element('div', 'school-corner');
  corner.append(element('span', 'school-dot'), element('span', '', tr.schoolName));
  return corner;
}

function buildTouchHint(show) {
  return show ? element('div', 'footer-hint', tr.touchHint) : null;
}

export function renderLocked(root, view, { onCode }) {
  root.className = 'screen screen-locked';
  const clock = element('div', 'clock-big');
  const date = element('div', 'date');
  const stage = element('div', 'stage');
  const className = element('div', 'class-name', view.className || tr.unnamedClass);
  const daily = createKeypad({ name: 'daily', length: 4, title: tr.codeTitle, label: tr.codeOpen, onSubmit: onCode });
  bindDoubleTap(root);
  root._onDoubleTapOpen = (x, y) => daily.openAt(x, y);
  stage.append(lockIcon(() => daily.openAt()), clock, date, className);
  const hint = buildTouchHint(view.showTouchHint);
  root.replaceChildren(...[buildSchoolCorner(), buildStatus(view), buildNotice(view.notice), stage, hint, ...daily.nodes].filter(Boolean));

  function tick() {
    const now = new Date();
    clock.textContent = timeText(now);
    date.textContent = dateText(now);
    const [x, y] = DRIFT_STEPS[now.getMinutes() % DRIFT_STEPS.length];
    stage.style.transform = `translate(${x}vmin, ${y}vmin)`;
  }

  tick();
  return { tick, open: () => root.classList.add('screen-opening') };
}
