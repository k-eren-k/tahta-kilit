import { errors } from './i18n/tr.js';

export class ApiError extends Error {
  constructor(status, code, extra = {}) {
    super(errors[code] || code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export async function readBody(request, limit = 100_000) {
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of request) {
      size += chunk.length;
      if (size > limit) throw new ApiError(413, 'too_long');
      chunks.push(chunk);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'validation');
  }
  return Buffer.concat(chunks);
}

export function parseJson(raw) {
  if (raw.length === 0) return {};
  try {
    const parsed = JSON.parse(raw.toString('utf8'));
    if (parsed === null || typeof parsed !== 'object') throw new Error('not object');
    return parsed;
  } catch {
    throw new ApiError(400, 'validation');
  }
}

export function sendJson(response, status, body) {
  if (response.writableEnded || response.destroyed) return;
  const text = JSON.stringify(body);
  try {
    if (!response.headersSent) {
      response.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': Buffer.byteLength(text),
        'cache-control': 'no-store',
      });
    }
    response.end(text);
  } catch {
    return;
  }
}

export function errorBody(error) {
  return { error: { code: error.code, message: error.message, ...error.extra } };
}
