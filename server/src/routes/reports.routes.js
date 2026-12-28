import { Router } from 'express';
import {
  Report,
  REPORT_REASONS,
  REPORT_STATUSES
} from '../models/index.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { isObjectId } from '../middleware/validate.js';
import { parsePagination, parseQuery } from '../middleware/query.js';
import { applyDecision } from '../services/decision.js';

const router = Router();
router.use(authenticate);

// GET /api/reports?status=open&reason=spam&city=<id>&page=1&limit=20
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = parseQuery(req.query, ['status', 'reason', 'city', 'page', 'limit']);
    const { page, limit, skip } = parsePagination(q);
    const filter = {};

    if (q.status !== undefined) {
      if (!REPORT_STATUSES.includes(q.status)) throw new HttpError(400, 'Invalid status');
      filter.status = q.status;
    }
    if (q.reason !== undefined) {
      if (!REPORT_REASONS.includes(q.reason)) throw new HttpError(400, 'Invalid reason');
      filter.reason = q.reason;
    }
    if (q.city !== undefined) {
      if (!isObjectId(q.city)) throw new HttpError(400, 'Invalid city id');
      filter.city = q.city;
    }

    const [items, total] = await Promise.all([
      Report.find(filter)
        .sort({ createdAt: 1, _id: 1 }) // oldest first
        .skip(skip)
        .limit(limit)
        .populate('city', 'name')
        .populate('post', 'title status')
        .populate('reporter', 'name')
        .lean(),
      Report.countDocuments(filter)
    ]);

    res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

// GET /api/reports/:id with its post
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!isObjectId(req.params.id)) throw new HttpError(400, 'Invalid report id');
    const report = await Report.findById(req.params.id)
      .populate('city', 'name')
      .populate('reporter', 'name email')
      .populate('handledBy', 'name email')
      .populate({
        path: 'post',
        populate: [
          { path: 'city', select: 'name' },
          { path: 'zone', select: 'name' },
          { path: 'author', select: 'name email status city' }
        ]
      })
      .lean();

    if (!report) throw new HttpError(404, 'Report not found');
    res.json({ report, post: report.post });
  })
);

// POST /api/reports/:id/decision
router.post(
  '/:id/decision',
  requireRole('admin', 'moderator'),
  asyncHandler(async (req, res) => {
    const result = await applyDecision(req.params.id, req.body, req.user);
    res.json(result);
  })
);

export default router;
