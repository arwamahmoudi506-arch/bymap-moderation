import { Router } from 'express';
import { AuditLog, AUDIT_ACTIONS } from '../models/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { parsePagination, parseQuery } from '../middleware/query.js';

const router = Router();
// Admin only. There are deliberately no POST, PUT, PATCH or DELETE routes.
router.use(authenticate, requireRole('admin'));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = parseQuery(req.query, ['action', 'page', 'limit']);
    const { page, limit, skip } = parsePagination(q);
    const filter = {};
    if (q.action !== undefined) {
      if (!AUDIT_ACTIONS.includes(q.action)) throw new HttpError(400, 'Invalid action');
      filter.action = q.action;
    }

    const [items, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter)
    ]);

    res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

export default router;
