import { h } from '../dom.js';
import { relativeTime } from '../format.js';
import { icon } from '../components/icons.js';
import { T } from '../i18n/tr.js';

const STATUS_TEXT = { locked: T.statusLocked, unlocked: T.statusUnlocked, offline: T.statusOffline };

function statusInfo(view) {
  if (view.busy === 'updating') return { text: T.statusUpdating, tone: 'busy' };
  if (view.busy === 'removing') return { text: T.statusRemoving, tone: 'busy' };
  if (view.busy === 'opening') return { text: T.statusOpening, tone: 'busy' };
  if (view.busy === 'closing') return { text: T.statusClosing, tone: 'busy' };
  return { text: STATUS_TEXT[view.status], tone: view.status };
}

export function createBoardCard({ clock, actions, tool }) {
  return function create() {
    let view = null;
    let toolKey = '';
    const name = h('h3', { class: 'board-name' });
    const chip = h('span', { class: 'status', 'aria-live': 'polite' });
    const toolButton = tool ? h('button', { type: 'button', class: 'board-tool', onClick: () => tool.run(view) }) : null;
    const buttons = h('div', { class: 'board-actions' });
    const note = h('span', { class: 'board-note' });
    const info = h('div', { class: 'board-info' }, icon('clock'), note);
    const identity = h('div', { class: 'board-identity' }, h('div', { class: 'board-title-row' }, name, chip), info);
    const node = h(
      'article',
      { class: 'board' },
      h('div', { class: 'board-head' }, h('span', { class: 'board-symbol' }, icon('boards')), identity, toolButton),
      h('div', { class: 'board-footer' }, buttons),
    );
    let signature = '';

    function setText(element, text) {
      if (element.textContent !== text) element.textContent = text;
    }

    function drawInfo() {
      if (view.commandStatus === 'offered') return setText(note, T.commandOffered);
      if (view.commandStatus === 'scheduled') return setText(note, T.commandScheduled);
      if (view.screen?.applied === false || (view.screen?.screen && view.status !== 'offline' && view.screen.screen !== view.status)) {
        return setText(note, T.boardWindowPending);
      }
      if (view.status === 'unlocked') return setText(note, T.openUntilLocked);
      const seen = `${T.lastSeen}: ${relativeTime(view.lastSeenAt, clock.now())}`;
      setText(note, view.status === 'offline' ? `${T.offlineHint} ${seen}` : seen);
    }

    function drawActions() {
      const key = [view.status, view.busy].join('|');
      if (key === signature) return;
      signature = key;
      const busy = Boolean(view.busy);
      if (view.status === 'unlocked') {
        buttons.replaceChildren(h('button', { type: 'button', class: 'btn btn-danger', disabled: busy, onClick: () => actions.lock(view) }, icon('lock'), T.lock));
        return;
      }
      const offline = view.status === 'offline';
      buttons.replaceChildren(h('button', { type: 'button', class: 'btn btn-primary', disabled: offline || busy, onClick: () => actions.unlock(view) }, icon('unlock'), T.unlock));
    }

    function drawTool() {
      if (!toolButton) return;
      const state = tool.describe(view);
      const key = `${state.icon}|${state.label}|${state.pressed}`;
      if (key === toolKey) return;
      toolKey = key;
      toolButton.replaceChildren(icon(state.icon));
      toolButton.setAttribute('aria-label', state.label);
      if (state.pressed === undefined) toolButton.removeAttribute('aria-pressed');
      else toolButton.setAttribute('aria-pressed', state.pressed ? 'true' : 'false');
    }

    function update(next) {
      view = next;
      const accent = view.busy ? 'busy' : view.status;
      const classes = `board board-${accent}`;
      if (node.className !== classes) node.className = classes;
      setText(name, view.className);
      const state = statusInfo(view);
      const chipClass = `status status-${state.tone}`;
      if (chip.className !== chipClass) chip.className = chipClass;
      setText(chip, state.text);
      drawInfo();
      drawActions();
      drawTool();
    }

    return { node, update, destroy: () => {} };
  };
}
