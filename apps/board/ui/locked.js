import { element, svgElement } from './dom.js';
import { tr } from './tr.js';

const DRIFT_STEPS = [[0, 0], [1.6, -1.2], [-1.4, 1.5], [1.2, 1.8], [-1.8, -1.4]];

function lockIcon() {
  const svg = svgElement('svg', { viewBox: '0 0 48 56', class: 'lock-icon', 'aria-hidden': 'true' });
  svg.append(
    svgElement('rect', { x: 6, y: 22, width: 36, height: 30, rx: 7, fill: 'currentColor' }),
    svgElement('path', { class: 'shackle', d: 'M14 22v-6a10 10 0 0 1 20 0v6', fill: 'none', stroke: 'currentColor', 'stroke-width': 5, 'stroke-linecap': 'round' }),
    svgElement('circle', { cx: 24, cy: 37, r: 4, fill: '#0b1020' }),
  );
  return svg;
}

function noticeFor(kind) {
  if (kind === 'usb_denied') return { text: tr.usbDenied, tone: 'notice-danger' };
  if (kind === 'usb_blocked') return { text: tr.usbBlocked, tone: 'notice-warning' };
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
  status.append(
    element('span', 'dot'),
    element('span', '', view.online ? tr.online : tr.offline),
  );
  return status;
}

export function renderLocked(root, view) {
  root.className = 'screen screen-locked';
  const bg = element('div', 'ambient');
  bg.append(element('span', 'blob blob-a'), element('span', 'blob blob-b'), element('span', 'blob blob-c'));
  const clock = element('div', 'clock-big');
  const date = element('div', 'date');
  const iconWrap = element('div', 'lock-wrap');
  iconWrap.append(element('span', 'pulse-ring'), lockIcon());
  const stage = element('div', 'stage');
  const className = element('div', 'class-name', view.className || tr.unnamedClass);
  const footer = element('div', 'footer');
  footer.append(buildStatus(view), element('div', 'hint', tr.lockedHint));
  stage.append(iconWrap, clock, date, className);
  root.replaceChildren(buildNotice(view.notice), bg, stage, footer);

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