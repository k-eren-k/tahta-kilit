import { tr } from './tr.js';
import { encodeQr, qrToSvg } from './qr.js';
import { submitCode, subscribe } from './transport.js';
import { element } from './dom.js';
import { buildSchoolCorner, renderLocked } from './locked.js';
import { lockDownPage } from './hardening.js';

const root = document.getElementById('screen');
const CLOCK_MS = 5000;
let lastKey = '';
let lockedUi = null;

function qrNode(code) {
  const holder = element('div', 'qr');
  holder.setAttribute('role', 'img');
  holder.setAttribute('aria-label', tr.qrAlt);
  const svg = new DOMParser().parseFromString(qrToSvg(encodeQr(`${tr.qrPrefix}${code}`)), 'image/svg+xml').documentElement;
  holder.append(document.importNode(svg, true));
  return holder;
}

function stepsNode() {
  const list = element('ol', 'steps');
  tr.pairingSteps.forEach((step) => list.append(element('li', '', step)));
  return list;
}

function renderPairing(view) {
  root.className = 'screen screen-pairing';
  lockedUi = null;
  const hasCode = Boolean(view.code);
  const details = element('div', 'pairing-details');
  details.append(
    element('h1', 'pairing-title', tr.pairingTitle),
    stepsNode(),
    element('div', 'pairing-label', tr.codeLabel),
    element('div', 'pairing-code', view.code || tr.waitingCode),
    element('p', 'pairing-help', hasCode ? tr.pairingRenew : tr.connecting),
  );
  const layout = element('div', 'pairing-layout');
  if (hasCode) layout.append(qrNode(view.code));
  layout.append(details);
  root.replaceChildren(buildSchoolCorner(), layout);
}

function render(view) {
  const key = JSON.stringify(view);
  if (key === lastKey) return;
  lastKey = key;
  if (view.screen === 'pairing') return renderPairing(view);
  if (view.screen === 'unlocked') {
    if (lockedUi) lockedUi.open();
    else root.className = 'screen screen-locked screen-opening';
    return;
  }
  lockedUi = renderLocked(root, view, { onCode: submitCode });
}

function tickClock() {
  if (lockedUi) lockedUi.tick();
}

lockDownPage();
subscribe(render);
setInterval(tickClock, CLOCK_MS);
