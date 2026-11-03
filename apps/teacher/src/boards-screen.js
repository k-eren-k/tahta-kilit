import { createBoardScreen } from '@tahta/web-kit/board-screen.js';
import { T } from '@tahta/web-kit/tr.js';
import { emptyState } from '@tahta/web-kit/widgets.js';

const SEARCH_THRESHOLD = 5;

export function renderBoards(screen, { client, onSessionEnd }) {
  const controller = createBoardScreen(screen, {
    client,
    onSessionEnd,
    listPath: '/v1/teacher/boards',
    commandPath: (id, type) => `/v1/teacher/boards/${id}/${type}`,
    preferenceKey: 'tahtakilit.teacher',
    useFavorites: true,
    searchThreshold: SEARCH_THRESHOLD,
    renderEmpty: () => emptyState({ title: T.noBoards, text: T.noBoardsTeacher }),
  });
  return () => controller.stop();
}
