import { segmented } from '@tahta/web-kit/choices.js';
import { h } from '@tahta/web-kit/dom.js';
import { A } from '@tahta/web-kit/tr-admin.js';
import { renderKeys } from './keys.js';
import { renderTeachers } from './teachers.js';

const SEGMENTS = [
  { id: 'teachers', label: A.segmentTeachers, render: renderTeachers },
  { id: 'keys', label: A.segmentKeys, render: renderKeys },
];

let remembered = 'teachers';

export function renderPeople(screen, deps) {
  const host = h('div', { class: 'stack' });
  let stop = null;

  function show(id) {
    remembered = id;
    if (stop) stop();
    host.replaceChildren();
    stop = SEGMENTS.find((segment) => segment.id === id).render(host, deps) || null;
  }

  const requested = deps.context.params.segment;
  const initial = SEGMENTS.some((segment) => segment.id === requested) ? requested : remembered;
  screen.append(segmented(SEGMENTS, initial, show), host);
  show(initial);
  return () => {
    if (stop) stop();
  };
}
