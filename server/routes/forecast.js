import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import { generateForecast, getForecasts, getFinancialMetrics } from '../services/forecastService.js';
import { cacheWithFallback } from '../services/cacheService.js';

const router = express.Router();

/**
 * GET /forecast
 * Get cash flow forecast for authenticated user
 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const days = parseInt(req.query.days) || 30;

    // Validate days parameter
    if (days < 1 || days > 365) {
      return res.status(400).json({ 
        error: 'Days parameter must be between 1 and 365.' 
      });
    }

    const forecastData = await cacheWithFallback(
      `forecast:v2:${userId}:${days}`,
      () => generateForecast(userId, days)
    );

    res.json({
      success: true,
      data: forecastData,
    });
  } catch (error) {
    console.error('Forecast error:', error);
    res.status(500).json({ error: 'Failed to generate forecast.' });
  }
});

/**
 * GET /forecast/stored
 * Get previously generated forecasts
 */
router.get('/stored', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const forecasts = await getForecasts(userId);

    res.json({
      success: true,
      forecasts,
    });
  } catch (error) {
    console.error('Get stored forecasts error:', error);
    res.status(500).json({ error: 'Failed to retrieve forecasts.' });
  }
});

/**
 * GET /forecast/metrics
 * Get financial metrics
 */
router.get('/metrics', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const metrics = await getFinancialMetrics(userId);

    res.json({
      success: true,
      metrics,
    });
  } catch (error) {
    console.error('Get metrics error:', error);
    res.status(500).json({ error: 'Failed to retrieve financial metrics.' });
  }
});

export default router;
