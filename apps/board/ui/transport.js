const OFFLINE = { screen: 'locked', code: null, className: '', online: false, notice: null, unlockedUntil: null };
const FETCH_MS = 500;

async function tauriTransport(onView) {
  const { invoke } = await import('@tauri-apps/api/core');
  const { listen } = await import('@tauri-apps/api/event');
  await listen('view', (event) => onView(event.payload));
  onView(await invoke('current_view'));
}

function fetchTransport(onView) {
  async function refresh() {
    try {
      const response = await fetch('/state', { cache: 'no-store' });
      onView(await response.json());
    } catch {
      onView(OFFLINE);
    }
  }
  refresh();
  setInterval(refresh, FETCH_MS);
}

export function subscribe(onView) {
  if (window.__TAURI_INTERNALS__) {
    tauriTransport(onView).catch(() => onView(OFFLINE));
    return;
  }
  fetchTransport(onView);
}

export async function submitCode(code) {
  try {
    if (window.__TAURI_INTERNALS__) {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('submit_code', { code });
      return;
    }
    await fetch('/code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
  } catch {
    return;
  }
}
