import express from 'express';
import { body } from 'express-validator';
import authMiddleware from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validation.js';
import { createBudget, getBudgetOverview, getBudgetStatus, getBudgets } from '../services/budgetService.js';
import { invalidateCacheByPrefix } from '../services/cacheService.js';

const router = express.Router();

const budgetValidation = [
  body('category').trim().notEmpty().withMessage('Category is required').isLength({ max: 100 }),
  body('monthly_limit').isFloat({ min: 0.01 }).withMessage('monthly_limit must be a positive number'),
];

router.post('/', authMiddleware, budgetValidation, validate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { category, monthly_limit: monthlyLimit } = req.body;

    const budget = await createBudget(userId, category, monthlyLimit);
    await invalidateCacheByPrefix(`dashboard:`);

    res.status(201).json({ success: true, budget });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create budget.' });
  }
});

router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const budgets = await getBudgets(userId);

    res.json({ success: true, budgets });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch budgets.' });
  }
});

router.get('/status', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const status = await getBudgetStatus(userId);

    res.json({ success: true, status });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch budget status.' });
  }
});

router.get('/overview', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const overview = await getBudgetOverview(userId);

    res.json({ success: true, overview });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch budget overview.' });
  }
});

export default router;
