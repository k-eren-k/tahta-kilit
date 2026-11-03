import { h } from '@tahta/web-kit/dom.js';
import { clockTime, countdownText } from '@tahta/web-kit/format.js';
import { icon } from '@tahta/web-kit/icons.js';
import { createKeyedList } from '@tahta/web-kit/list.js';
import { iconBadge } from '@tahta/web-kit/rows.js';
import { onTick } from '@tahta/web-kit/ticker.js';
import { T } from '@tahta/web-kit/tr.js';

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function createRow({ clock, onLock }) {
  return function create() {
    let view = null;
    const title = h('span', { class: 'item-title' });
    const sub = h('span', { class: 'item-sub' });
    const lock = h('button', { type: 'button', class: 'btn btn-danger btn-small', onClick: () => onLock(view) }, icon('lock'), T.lock);
    const closing = h('span', { class: 'status status-busy' }, T.statusClosing);
    const tail = h('span', { class: 'item-tail' });
    const node = h('div', { class: 'item' }, iconBadge('unlock', 'good'), h('span', { class: 'item-body' }, title, sub), tail);

    function tick() {
      if (!view) return;
      if (view.busy || !view.until) return setText(sub, T.statusClosing);
      setText(sub, `${countdownText(view.until - clock.now())} · ${T.endsAt} ${clockTime(view.until)}`);
    }

    function update(next) {
      view = next;
      setText(title, view.className);
      const wanted = view.busy ? closing : lock;
      if (tail.firstChild !== wanted) tail.replaceChildren(wanted);
      tick();
    }

    return { node, update, destroy: onTick(tick) };
  };
}

export function createOpenBoards({ clock, onLock }) {
  const node = h('div', { class: 'list', hidden: true });
  const list = createKeyedList(node, { key: (view) => view.id, create: createRow({ clock, onLock }) });
  return {
    node,
    set(views) {
      list.set(views);
      node.hidden = views.length === 0;
    },
    clear: () => list.clear(),
  };
}
