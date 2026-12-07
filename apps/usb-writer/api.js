import { tr } from './tr.js';

export async function call(baseUrl, method, path, body, accessToken) {
  const headers = { 'content-type': 'application/json' };
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;
  const response = await fetch(`${baseUrl}${path}`, { method, headers, signal: AbortSignal.timeout(12_000), body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await response.json().catch(() => null);
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error(`invalid_response HTTP ${response.status}`);
  if (response.ok) return json;
  const error = json.error || {};
  if (error.code === 'password_change_required') throw new Error(tr.mustChangePassword);
  throw new Error(error.message || `http_${response.status}`);
}

export async function loginAdmin(baseUrl, username, password) {
  const session = await call(baseUrl, 'POST', '/v1/auth/login', { role: 'admin', username, password });
  return session.accessToken;
}
