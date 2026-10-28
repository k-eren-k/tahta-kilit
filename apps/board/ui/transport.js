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
