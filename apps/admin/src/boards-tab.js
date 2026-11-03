import { createBoardScreen } from '@tahta/web-kit/board-screen.js';
import { h } from '@tahta/web-kit/dom.js';
import { icon } from '@tahta/web-kit/icons.js';
import { actionSheet } from '@tahta/web-kit/sheets.js';
import { toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { emptyState } from '@tahta/web-kit/widgets.js';
import { createBoardActions } from './board-actions.js';
import { openPairSheet, openRenameSheet } from './board-sheets.js';

const LIST_PATH = '/v1/admin/boards';
const SETTINGS_PATH = '/v1/admin/settings';
const SETTINGS_TTL_MS = 60_000;

function limitsOf(response) {
  const settings = response && response.settings;
  return settings ? { defaultUnlockMinutes: settings.defaultUnlockMinutes, maxUnlockMinutes: settings.maxUnlockMinutes } : {};
}

export function renderBoards(screen, { client, context, onSessionEnd }) {
  const actions = createBoardActions({ client, onSessionEnd });
  let settings = client.peek(SETTINGS_PATH);
  let settingsAt = 0;
  let controller = null;

  async function currentSettings() {
    if (settings && Date.now() - settingsAt < SETTINGS_TTL_MS) return settings;
    try {
      settings = await client.get(SETTINGS_PATH);
      settingsAt = Date.now();
    } catch (error) {
      if (error.status === 401) throw error;
    }
    return settings;
  }

  const bulkText = h('span');
  const bulkBar = h('div', { class: 'bulk-bar', hidden: true }, bulkText, h('button', { type: 'button', class: 'btn btn-danger btn-small', onClick: lockAll }, icon('lock'), A.lockAll));

  async function lockAll() {
    const ids = controller.views().filter((view) => view.status === 'unlocked').map((view) => view.id);
    if (await actions.lockAll()) controller.markLocking(ids);
  }

  function openPair() {
    openPairSheet({
      onSessionEnd,
      onPair: async (code, className) => {
        const result = await actions.pair(code, className);
        toast(A.boardAdded);
        controller.refresh();
        return result;
      },
    });
  }

  function openMenu(view) {
    const rename = async (className) => {
      const done = await actions.rename(view.id, className);
      if (done) controller.refresh();
      return done;
    };
    const remove = async () => {
      if (await actions.remove(view)) controller.refresh();
    };
    actionSheet({
      title: view.className,
      actions: [
        { label: A.rename, icon: 'edit', run: () => openRenameSheet({ board: view, onRename: rename }) },
        { label: T.delete, icon: 'trash', danger: true, run: remove },
      ],
    });
  }

  controller = createBoardScreen(screen, {
    client,
    onSessionEnd,
    listPath: LIST_PATH,
    commandPath: (id, type) => `${LIST_PATH}/${id}/${type}`,
    preferenceKey: 'tahtakilit.admin',
    searchThreshold: 5,
    top: [bulkBar],
    fetchData: async () => {
      const [data, current] = await Promise.all([client.get(LIST_PATH), currentSettings()]);
      return { ...data, ...limitsOf(current) };
    },
    peekData: () => {
      const data = client.peek(LIST_PATH);
      return data ? { ...data, ...limitsOf(settings) } : null;
    },
    tool: { describe: () => ({ icon: 'more', label: T.more }), run: openMenu },
    onDraw: (views, counts) => {
      bulkBar.hidden = counts.unlocked === 0;
      bulkText.textContent = A.openBoards(counts.unlocked);
    },
    renderEmpty: () => emptyState({ title: T.noBoards, text: A.noBoardsHelp }),
  });
  context.fab({ icon: 'plus', label: A.addBoard, onClick: openPair });
  if (context.params.filter) controller.setFilter(context.params.filter);
  if (context.params.action === 'add') openPair();
  return () => controller.stop();
}
