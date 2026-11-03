import { stepper } from './choices.js';
import { h } from './dom.js';
import { quickMinutes } from './format.js';
import { openSheet } from './sheet.js';
import { T } from './tr.js';

const STEP = 5;

export function openDurationSheet({ title, maximum, selected, onPick }) {
  let handle = null;
  const choose = (minutes) => {
    handle.close();
    onPick(minutes);
  };
  const presets = quickMinutes(maximum).map((minutes) =>
    h('button', { type: 'button', class: 'preset', 'aria-pressed': minutes === selected ? 'true' : 'false', onClick: () => choose(minutes) }, String(minutes), h('small', {}, T.minutesShort)));
  const go = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, T.unlockFor(selected));
  const custom = stepper({
    value: selected,
    min: Math.min(STEP, maximum),
    max: maximum,
    step: STEP,
    unit: T.minutesShort,
    onChange: (value) => {
      go.textContent = T.unlockFor(value);
    },
  });
  go.textContent = T.unlockFor(custom.value);
  go.addEventListener('click', () => choose(custom.value));
  const body = h('div', { class: 'stack' }, h('div', { class: 'presets' }, ...presets), h('p', { class: 'field-label' }, T.customDuration), custom.node, go);
  handle = openSheet({ title: T.durationTitle, subtitle: title, body });
  return handle;
}
