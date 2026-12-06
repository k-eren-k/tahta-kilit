import { h } from '../dom.js';
import { T } from '../i18n/tr.js';

let current = null;
let hideTimer = null;
let removeTimer = null;

export function errorMessage(error) {
  if (error && error.code === 'offline') return T.offlineError;
  if (error && error.code === 'timeout') return T.timeoutError;
  const message = error && error.message;
  const text = error?.code === 'invalid_response' ? 'Sunucu beklenen yanıtı vermedi.' : (message && message !== error.code ? message : T.genericError);
  return error?.requestId ? `${text} İstek ${error.requestId}` : text;
}

function dismiss(node) {
  node.classList.remove('is-open');
  removeTimer = setTimeout(() => node.remove(), 300);
}

export function toast(message, kind = 'info') {
  const tone = kind === 'success' ? 'good' : kind;
  clearTimeout(hideTimer);
  clearTimeout(removeTimer);
  if (current) current.remove();
  const node = h('div', { class: `toast toast-${tone}`, role: kind === 'error' ? 'alert' : 'status' }, message);
  document.body.append(node);
  current = node;
  requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('is-open')));
  hideTimer = setTimeout(() => dismiss(node), kind === 'error' ? 4500 : 2600);
}

export function showError(error) {
  toast(errorMessage(error), 'error');
}
