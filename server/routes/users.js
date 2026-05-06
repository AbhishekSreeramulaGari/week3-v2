import express from 'express';
import bcrypt from 'bcrypt';
import { body } from 'express-validator';
import authMiddleware from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validation.js';
import { query } from '../db/postgres.js';

const router = express.Router();

const profileValidation = [
  body('name').trim().notEmpty().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('email').trim().notEmpty().isEmail().withMessage('Valid email required').normalizeEmail(),
];

const passwordValidation = [
  body('currentPassword').notEmpty().withMessage('currentPassword is required'),
  body('newPassword')
    .notEmpty().withMessage('newPassword is required')
    .isLength({ min: 8 }).withMessage('newPassword must be at least 8 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/).withMessage('newPassword must contain uppercase, lowercase and number'),
];

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const result = await query(
      'SELECT id, name, email, created_at FROM users WHERE id = $1',
      [userId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const user = result.rows[0];
    res.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch profile.' });
  }
});

router.put('/me', authMiddleware, profileValidation, validate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { name, email } = req.body;

    const duplicate = await query(
      'SELECT id FROM users WHERE email = $1 AND id <> $2',
      [email, userId]
    );

    if (duplicate.rows.length > 0) {
      return res.status(400).json({ error: 'Email is already in use by another account.' });
    }

    const result = await query(
      'UPDATE users SET name = $1, email = $2 WHERE id = $3 RETURNING id, name, email, created_at',
      [name, email, userId]
    );

    const user = result.rows[0];
    res.json({
      success: true,
      message: 'Profile updated successfully.',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.created_at,
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.post('/password', authMiddleware, passwordValidation, validate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { currentPassword, newPassword } = req.body;

    const result = await query(
      'SELECT password_hash FROM users WHERE id = $1',
      [userId]
    );

    if (!result.rows.length) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const currentHash = result.rows[0].password_hash;
    const isValid = await bcrypt.compare(currentPassword, currentHash);

    if (!isValid) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, userId]);

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

router.get('/integrations', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await query(
      `SELECT integrations
       FROM user_settings
       WHERE user_id = $1`,
      [userId]
    );

    const integrations = result.rows[0]?.integrations || {
      openaiEnabled: true,
      geminiEnabled: false,
      chromaEnabled: false,
    };

    res.json({ success: true, integrations });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch integrations.' });
  }
});

router.put('/integrations', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const integrations = req.body || {};

    await query(
      `INSERT INTO user_settings (user_id, integrations)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (user_id)
       DO UPDATE SET integrations = EXCLUDED.integrations, updated_at = CURRENT_TIMESTAMP`,
      [userId, JSON.stringify(integrations)]
    );

    res.json({ success: true, message: 'Integrations updated.', integrations });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update integrations.' });
  }
});

export default router;
