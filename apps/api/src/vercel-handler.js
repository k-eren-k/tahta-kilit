import { createApp } from './app.js';
import { configFromEnv } from './config.js';
import { sendJson } from './http.js';

const MAX_DETAIL = 200;
let appPromise = null;

function startupBody(error) {
  const detail = String((error && error.message) || error).slice(0, MAX_DETAIL);
  return { error: { code: 'startup_failed', message: 'Sunucu başlatılamadı', detail } };
}

export default async function handler(request, response) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    appPromise ||= createApp({ ...configFromEnv(), indexes: false });
    try {
      const app = await appPromise;
      return await app.handler(request, response);
    } catch (error) {
      appPromise = null;
      if (attempt === 1) {
        console.error(error);
        return sendJson(response, 503, startupBody(error));
      }
    }
  }
}
