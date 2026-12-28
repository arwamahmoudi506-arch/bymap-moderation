import { Router } from 'express';
import { City } from '../models/index.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const cities = await City.find().sort({ name: 1 }).select('name').lean();
    res.json({ items: cities });
  })
);

export default router;
