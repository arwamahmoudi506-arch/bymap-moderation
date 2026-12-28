import { Router } from 'express';
import { Report, City } from '../models/index.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { parseQuery } from '../middleware/query.js';
import { tunisDateKey, lastNTunisDays } from '../utils/tunisTime.js';

const router = Router();
router.use(authenticate);

// GET /api/stats?days=30 (Africa/Tunis calendar days)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = parseQuery(req.query, ['days']);
    const days = q.days === undefined ? 30 : Number(q.days);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      throw new HttpError(400, 'Invalid days');
    }

    const keys = lastNTunisDays(days);
    const perDay = new Map(keys.map((key) => [key, { date: key, received: 0, handled: 0 }]));
    const [reports, cities] = await Promise.all([Report.find().lean(), City.find().lean()]);

    const perCity = new Map(
      cities.map((city) => [
        city._id.toString(),
        { city: city.name, received: 0, handled: 0, open: 0 }
      ])
    );

    let totalHandled = 0;
    let totalHandlingMs = 0;

    for (const report of reports) {
      const cityStat = perCity.get(report.city.toString());
      if (cityStat) cityStat.received++;

      const receivedKey = tunisDateKey(report.createdAt);
      if (perDay.has(receivedKey)) perDay.get(receivedKey).received++;

      if (report.status === 'handled' && report.handledAt) {
        if (cityStat) cityStat.handled++;
        const handledKey = tunisDateKey(report.handledAt);
        if (perDay.has(handledKey)) perDay.get(handledKey).handled++;
        totalHandlingMs += report.handledAt.getTime() - report.createdAt.getTime();
        totalHandled++;
      } else if (cityStat) {
        cityStat.open++;
      }
    }

    res.json({
      timezone: 'Africa/Tunis',
      generatedAt: new Date().toISOString(),
      days: Array.from(perDay.values()),
      cities: Array.from(perCity.values()),
      totals: {
        received: reports.length,
        handled: totalHandled,
        open: reports.length - totalHandled,
        avgHandlingHours: totalHandled
          ? Number((totalHandlingMs / totalHandled / 3600000).toFixed(1))
          : 0
      }
    });
  })
);

export default router;
