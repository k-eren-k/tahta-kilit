import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStatic } from './static.js';

const UI_DIRECTORY = resolve(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'board', 'ui'));

export function createUiServer({ daemon }) {
  return createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'POST' && pathname === '/code') {
      let raw = '';
      request.on('data', (chunk) => { raw += chunk; });
      request.on('end', async () => {
        const code = (() => { try { return String(JSON.parse(raw).code || ''); } catch { return ''; } })();
        const ok = await daemon.submitCode(code);
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ ok }));
      });
      return undefined;
    }
    if (request.method !== 'GET') {
      response.writeHead(405);
      return response.end();
    }
    if (pathname === '/state') {
      response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return response.end(JSON.stringify(daemon.view()));
    }
    return serveStatic(response, UI_DIRECTORY, pathname);
  });
}
