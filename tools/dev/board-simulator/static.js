import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  'cache-control': 'no-cache',
};

function reply(response, status, headers, body) {
  response.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  response.end(body);
}

export async function serveStatic(response, rootDirectory, pathname) {
  const requested = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
  const full = normalize(join(rootDirectory, requested));
  if (!full.startsWith(rootDirectory + sep)) return reply(response, 403, {}, 'Forbidden');
  try {
    const info = await stat(full);
    if (info.isDirectory()) return reply(response, 301, { location: `${pathname}/` }, '');
    const content = await readFile(full);
    return reply(response, 200, { 'content-type': MIME_TYPES[extname(full)] || 'application/octet-stream' }, content);
  } catch {
    return reply(response, 404, { 'content-type': 'text/plain; charset=utf-8' }, 'Bulunamadı');
  }
}
