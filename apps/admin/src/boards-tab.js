import { createBoardScreen } from '@tahta/web-kit/board-screen.js';
import { h } from '@tahta/web-kit/dom.js';
import { icon } from '@tahta/web-kit/icons.js';
import { actionSheet, confirmSheet } from '@tahta/web-kit/sheets.js';
import { showError, toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { emptyState } from '@tahta/web-kit/widgets.js';
import { createBoardActions } from './board-actions.js';
import { openPairSheet, openRenameSheet, openUninstallSheet } from './board-sheets.js';

const LIST_PATH = '/v1/admin/boards';

export function renderBoards(screen, { client, context, onSessionEnd }) {
  const actions = createBoardActions({ client, onSessionEnd });
  let controller = null;

  const heading = h('div', { class: 'row-between' },
    h('h3', { class: 'section-label' }, A.tabBoards),
    h('button', {
      type: 'button',
      class: 'btn btn-tonal',
      onClick: async () => {
        if (!(await confirmSheet({ title: A.updateAll, message: A.updateConfirmText, confirmLabel: A.updateBoard }))) return;
        try {
          const done = await actions.updateAll({});
          if (done) {
            toast(A.updateAllDone);
            controller.track(done.commands || [], 'update');
          }
        } catch (error) {
          if (error.status === 401) onSessionEnd();
          else showError(error);
        }
      },
    }, icon('download'), A.updateAll),
  );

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
    const uninstall = async (code) => {
      const done = await actions.uninstall(view.id, code);
      if (done) {
        toast(A.uninstallBoardDone);
        controller.track([{ boardId: view.id, commandId: done.commandId }], 'uninstall');
      }
      return done;
    };
    const updateOne = async () => {
      if (!(await confirmSheet({ title: A.updateBoard, message: `${view.className}. ${A.updateConfirmText}`, confirmLabel: A.updateBoard }))) return;
      try {
        const done = await actions.update(view.id, {});
        if (done) {
          toast(A.updateSent);
          controller.track([{ boardId: view.id, commandId: done.commandId }], 'update');
        }
      } catch (error) {
        if (error.status === 401) onSessionEnd();
        else showError(error);
      }
    };
    actionSheet({
      title: view.className,
      actions: [
        { label: A.rename, icon: 'edit', run: () => openRenameSheet({ board: view, onRename: rename }) },
        { label: A.updateBoard, icon: 'download', run: updateOne },
        { label: A.uninstallBoard, icon: 'power', run: () => openUninstallSheet({ board: view, onUninstall: uninstall, onSessionEnd }) },
        { label: T.delete, icon: 'trash', danger: true, run: async () => { if (await actions.remove(view)) controller.refresh(); } },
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
