const STORAGE_KEY = 'tahtakilit.server';
const BUILT_IN_URL = typeof __BUILT_IN_SERVER__ === 'string' ? __BUILT_IN_SERVER__ : '';

export function isNativeApp() {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export function normalizeServerUrl(value) {
  const trimmed = String(value || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function hasBuiltInServer() {
  return isNativeApp() && Boolean(BUILT_IN_URL);
}

export function getServerUrl() {
  if (hasBuiltInServer()) return BUILT_IN_URL;
  if (typeof window !== 'undefined' && !isNativeApp()) return '';
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setServerUrl(value) {
  const normalized = normalizeServerUrl(value);
  try {
    if (normalized) localStorage.setItem(STORAGE_KEY, normalized);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    return normalized;
  }
  return normalized;
}

export function needsServerSetup() {
  return isNativeApp() && !getServerUrl();
}

export async function checkServer(value, fetchImpl = fetch) {
  const base = normalizeServerUrl(value);
  if (!base) return false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetchImpl(`${base}/v1/health/ready`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      const body = await response.json();
      if (response.ok && body.ok === true) return true;
      if (response.status < 500) return false;
    } catch {}
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 350));
  }
  return false;
}
