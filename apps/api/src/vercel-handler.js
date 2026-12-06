import { createApp } from './app.js';
import { configFromEnv } from './config.js';
import { sendJson } from './http.js';

import { randomUUID } from 'node:crypto';

let appPromise = null;

export default async function handler(request, response) {
  if (request.method === 'GET' && /^\/(?:api\/)?v1\/health\/live(?:\?|$)/.test(request.url)) {
    return sendJson(response, 200, { ok: true, serverTime: Date.now() });
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    appPromise ||= createApp({ ...configFromEnv(), indexes: false });
    try {
      const app = await appPromise;
      return await app.handler(request, response);
    } catch (error) {
      appPromise = null;
      if (attempt === 1) {
        const requestId = randomUUID();
        response.setHeader('x-request-id', requestId);
        console.error(JSON.stringify({ component: 'api', event: 'startup_failed', requestId, category: error?.constructor?.name || 'Error' }));
        return sendJson(response, 503, { ok: false, error: { code: 'startup_failed', message: 'Sunucu başlatılamadı', requestId } });
      }
    }
  }
}
