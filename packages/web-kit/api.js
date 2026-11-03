import { getServerUrl } from './server.js';

const REQUEST_TIMEOUT_MS = 15_000;

export class ClientError extends Error {
  constructor(code, status, message) {
    super(message || code);
    this.code = code;
    this.status = status;
  }
}

export function warmServer() {
  const ping = () => fetch(`${getServerUrl()}/v1/health`, { cache: 'no-store' }).catch(() => null);
  ping();
  return setInterval(ping, 240_000);
}

export function createClient(storageKey) {
  let session = readSession();
  let refreshing = null;

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem(storageKey));
    } catch {
      return null;
    }
  }

  function setSession(next) {
    session = next;
    try {
      if (next) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
    } catch {
      session = next;
    }
  }

  async function send(method, path, body, token) {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response;
    let json = {};
    try {
      response = await fetch(`${getServerUrl()}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
      try {
        json = await response.json();
      } catch (error) {
        if (error && error.name === 'AbortError') throw error;
      }
    } catch (error) {
      throw new ClientError(error && error.name === 'AbortError' ? 'timeout' : 'offline', 0);
    } finally {
      clearTimeout(timer);
    }
    if (response.ok) return json;
    const error = json.error || {};
    throw new ClientError(error.code || 'server_error', response.status, error.message);
  }

  function refresh() {
    if (!refreshing) {
      refreshing = send('POST', '/v1/auth/refresh', { refreshToken: session.refreshToken })
        .then(setSession)
        .catch((error) => {
          if (error.status === 401) setSession(null);
          throw error;
        })
        .finally(() => {
          refreshing = null;
        });
    }
    return refreshing;
  }

  const cachePrefix = `${storageKey}.cache.`;
  const inflight = new Map();

  function peek(path) {
    try {
      return JSON.parse(localStorage.getItem(cachePrefix + path));
    } catch {
      return null;
    }
  }

  function remember(path, value) {
    try {
      localStorage.setItem(cachePrefix + path, JSON.stringify(value));
    } catch {
      return;
    }
  }

  function forgetCache() {
    try {
      Object.keys(localStorage).filter((key) => key.startsWith(cachePrefix)).forEach((key) => localStorage.removeItem(key));
    } catch {
      return;
    }
  }

  async function call(method, path, body) {
    try {
      return await send(method, path, body, session && session.accessToken);
    } catch (error) {
      const expired = error.status === 401 && error.code === 'unauthorized' && session && session.refreshToken;
      if (!expired) throw error;
      await refresh();
      return send(method, path, body, session.accessToken);
    }
  }

  return {
    session: () => session,
    peek,
    get(path) {
      if (!inflight.has(path)) {
        const request = call('GET', path)
          .then((value) => {
            remember(path, value);
            return value;
          })
          .finally(() => inflight.delete(path));
        inflight.set(path, request);
      }
      return inflight.get(path);
    },
    post: (path, body = {}) => call('POST', path, body),
    patch: (path, body = {}) => call('PATCH', path, body),
    remove: (path) => call('DELETE', path),
    async login(role, username, password) {
      setSession(await send('POST', '/v1/auth/login', { role, username, password }));
      return session;
    },
    async changePassword(currentPassword, newPassword) {
      setSession(await call('POST', '/v1/auth/change-password', { currentPassword, newPassword }));
      return session;
    },
    async logout() {
      const refreshToken = session && session.refreshToken;
      setSession(null);
      forgetCache();
      if (refreshToken) await send('POST', '/v1/auth/logout', { refreshToken }).catch(() => null);
    },
  };
}
