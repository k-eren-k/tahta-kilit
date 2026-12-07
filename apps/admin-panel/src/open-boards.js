import { h } from '@tahta/web-kit/dom.js';
import { icon } from '@tahta/web-kit/icons.js';
import { createKeyedList } from '@tahta/web-kit/list.js';
import { iconBadge } from '@tahta/web-kit/rows.js';
import { T } from '@tahta/web-kit/tr.js';

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function createRow({ onLock }) {
  return function create() {
    let view = null;
    const title = h('span', { class: 'item-title' });
    const sub = h('span', { class: 'item-sub' });
    const lock = h('button', { type: 'button', class: 'btn btn-danger btn-small', onClick: () => onLock(view) }, icon('lock'), T.lock);
    const closing = h('span', { class: 'status status-busy' }, T.statusClosing);
    const tail = h('span', { class: 'item-tail' });
    const node = h('div', { class: 'item' }, iconBadge('unlock', 'good'), h('span', { class: 'item-body' }, title, sub), tail);

    function update(next) {
      view = next;
      setText(title, view.className);
      const wanted = view.busy ? closing : lock;
      if (tail.firstChild !== wanted) tail.replaceChildren(wanted);
      setText(sub, view.busy ? T.statusClosing : T.openUntilLocked);
    }

    return { node, update, destroy: () => {} };
  };
}

export function createOpenBoards({ onLock }) {
  const node = h('div', { class: 'list', hidden: true });
  const list = createKeyedList(node, { key: (view) => view.id, create: createRow({ onLock }) });
  return {
    node,
    set(views) {
      list.set(views);
      node.hidden = views.length === 0;
    },
    clear: () => list.clear(),
  };
}
