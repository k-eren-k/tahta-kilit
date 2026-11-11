import { h } from '@tahta/web-kit/dom.js';
import { icon } from '@tahta/web-kit/icons.js';
import { T } from '@tahta/web-kit/tr.js';

const REFRESH_MS = 5 * 60 * 1000;

export function createDailyCodeCard({ client, onSessionEnd }) {
  const value = h('div', { class: 'daily-code-value', 'aria-label': T.dailyCode }, ...Array.from({ length: 4 }, () => h('span', { class: 'daily-code-digit' }, '·')));
  const label = h('div', { class: 'daily-code-label' }, T.dailyCode);
  const node = h(
    'section',
    { class: 'daily-code', role: 'status' },
    h('div', { class: 'daily-code-heading' }, h('span', { class: 'daily-code-icon' }, icon('key')), label),
    value,
    h('div', { class: 'daily-code-hint' }, T.dailyCodeHint),
  );
  let timer = null;

  async function load() {
    try {
      const { code } = await client.get('/v1/teacher/daily-code');
      const digits = Array.from(String(code));
      value.replaceChildren(...digits.map((digit) => h('span', { class: 'daily-code-digit' }, digit)));
      value.setAttribute('aria-label', `${T.dailyCode}: ${digits.join(' ')}`);
    } catch (error) {
      if (error.status === 401) onSessionEnd();
    }
  }

  load();
  timer = setInterval(load, REFRESH_MS);
  return { node, stop: () => clearInterval(timer) };
}
