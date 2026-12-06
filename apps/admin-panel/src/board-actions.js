import { confirmSheet } from '@tahta/web-kit/sheets.js';
import { toast } from '@tahta/web-kit/toast.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { T } from '@tahta/web-kit/tr.js';
import { createAttempt } from './requests.js';

const BOARDS_PATH = '/v1/admin/boards';

export function createBoardActions({ client, onSessionEnd }) {
  const attempt = createAttempt(onSessionEnd);

  async function confirmed(options, task, doneText) {
    if (!(await confirmSheet(options))) return false;
    const done = await attempt(task);
    if (done && doneText) toast(doneText);
    return done;
  }

  return {
    lock: (id) => attempt(() => client.postCommand(`${BOARDS_PATH}/${id}/lock`, {})),
    lockAll: () => confirmed({ title: A.lockAllAsk, confirmLabel: T.lock, danger: true }, () => client.postCommand(`${BOARDS_PATH}/lock-all`, {}), A.lockAllDone),
    rename: (id, className) => attempt(() => client.patch(`${BOARDS_PATH}/${id}`, { className })),
    pair: (code, className) => client.post(`${BOARDS_PATH}/pair`, { code, className }),
    uninstall: (id, code) => client.postCommand(`${BOARDS_PATH}/${id}/uninstall`, { code }),
    update: (id, payload) => client.postCommand(`${BOARDS_PATH}/${id}/update`, payload),
    updateAll: (payload) => client.postCommand(`${BOARDS_PATH}/update-all`, payload),
    remove: (board) => confirmed({ title: A.deleteBoardTitle, message: `${board.className}. ${A.deleteBoardText}`, confirmLabel: T.delete, danger: true }, () => client.remove(`${BOARDS_PATH}/${board.id}`), A.boardDeleted),
  };
}
