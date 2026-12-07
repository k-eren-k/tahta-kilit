import { signRequest } from '@tahta/protocol/request-signing.js';
import { NEVER_MS } from './lock-actions.js';

export class BoardApiError extends Error {
  constructor(status, code, serverTime) {
    super(code || `http_${status}`);
    this.status = status;
    this.code = code;
    this.serverTime = serverTime;
  }
}

export function createBoardApi({ baseUrl, fetchImpl = fetch, clock, getIdentity }) {
  async function send(method, path, body, signed) {
    const raw = body === undefined ? '' : JSON.stringify(body);
    const headers = { 'content-type': 'application/json' };
    if (signed) {
      const identity = getIdentity();
      Object.assign(headers, signRequest({
        method,
        path,
        body: Buffer.from(raw),
        privateKey: identity.privateKey,
        boardId: identity.boardId,
        nowMs: clock.now(),
      }));
    }
    const response = await fetchImpl(`${baseUrl}${path}`, { method, headers, body: raw || undefined });
    const json = await response.json().catch(() => ({}));
    if (response.ok) return json;
    const error = json.error || {};
    throw new BoardApiError(response.status, error.code, error.serverTime);
  }

  async function sendSigned(method, path, body) {
    try {
      return await send(method, path, body, true);
    } catch (error) {
      if (error.code !== 'clock_skew' || !error.serverTime) throw error;
      clock.observeServerTime(error.serverTime);
      return send(method, path, body, true);
    }
  }

  return {
    pairingStart: (publicKey, hostname) => send('POST', '/v1/pairing/start', { publicKey, hostname }, false),
    pairingStatus: (pairingId) => send('GET', `/v1/pairing/${pairingId}/status`, undefined, false),
    poll: (state, unlockedUntil, waitMs = 0) => sendSigned('POST', '/v1/board/poll', { state, unlockedUntil: unlockedUntil && unlockedUntil < NEVER_MS ? unlockedUntil : null, waitMs }),
    submitRemoval: (code) => sendSigned('POST', '/v1/board/removal', { code }),
    submitCode: (code) => sendSigned('POST', '/v1/board/code', { code }),
    acknowledge: (commandId, ok, reason) => sendSigned('POST', '/v1/board/command-ack', { commandId, ok, reason }),
    sendEvents: (events) => sendSigned('POST', '/v1/board/events', { events }),
  };
}
