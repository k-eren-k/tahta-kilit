import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError, errorBody, parseJson, readBody, sendJson } from './http.js';
import { openDatabase } from './db/index.js';
import { ensureSeed } from './seed.js';
import { createRouter } from './router.js';
import { authenticate } from './auth/authenticate.js';
import { configFromEnv, originAllowed } from './config.js';
import * as pairing from './routes/pairing.js';
import * as board from './routes/board.js';
import * as auth from './routes/auth.js';
import * as teacher from './routes/teacher.js';
import * as dailyCode from './routes/daily-code.js';
import * as boardRemoval from './routes/board-removal.js';
import * as adminTeachers from './routes/admin-teachers.js';
import * as adminBoards from './routes/admin-boards.js';
import * as adminUsbKeys from './routes/admin-usb-keys.js';
import * as adminSettings from './routes/admin-settings.js';
import * as adminOverview from './routes/admin-overview.js';
import * as health from './routes/health.js';

const ROUTE_MODULES = [health, pairing, board, auth, teacher, dailyCode, boardRemoval, adminTeachers, adminBoards, adminUsbKeys, adminSettings, adminOverview];
const PLATFORM_PREFIX = /^\/api(?=\/v1\/)/;

function buildContext(request, url, rawBody, state, trace) {
  return {
    db: state.db,
    school: state.school,
    now: state.now,
    method: request.method,
    path: url.pathname,
    query: url.searchParams,
    headers: request.headers,
    ip: request.headers['x-forwarded-for']?.split(',')[0].trim() || request.socket.remoteAddress || 'unknown',
    rawBody,
    body: {},
    params: {},
    user: null,
    board: null,
    stats: state.stats,
    requestId: trace.requestId,
    operationId: trace.operationId,
    log: (event, fields = {}) => writeTrace(trace, event, fields),
  };
}

function writeTrace(trace, event, fields = {}) {
  if (trace.enabled === false) return;
  console.info(JSON.stringify({
    time: new Date().toISOString(), component: 'api', release: process.env.TAHTA_BUILD_SHA || process.env.VERCEL_GIT_COMMIT_SHA || 'local',
    requestId: trace.requestId, operationId: trace.operationId, route: trace.route, event, ...fields,
  }));
}

async function handleApi(request, response, url, state, trace) {
  state.stats.requests += 1;
  const found = state.router.match(request.method, url.pathname);
  if (!found) throw new ApiError(404, 'not_found');
  trace.route = found.route.path;
  const rawBody = await readBody(request);
  const ctx = buildContext(request, url, rawBody, state, trace);
  ctx.params = found.params;
  await authenticate(ctx, found.route.options.auth);
  ctx.body = parseJson(rawBody);
  trace.boardId = ctx.board?.id;
  sendJson(response, 200, await found.route.handler(ctx));
}

function applyCors(request, response, state) {
  const origin = request.headers.origin;
  if (!origin || !originAllowed(origin, state.corsOrigins)) return;
  response.setHeader('access-control-allow-origin', origin);
  response.setHeader('vary', 'Origin');
  response.setHeader('access-control-allow-headers', 'authorization, content-type, x-operation-id');
  response.setHeader('access-control-expose-headers', 'x-request-id');
  response.setHeader('access-control-allow-methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  response.setHeader('access-control-max-age', '86400');
}

const STATIC_ALIASES = new Map([
  ['/', '/index.html'],
  ['/index.html', '/index.html'],
  ['/api', '/durum/index.html'],
  ['/api/', '/durum/index.html'],
  ['/ogretmen', '/ogretmen/index.html'],
  ['/ogretmen/', '/ogretmen/index.html'],
  ['/idare', '/idare/index.html'],
  ['/idare/', '/idare/index.html'],
  ['/durum', '/durum/index.html'],
  ['/durum/', '/durum/index.html'],
]);

const CONTENT_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.ico', 'image/x-icon'],
]);

