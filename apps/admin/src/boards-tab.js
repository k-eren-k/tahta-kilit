import { createBoardScreen } from '@tahta/web-kit/board-screen.js';
import { h } from '@tahta/web-kit/dom.js';
import { actionSheet } from '@tahta/web-kit/sheets.js';
import { toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { emptyState } from '@tahta/web-kit/widgets.js';
import { createBoardActions } from './board-actions.js';
import { openPairSheet, openRenameSheet } from './board-sheets.js';
import { openRemovalSheet } from './removal-sheet.js';

const LIST_PATH = '/v1/admin/boards';

export function renderBoards(screen, { client, context, onSessionEnd }) {
  const actions = createBoardActions({ client, onSessionEnd });
  let controller = null;

  const heading = h('h3', { class: 'section-label' }, A.tabBoards);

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
    const remove = () => openRemovalSheet({
      board: view,
      onSessionEnd,
      onRemove: async (code) => {
        await actions.uninstall(view.id, code);
        toast(A.removeSent);
        controller.refresh();
      },
    });
    actionSheet({
      title: view.className,
      actions: [
        { label: A.rename, icon: 'edit', run: () => openRenameSheet({ board: view, onRename: rename }) },
        { label: A.removeBoard, icon: 'trash', danger: true, run: remove },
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
    top: [heading],
    tool: { describe: () => ({ icon: 'more', label: T.more }), run: openMenu },
    renderEmpty: () => emptyState({ title: T.noBoards, text: A.noBoardsHelp }),
  });
  context.fab({ icon: 'plus', label: A.addBoard, onClick: openPair });
  if (context.params.filter) controller.setFilter(context.params.filter);
  if (context.params.action === 'add') openPair();
  return () => controller.stop();
}
