import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';

export function signToken(user) {
  if (!env.jwtSecret) throw new Error('JWT_SECRET is missing in server/.env');
  return jwt.sign(
    { email: user.email, role: user.role },
    env.jwtSecret,
    { subject: user._id.toString(), expiresIn: env.jwtExpiresIn }
  );
}

export function verifyToken(token) {
  if (!env.jwtSecret) throw new Error('JWT_SECRET is missing in server/.env');
  try {
    return jwt.verify(token, env.jwtSecret);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }
}
