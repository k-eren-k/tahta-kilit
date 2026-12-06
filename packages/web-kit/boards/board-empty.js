import { h } from '../dom.js';
import { T } from '../i18n/tr.js';
import { emptyState, failureState } from '../components/widgets.js';

export function createEmptyHost({ renderEmpty, onRetry }) {
  const node = h('div');
  let key = '';
  return {
    node,
    update(total, shown) {
      const next = shown > 0 ? 'ok' : total === 0 ? 'none' : 'filtered';
      if (next === key) return;
      key = next;
      if (next === 'ok') return node.replaceChildren();
      const content = next === 'none' ? (renderEmpty ? renderEmpty() : emptyState({ title: T.noBoards })) : emptyState({ iconName: 'search', title: T.noResults });
      node.replaceChildren(content);
    },
    failure(error) {
      key = 'failed';
      node.replaceChildren(failureState(error, onRetry));
    },
  };
}
