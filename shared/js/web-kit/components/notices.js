import { h } from '../dom.js';
import { icon } from './icons.js';
import { errorMessage } from './toast.js';
import { T } from '../i18n/tr.js';

export function createConnectionNotice(onRetry) {
  const node = h('div');
  return {
    node,
    show(error) {
      if (!error || error.status === 401) return node.replaceChildren();
      const network = error.code === 'offline' || error.code === 'timeout';
      node.replaceChildren(h('div', { class: 'notice notice-warn fade-in', role: 'status' }, icon('offline'), h('span', { class: 'grow' }, network ? T.connectionProblem : errorMessage(error)), h('button', { type: 'button', class: 'btn btn-small', onClick: onRetry }, T.retry)));
    },
  };
}
