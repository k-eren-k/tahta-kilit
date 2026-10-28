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
  try {
    const response = await fetchImpl(`${base}/v1/health`, { cache: 'no-store' });
    const body = await response.json();
    return response.ok && body.ok === true;
  } catch {
    return false;
  }
}
