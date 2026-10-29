import { T } from '@tahta/web-kit/tr.js';
import { accountCard } from '@tahta/web-kit/widgets.js';
import { field, h, mount, showError, toast } from '@tahta/web-kit/dom.js';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function numberInput(value) {
  return h('input', { type: 'number', min: '1', max: '720', value: String(value), inputmode: 'numeric' });
}

function timeInput(value) {
  return h('input', { type: 'time', value });
}

function selectedDays(boxes) {
  return boxes.map((box) => box.querySelector('input')).filter((input) => input.checked).map((input) => Number(input.value));
}

export async function renderSettings(root, { client, account }) {
  let settings;
  try {
    ({ settings } = await client.get('/v1/admin/settings'));
  } catch (error) {
    return showError(error);
  }
  const max = numberInput(settings.maxUnlockMinutes);
  const fallback = numberInput(settings.defaultUnlockMinutes);
  const start = timeInput(settings.schoolHours.start);
  const end = timeInput(settings.schoolHours.end);
  const autoLock = timeInput(settings.autoLockAt);
  const dayBoxes = DAY_ORDER.map((day) => h('label', { class: 'day-box' }, h('input', { type: 'checkbox', value: String(day), checked: settings.schoolHours.days.includes(day) }), T.dayNames[day]));
  const submit = h('button', { type: 'submit', class: 'button button-primary action' }, T.save);

  async function save(event) {
    event.preventDefault();
    try {
      await client.patch('/v1/admin/settings', {
        maxUnlockMinutes: Number(max.value),
        defaultUnlockMinutes: Number(fallback.value),
        schoolHours: { start: start.value, end: end.value, days: selectedDays(dayBoxes) },
        autoLockAt: autoLock.value,
      });
      toast(T.settingsSaved);
    } catch (error) {
      showError(error);
    }
  }

  const form = h('form', { class: 'card stack', onSubmit: save },
    h('h2', {}, T.settingsTitle),
    field(T.maxUnlock, max),
    field(T.defaultUnlock, fallback),
    field(T.schoolStart, start),
    field(T.schoolEnd, end),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, T.schoolDays), h('div', { class: 'days' }, ...dayBoxes)),
    h('p', { class: 'muted' }, T.settingsHelp),
    field(T.autoLockAt, autoLock),
    h('p', { class: 'muted' }, T.autoLockHelp),
    submit);
  mount(root, form, accountCard(account));
}