function serveStaticFile(pathname, response) {
  const mapped = STATIC_ALIASES.get(pathname) || pathname;
  let clean;
  try {
    clean = decodeURIComponent(mapped);
  } catch {
    return false;
  }
  if (clean.includes('\0') || clean.includes('..')) return false;
  const relative = clean.replace(/^\/+/, '');
  if (!relative) return false;
  for (const rel of ['../public', './public']) {
    try {
      const root = resolve(fileURLToPath(new URL(rel, import.meta.url)));
      const target = resolve(root, relative);
      if (target !== root && !target.startsWith(root + sep)) continue;
      if (!existsSync(target) || !statSync(target).isFile()) continue;
      const body = readFileSync(target);
      const ext = extname(target).toLowerCase();
      const cacheControl = ext === '.html' || ext === '.webmanifest'
        ? 'no-cache'
        : relative.includes('assets' + sep) || relative.includes('assets/')
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600';
      response.writeHead(200, {
        'content-type': CONTENT_TYPES.get(ext) || 'application/octet-stream',
        'content-length': body.length,
        'cache-control': cacheControl,
      });
      response.end(body);
      return true;
    } catch {}
  }
  return false;
}

async function handleRequest(request, response, state, trace) {
  const url = new URL(request.url, 'http://localhost');
  url.pathname = url.pathname.replace(PLATFORM_PREFIX, '');
  applyCors(request, response, state);
  if (request.method === 'OPTIONS') {
    response.writeHead(204);
    return response.end();
  }
  if (request.method === 'GET' && !url.pathname.startsWith('/v1/')) {
    if (serveStaticFile(url.pathname, response)) return;
  }
  if (!url.pathname.startsWith('/v1/')) throw new ApiError(404, 'not_found');
  return handleApi(request, response, url, state, trace);
}

function failure(response, error, statsRef, trace) {
  if (statsRef) { statsRef.errors += 1; statsRef.lastErrorAt = Date.now(); }
  const known = error instanceof ApiError;
  const apiError = known ? error : new ApiError(500, 'server_error');
  writeTrace(trace, 'request_failed', {
    method: trace.method, status: apiError.status, code: apiError.code,
    boardId: trace.boardId, durationMs: Date.now() - trace.start,
    ...(known ? {} : { category: error?.constructor?.name || 'Error' }),
  });
  if (response.writableEnded || response.destroyed) return;
  if (response.headersSent) return response.end();
  const body = errorBody(apiError);
  body.error.requestId = trace.requestId;
  return sendJson(response, apiError.status, body);
}

export async function createApp(options = {}) {
  const config = { ...configFromEnv({}), ...options };
  if (config.requireMongo && !config.mongoUri && options.db?.kind !== 'mongodb') throw new Error('MongoDB configuration required');
  const now = options.now || Date.now;
  const db = options.db || (await openDatabase(config));
  const seed = await ensureSeed(db, config);
  const router = createRouter();
  for (const module of ROUTE_MODULES) module.register(router);
  const stats = { requests: 0, errors: 0, lastErrorAt: null };
  const state = { db, now, router, school: seed.school, corsOrigins: config.corsOrigins, stats };
  const handler = (request, response) => {
    const requestedOperationId = request.headers['x-operation-id'];
    const operationId = typeof requestedOperationId === 'string' && /^[a-zA-Z0-9_-]{12,80}$/.test(requestedOperationId) ? requestedOperationId : null;
    const trace = { requestId: randomUUID(), operationId, method: request.method, route: null, start: Date.now(), enabled: options.diagnostics ?? config.production };
    response.setHeader('x-request-id', trace.requestId);
    request.on?.('error', () => {});
    response.on?.('error', () => {});
    return handleRequest(request, response, state, trace).catch((error) => failure(response, error, state.stats, trace));
  };
  const server = createServer(handler);
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.on('clientError', (_error, socket) => {
    if (socket.writable && !socket.destroyed) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  });
  server.on('error', (error) => console.error(error));
  return {
    server,
    handler,
    db,
    seed,
    close() {
      return new Promise((done) => server.close(() => db.close().then(done)));
    },
  };
}
