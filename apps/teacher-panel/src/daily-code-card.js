import { copyText } from '@tahta/web-kit/clipboard.js';
import { h } from '@tahta/web-kit/dom.js';
import { icon } from '@tahta/web-kit/icons.js';
import { toast } from '@tahta/web-kit/toast.js';
import { T } from '@tahta/web-kit/tr.js';

const REFRESH_MS = 5 * 60 * 1000;
const CACHE_KEY = 'tahtakilit.teacher.dailyCode';

function todayStamp() {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function readCachedCode() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return parsed && parsed.day === todayStamp() && parsed.code ? String(parsed.code) : null;
  } catch {
    return null;
  }
}

function writeCachedCode(code) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ day: todayStamp(), code: String(code) }));
  } catch {}
}

export function createDailyCodeCard({ client, onSessionEnd }) {
  let currentCode = readCachedCode() || '';
  const value = h('div', { class: 'daily-code-value', 'aria-label': T.dailyCode }, ...Array.from({ length: 4 }, () => h('span', { class: 'daily-code-digit' }, '·')));
  const label = h('div', { class: 'daily-code-label' }, T.dailyCode);
  const node = h(
    'section',
    {
      class: 'daily-code',
      role: 'status',
      onClick: async () => {
        if (!currentCode) return;
        if (await copyText(currentCode)) toast(`${T.dailyCode}: ${currentCode}`);
      },
    },
    h('div', { class: 'daily-code-heading' }, h('span', { class: 'daily-code-icon' }, icon('key')), label),
    value,
    h('div', { class: 'daily-code-hint' }, T.dailyCodeHint),
  );
  let timer = null;

  function renderCode(code) {
    currentCode = String(code);
    const digits = Array.from(currentCode);
    value.replaceChildren(...digits.map((digit) => h('span', { class: 'daily-code-digit' }, digit)));
    value.setAttribute('aria-label', `${T.dailyCode}: ${digits.join(' ')}`);
  }

  if (currentCode) renderCode(currentCode);

  async function load() {
    try {
      const { code } = await client.get('/v1/teacher/daily-code');
      writeCachedCode(code);
      renderCode(code);
    } catch (error) {
      if (error && error.status === 401) onSessionEnd();
    }
  }

  load();
  timer = setInterval(load, REFRESH_MS);
  return { node, stop: () => clearInterval(timer) };
}
