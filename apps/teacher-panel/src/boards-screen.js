import { createBoardScreen } from '@tahta/web-kit/board-screen.js';
import { T } from '@tahta/web-kit/tr.js';
import { h } from '@tahta/web-kit/dom.js';
import { emptyState, sectionLabel } from '@tahta/web-kit/widgets.js';
import { createDailyCodeCard } from './daily-code-card.js';

const SEARCH_THRESHOLD = 5;

export function renderBoards(screen, { client, onSessionEnd }) {
  const card = createDailyCodeCard({ client, onSessionEnd });
  const heading = sectionLabel(T.boards);
  const list = h('div', { class: 'stack' });
  screen.append(card.node, heading, list);
  const controller = createBoardScreen(list, {
    client,
    onSessionEnd,
    listPath: '/v1/teacher/boards',
    commandPath: (id, type) => `/v1/teacher/boards/${id}/${type}`,
    preferenceKey: 'tahtakilit.teacher',
    useFavorites: true,
    searchThreshold: SEARCH_THRESHOLD,
    renderEmpty: () => emptyState({ title: T.noBoards, text: T.noBoardsTeacher }),
  });
  return () => {
    card.stop();
    controller.stop();
  };
}
