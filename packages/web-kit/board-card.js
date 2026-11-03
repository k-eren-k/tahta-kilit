import { canExtend, EXTEND_STEP_MINUTES } from './board-view.js';
import { h } from './dom.js';
import { clockTime, countdownText, relativeTime } from './format.js';
import { icon } from './icons.js';
import { onTick } from './ticker.js';
import { T } from './tr.js';

const STATUS_TEXT = { locked: T.statusLocked, unlocked: T.statusUnlocked, offline: T.statusOffline };

function statusInfo(view) {
  if (view.busy === 'opening') return { text: T.statusOpening, tone: 'busy' };
  if (view.busy === 'closing') return { text: T.statusClosing, tone: 'busy' };
  return { text: STATUS_TEXT[view.status], tone: view.status };
}

export function createBoardCard({ clock, getMinutes, getMaximum, actions, tool }) {
  return function create() {
    let view = null;
    let signature = '';
    let toolKey = '';
    let mode = '';
    const name = h('h3', { class: 'board-name' });
    const chip = h('span', { class: 'status', 'aria-live': 'polite' });
    const toolButton = tool ? h('button', { type: 'button', class: 'board-tool', onClick: () => tool.run(view) }) : null;
    const info = h('div', { class: 'board-info' });
    const buttons = h('div', { class: 'board-actions' });
    const node = h('article', { class: 'board' }, h('div', { class: 'board-head' }, name, chip, toolButton), info, buttons);
    const countdown = h('span', { class: 'countdown' });
    const until = h('span', { class: 'board-until' });
    const note = h('span', { class: 'board-note' });

    function setText(element, text) {
      if (element.textContent !== text) element.textContent = text;
    }

    function tick() {
      if (!view || view.status !== 'unlocked' || !view.until) return;
      const left = view.until - clock.now();
      if (left <= 0 && !view.busy) return actions.expired(view);
      setText(countdown, countdownText(left));
    }

    function drawInfo() {
      if (view.status === 'unlocked' && view.until) {
        if (mode !== 'timer') info.replaceChildren(countdown, until);
        mode = 'timer';
        countdown.className = view.busy ? 'countdown countdown-busy' : 'countdown';
        setText(until, `${T.endsAt} ${clockTime(view.until)}`);
        return tick();
      }
      if (mode !== 'note') info.replaceChildren(note);
      mode = 'note';
      const seen = `${T.lastSeen}: ${relativeTime(view.lastSeenAt, clock.now())}`;
      setText(note, view.status === 'offline' ? `${T.offlineHint} ${seen}` : seen);
    }

    function drawActions() {
      const minutes = getMinutes();
      const extendable = view.until ? canExtend(view.until, clock.now(), getMaximum()) : false;
      const key = [view.status, view.busy, minutes, extendable].join('|');
      if (key === signature) return;
      signature = key;
      const busy = Boolean(view.busy);
      if (view.status === 'unlocked') {
        buttons.replaceChildren(
          h('button', { type: 'button', class: 'btn btn-danger', disabled: busy, onClick: () => actions.lock(view) }, icon('lock'), T.lock),
          h('button', { type: 'button', class: 'btn btn-tonal', disabled: busy || !extendable, onClick: () => actions.extend(view) }, T.extendBy(EXTEND_STEP_MINUTES)),
        );
        return;
      }
      const offline = view.status === 'offline';
      buttons.replaceChildren(
        h('button', { type: 'button', class: 'btn btn-primary', disabled: offline || busy, onClick: () => actions.unlock(view, getMinutes()) }, icon('unlock'), T.unlockFor(minutes)),
        h('button', { type: 'button', class: 'btn btn-tonal btn-icon', 'aria-label': T.chooseDuration, title: T.chooseDuration, disabled: offline || busy, onClick: () => actions.pick(view) }, icon('clock')),
      );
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

    const stop = onTick(tick);
    return { node, update, destroy: stop };
  };
}
