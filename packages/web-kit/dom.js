import { T } from './tr.js';

const PROPERTY_NAMES = new Set(['value', 'checked', 'disabled', 'selected']);

export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props || {})) {
    if (name === 'class') node.className = value;
    else if (name.startsWith('on')) node.addEventListener(name.slice(2).toLowerCase(), value);
    else if (PROPERTY_NAMES.has(name)) node[name] = value;
    else if (value !== false && value !== null && value !== undefined) node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function mount(root, ...nodes) {
  root.replaceChildren(...nodes);
}

export function toast(message, kind = 'info') {
  const node = h('div', { class: `toast toast-${kind}`, role: 'status' }, message);
  document.body.append(node);
  setTimeout(() => node.remove(), 3500);
}

export function showError(error) {
  toast(error.code === 'offline' ? T.offlineError : error.message || T.genericError, 'error');
}

export function field(label, input) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input);
}

export function dialog(title, body, actions) {
  const node = h('dialog', { class: 'dialog' }, h('h2', {}, title), body, h('div', { class: 'row' }, actions));
  document.body.append(node);
  node.addEventListener('close', () => node.remove());
  node.showModal();
  return node;
}

export function confirmDialog(message) {
  return new Promise((resolve) => {
    const yes = h('button', { class: 'button button-danger action', onClick: () => finish(true) }, T.ok);
    const no = h('button', { class: 'button', onClick: () => finish(false) }, T.cancel);
    const node = dialog(message, h('div'), [no, yes]);
    function finish(answer) {
      node.close();
      resolve(answer);
    }
    node.addEventListener('cancel', () => resolve(false));
  });
}

export function watchConnectivity() {
  const banner = h('div', { class: 'offline-banner', role: 'alert' }, T.offlineBanner);
  document.body.prepend(banner);
  const update = () => document.body.classList.toggle('is-offline', !navigator.onLine);
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

export function formatTime(milliseconds) {
  return milliseconds ? new Date(milliseconds).toLocaleString('tr-TR') : '-';
}
