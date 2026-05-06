import express from 'express';
import { body, param } from 'express-validator';
import authMiddleware from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validation.js';
import {
  createGoal,
  deleteGoal,
  getGoals,
  updateGoalProgress,
} from '../services/goalService.js';
import { invalidateCacheByPrefix } from '../services/cacheService.js';

const router = express.Router();

const createValidation = [
  body('name').trim().notEmpty().withMessage('Goal name is required').isLength({ max: 120 }),
  body('goal_type').isIn(['emergency_fund', 'debt_payoff', 'vacation']).withMessage('Invalid goal type'),
  body('target_amount').isFloat({ min: 1 }).withMessage('target_amount must be positive'),
  body('target_date').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('target_date must be a valid date'),
];

const progressValidation = [
  param('id').isInt({ min: 1 }).withMessage('Invalid goal id'),
  body('current_amount').isFloat({ min: 0 }).withMessage('current_amount must be >= 0'),
];

router.post('/', authMiddleware, createValidation, validate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const goal = await createGoal(userId, req.body);
    await invalidateCacheByPrefix(`dashboard:runway:${userId}`);

    res.status(201).json({ success: true, goal });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create goal.' });
  }
});

router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const goals = await getGoals(userId);

    res.json({ success: true, goals });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch goals.' });
  }
});

router.patch('/:id/progress', authMiddleware, progressValidation, validate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const goalId = Number(req.params.id);
    const goal = await updateGoalProgress(userId, goalId, req.body.current_amount);

    if (!goal) {
      return res.status(404).json({ error: 'Goal not found.' });
    }

    await invalidateCacheByPrefix(`dashboard:runway:${userId}`);

    res.json({ success: true, goal });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update goal progress.' });
  }
});

router.delete('/:id', authMiddleware, [param('id').isInt({ min: 1 })], validate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const goalId = Number(req.params.id);
    const deleted = await deleteGoal(userId, goalId);

    if (!deleted) {
      return res.status(404).json({ error: 'Goal not found.' });
    }

    await invalidateCacheByPrefix(`dashboard:runway:${userId}`);

    res.json({ success: true, message: 'Goal deleted.' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete goal.' });
  }
});

export default router;
