import mongoose from 'mongoose';
import { HttpError } from './errorHandler.js';

export function isNonEmptyString(value, maxLength = 1000) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength;
}

export function isEmail(value) {
  return isNonEmptyString(value, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isObjectId(value) {
  return typeof value === 'string' && mongoose.isValidObjectId(value);
}

export function requireFields(body, fields) {
  for (const field of fields) {
    if (!isNonEmptyString(body?.[field])) {
      throw new HttpError(400, `${field} is required`);
    }
  }
}
