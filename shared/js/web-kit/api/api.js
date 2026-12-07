import { getServerUrl, needsServerSetup } from './server.js';

const REQUEST_TIMEOUT_MS = 12_000;
const RETRY_DELAYS_MS = [350, 900];

export class ClientError extends Error {
  constructor(code, status, message, requestId = null) {
    super(message || code);
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

function notifyNetwork(online) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('tahta:network', { detail: online }));
  }
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTokenExpired(token) {
  if (!token || typeof token !== 'string') return false;
  try {
    const part = token.split('.')[0];
    if (!part) return false;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = JSON.parse(atob(padded));
    return typeof json.exp === 'number' && Math.floor(Date.now() / 1000) + 15 >= json.exp;
  } catch {
    return false;
  }
}

export function warmServer() {
  const ping = () => {
    if (typeof document !== 'undefined' && document.hidden) return Promise.resolve(null);
    if (needsServerSetup()) return Promise.resolve(null);
    const url = getServerUrl();
    return fetch(`${url}/v1/health/ready`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
      .then(async (res) => {
        const json = await res.json();
        notifyNetwork(res.ok && json?.ok === true);
        return res;
      })
      .catch(() => notifyNetwork(false));
  };
  ping();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', ping);
    window.addEventListener('focus', ping);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) ping();
    });
  }
  return setInterval(ping, 60_000);
}

export function createClient(storageKey) {
  let session = readSession();
  let refreshing = null;
  let refreshOperation = null;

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

  function operationId() {
    return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  async function sendOnce(method, path, body, token, operation) {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    if (operation) headers['x-operation-id'] = operation;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response;
    let json = null;
    try {
      response = await fetch(`${getServerUrl()}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      try {
        json = await response.json();
      } catch (error) {
        if (error && error.name === 'AbortError') throw error;
      }
    } catch (error) {
      notifyNetwork(false);
      throw new ClientError(error && error.name === 'AbortError' ? 'timeout' : 'offline', 0);
    } finally {
      clearTimeout(timer);
    }
    const requestId = response.headers?.get('x-request-id') || null;
    const valid = json !== null && typeof json === 'object' && !Array.isArray(json);
    notifyNetwork(valid && response.status < 500);
    if (response.ok) {
      if (!valid) throw new ClientError('invalid_response', response.status, undefined, requestId);
      return json;
    }
    const error = valid ? (json.error || {}) : {};
    throw new ClientError(error.code || 'server_error', response.status, error.message, requestId);
  }

  async function send(method, path, body, token, operation) {
    const attempts = method === 'GET' || operation ? RETRY_DELAYS_MS.length + 1 : 1;
    let lastError;
    for (let index = 0; index < attempts; index += 1) {
      try {
        return await sendOnce(method, path, body, token, operation);
      } catch (error) {
        lastError = error;
        const transient = error.code === 'offline' || error.code === 'timeout' || error.status === 502 || error.status === 503 || error.status === 504;
        if (!transient || index + 1 >= attempts) throw error;
        await pause(RETRY_DELAYS_MS[index]);
      }
    }
    throw lastError;
  }

  function refresh() {
    if (!session || !session.refreshToken) {
      setSession(null);
      return Promise.reject(new ClientError('unauthorized', 401));
    }
    if (!refreshing) {
      refreshOperation ||= operationId();
      const previous = session;
      refreshing = send('POST', '/v1/auth/refresh', { refreshToken: previous.refreshToken }, null, refreshOperation)
        .then((next) => {
          if (session === previous) setSession(next);
          refreshOperation = null;
        })
        .catch((error) => {
          if (error.status === 400 || error.status === 401 || error.status === 403) {
            setSession(null);
            refreshOperation = null;
            if (error.status !== 401) throw new ClientError('unauthorized', 401, error.message);
          }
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

  async function call(method, path, body, operation) {
    if (session && session.accessToken && session.refreshToken && isTokenExpired(session.accessToken)) {
      try {
        await refresh();
      } catch (error) {
        if (error.status === 401) throw error;
      }
    }
    const usedToken = session && session.accessToken;
    try {
      return await send(method, path, body, usedToken, operation);
    } catch (error) {
      const expired = error.status === 401 && error.code === 'unauthorized' && session && session.refreshToken;
      if (!expired) throw error;
      if (!session.accessToken || session.accessToken === usedToken) {
        await refresh();
      }
      if (!session || !session.accessToken) throw new ClientError('unauthorized', 401);
      return send(method, path, body, session.accessToken, operation);
    }
  }

  return {
    session: () => session,
    peek,
    getFresh: (path) => call('GET', path),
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
    postCommand: (path, body = {}) => call('POST', path, body, operationId()),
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
      refreshOperation = null;
      forgetCache();
      if (refreshToken) await sendOnce('POST', '/v1/auth/logout', { refreshToken }).catch(() => null);
    },
  };
}
