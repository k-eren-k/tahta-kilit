import { ApiError } from './http.js';

export function text(value, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') throw new ApiError(400, 'validation');
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) throw new ApiError(400, 'validation');
  return trimmed;
}

export function integer(value, { min, max, fallback }) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) throw new ApiError(400, 'validation');
  return value;
}

export function optional(value, check) {
  return value === undefined ? undefined : check(value);
}

export function clock(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new ApiError(400, 'validation');
  return value;
}

export function username(value) {
  const cleaned = text(value, { min: 3, max: 40 }).toLowerCase();
  if (!/^[a-z0-9._-]+$/.test(cleaned)) throw new ApiError(400, 'validation');
  return cleaned;
}

export function password(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200) throw new ApiError(400, 'weak_password');
  return value;
}
