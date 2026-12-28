import { HttpError } from './errorHandler.js';
import { isObjectId } from './validate.js';

// Strict whitelist: unknown keys, arrays and operator objects are rejected.
// This prevents MongoDB query injection through query strings.
export function parseQuery(query, allowedKeys) {
  const result = {};
  for (const [key, value] of Object.entries(query || {})) {
    if (!allowedKeys.includes(key)) {
      throw new HttpError(400, `Unknown query parameter: ${key}`);
    }
    if (typeof value !== 'string' || value.trim() === '') {
      throw new HttpError(400, `Invalid value for ${key}`);
    }
    result[key] = value.trim();
  }
  return result;
}

export function parsePagination(params, defaultLimit = 20, maxLimit = 100) {
  const page = params.page === undefined ? 1 : Number(params.page);
  const limit = params.limit === undefined ? defaultLimit : Number(params.limit);
  if (!Number.isInteger(page) || page < 1) throw new HttpError(400, 'Invalid page');
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
    throw new HttpError(400, `Invalid limit (1-${maxLimit})`);
  }
  return { page, limit, skip: (page - 1) * limit };
}
