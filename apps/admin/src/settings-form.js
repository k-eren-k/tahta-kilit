import { dayPicker, stepper } from '@tahta/web-kit/choices.js';
import { h } from '@tahta/web-kit/dom.js';
import { field, fieldGroup, textInput } from '@tahta/web-kit/forms.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { sectionLabel } from '@tahta/web-kit/widgets.js';

const STEP = 5;
const LIMIT = 720;

function minutesStepper(value, onChange) {
  return stepper({ value, min: STEP, max: LIMIT, step: STEP, unit: T.minutesShort, onChange });
}

function timeInput(value, name, onChange) {
  const input = textInput({ type: 'time', value, name });
  input.addEventListener('input', onChange);
  return input;
}

function card(...children) {
  return h('div', { class: 'card card-pad stack' }, ...children);
}

export function createSettingsForm(settings, onChange) {
  const max = minutesStepper(settings.maxUnlockMinutes, (value) => {
    if (fallback.value > value) fallback.value = value;
    onChange();
  });
  const fallback = minutesStepper(settings.defaultUnlockMinutes, (value) => {
    if (value > max.value) fallback.value = max.value;
    onChange();
  });
  const start = timeInput(settings.schoolHours.start, 'schoolStart', onChange);
  const end = timeInput(settings.schoolHours.end, 'schoolEnd', onChange);
  const autoLock = timeInput(settings.autoLockAt, 'autoLockAt', onChange);
  const days = dayPicker(settings.schoolHours.days, onChange);

  const node = h('div', { class: 'stack' },
    sectionLabel(A.unlockTimes),
    card(fieldGroup(A.maxUnlock, max.node), fieldGroup(A.defaultUnlock, fallback.node)),
    sectionLabel(A.schoolHoursTitle),
    card(h('div', { class: 'row' }, field(A.schoolStart, start), field(A.schoolEnd, end)), fieldGroup(A.schoolDays, days.node), h('p', { class: 'muted' }, A.settingsHelp)),
    sectionLabel(A.autoLockTitle),
    card(field(A.autoLockAt, autoLock), h('p', { class: 'muted' }, A.autoLockHelp)));

  return {
    node,
    read: () => ({ max: max.value, fallback: fallback.value, start: start.value, end: end.value, days: days.value, autoLockAt: autoLock.value }),
  };
}

export function toRequest(values) {
  return {
    maxUnlockMinutes: values.max,
    defaultUnlockMinutes: values.fallback,
    schoolHours: { start: values.start, end: values.end, days: values.days },
    autoLockAt: values.autoLockAt,
  };
}

export function validateValues(values) {
  if (!values.start || !values.end || !values.autoLockAt) return T.required;
  if (values.days.length === 0) return A.daysRequired;
  return '';
}
