import { guarded, h } from '../dom.js';
import { icon } from './icons.js';
import { openSheet } from './sheet.js';
import { T } from '../i18n/tr.js';

let formCounter = 0;

export function confirmSheet({ title, message, confirmLabel = T.ok, danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const answer = (value) => {
      if (answered) return;
      answered = true;
      resolve(value);
      handle.close();
    };
    const yes = h('button', { type: 'button', class: danger ? 'btn btn-danger-solid' : 'btn btn-primary', onClick: () => answer(true) }, confirmLabel);
    const no = h('button', { type: 'button', class: 'btn', onClick: () => answer(false) }, T.cancel);
    const handle = openSheet({
      title,
      body: message ? h('p', { class: 'muted' }, message) : h('span'),
      footer: [no, yes],
      onClose: () => {
        answered = true;
        resolve(false);
      },
    });
  });
}

export function actionSheet({ title, subtitle, actions }) {
  const rows = actions.map((action) =>
    h('button', {
      type: 'button',
      class: action.danger ? 'item item-press item-danger' : 'item item-press',
      onClick: () => {
        handle.close();
        action.run();
      },
    }, action.icon ? h('span', { class: 'item-icon' }, icon(action.icon)) : null, h('span', { class: 'item-body' }, h('span', { class: 'item-title' }, action.label))));
  const handle = openSheet({ title, subtitle, body: h('div', { class: 'list' }, ...rows) });
  return handle;
}

export function formSheet({ title, subtitle, body, submitLabel = T.save, onSubmit, afterClose, focus = true, danger = false }) {
  formCounter += 1;
  const formId = `sheet-form-${formCounter}`;
  const form = h('form', { id: formId, class: 'stack', novalidate: true }, body);
  const cancel = h('button', { type: 'button', class: 'btn', onClick: () => handle.close() }, T.cancel);
  const submit = h('button', { type: 'submit', form: formId, class: danger ? 'btn btn-danger' : 'btn btn-primary' }, submitLabel);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const done = await guarded(submit, () => onSubmit());
    if (!done) return;
    handle.close();
    if (afterClose) afterClose(done);
  });
  const handle = openSheet({ title, subtitle, body: form, footer: [cancel, submit], focus });
  return handle;
}

export function infoSheet({ title, subtitle, body, closeLabel = T.ok, extra = [] }) {
  const close = h('button', { type: 'button', class: 'btn btn-primary', onClick: () => handle.close() }, closeLabel);
  const handle = openSheet({ title, subtitle, body, footer: [...extra, close] });
  return handle;
}
