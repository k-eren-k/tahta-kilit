import { createServer } from 'node:http';
import { serveStatic } from '../board-simulator/static.js';

export function listenWithFrontend({ api, distDirectory, port }) {
  const server = createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname.startsWith('/v1/')) return api.server.emit('request', request, response);
    return serveStatic(response, distDirectory, pathname);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
