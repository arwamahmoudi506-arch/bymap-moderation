import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, AuditLog } from '../models/index.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { isEmail, requireFields } from '../middleware/validate.js';
import { signToken } from '../utils/jwt.js';

const router = Router();

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    city: user.city.toString(),
    status: user.status
  };
}

// POST /api/auth/login
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    requireFields(req.body, ['email', 'password']);
    const email = String(req.body.email).trim().toLowerCase();
    if (!isEmail(email)) throw new HttpError(400, 'Invalid email');

    const user = await User.findOne({ email }).select('+passwordHash');
    const validPassword =
      user && (await bcrypt.compare(String(req.body.password), user.passwordHash));
    if (!user || !validPassword) {
      throw new HttpError(401, 'Invalid email or password');
    }
    if (user.status === 'suspended') {
      throw new HttpError(403, 'Account suspended');
    }

    const token = signToken(user);
    await AuditLog.create({
      actor: user._id,
      actorEmail: user.email,
      action: 'LOGIN',
      targetType: 'session',
      targetId: '',
      before: { authenticated: false },
      after: { authenticated: true, role: user.role }
    });

    res.json({ token, user: publicUser(user) });
  })
);

// GET /api/auth/me (used by the Angular guard to check the stored token)
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ user: publicUser(req.user) });
  })
);

export default router;
