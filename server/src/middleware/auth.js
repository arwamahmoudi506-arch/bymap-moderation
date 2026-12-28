import { User } from '../models/index.js';
import { verifyToken } from '../utils/jwt.js';
import { HttpError } from './errorHandler.js';

export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new HttpError(401, 'Missing Bearer token');
    }

    const payload = verifyToken(token);
    // Read the user from MongoDB so role or status changes take effect immediately.
    const user = await User.findById(payload.sub);
    if (!user) throw new HttpError(401, 'User not found');
    if (user.status === 'suspended') throw new HttpError(403, 'Account suspended');

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, 'Insufficient permissions'));
    }
    next();
  };
}
