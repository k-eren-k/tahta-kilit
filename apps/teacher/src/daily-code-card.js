import { h } from '@tahta/web-kit/dom.js';
import { T } from '@tahta/web-kit/tr.js';

const REFRESH_MS = 5 * 60 * 1000;

export function createDailyCodeCard({ client, onSessionEnd }) {
  const value = h('div', { class: 'daily-code-value' }, '····');
  const node = h('div', { class: 'daily-code', role: 'status' }, h('div', { class: 'daily-code-label' }, T.dailyCode), value, h('div', { class: 'daily-code-hint' }, T.dailyCodeHint));
  let timer = null;

  async function load() {
    try {
      const { code } = await client.get('/v1/teacher/daily-code');
      value.textContent = code;
    } catch (error) {
      if (error.status === 401) onSessionEnd();
    }
  }

  load();
  timer = setInterval(load, REFRESH_MS);
  return { node, stop: () => clearInterval(timer) };
}
