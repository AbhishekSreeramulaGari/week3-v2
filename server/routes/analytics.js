import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import {
  getAnomalies,
  getCategoryBreakdown,
  getDashboardMetrics,
  getMonthlySpendingTrend,
  getRunwayAndSafety,
} from '../services/analyticsService.js';
import { cacheWithFallback } from '../services/cacheService.js';

const router = express.Router();

router.get('/dashboard', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const data = await cacheWithFallback(`dashboard:metrics:${userId}`, () => getDashboardMetrics(userId));

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch dashboard metrics.' });
  }
});

router.get('/category-breakdown', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const data = await cacheWithFallback(`dashboard:categories:${userId}`, () => getCategoryBreakdown(userId));

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch category breakdown.' });
  }
});

router.get('/monthly-trend', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const data = await getMonthlySpendingTrend(userId);

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch monthly trend.' });
  }
});

router.get('/anomalies', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const anomalies = await getAnomalies(userId);

    res.json({ success: true, anomalies });
  } catch (error) {
    res.status(500).json({ error: 'Failed to compute anomalies.' });
  }
});

router.get('/runway-safety', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const threshold = req.query.threshold !== undefined ? Number(req.query.threshold) : null;
    const keySuffix = threshold !== null && !Number.isNaN(threshold) ? `:${threshold}` : ':auto';
    const data = await cacheWithFallback(
      `dashboard:runway:${userId}${keySuffix}`,
      () => getRunwayAndSafety(userId, Number.isNaN(threshold) ? null : threshold)
    );

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch runway and safety metrics.' });
  }
});

export default router;
