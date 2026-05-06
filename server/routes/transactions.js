import express from 'express';
import multer from 'multer';
import { parse } from 'csv-parse';
import { query } from '../db/postgres.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { transactionValidation, validate } from '../middleware/validation.js';
import { invalidateCacheByPrefix } from '../services/cacheService.js';

const router = express.Router();

// Configure multer for CSV upload
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

/**
 * GET /transactions
 * Get all transactions for authenticated user
 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { startDate, endDate, type, category } = req.query;

    let queryText = 'SELECT * FROM transactions WHERE user_id = $1';
    const params = [userId];
    let paramCount = 1;

    // Add optional filters
    if (startDate) {
      paramCount++;
      queryText += ` AND date >= $${paramCount}`;
      params.push(startDate);
    }
    if (endDate) {
      paramCount++;
      queryText += ` AND date <= $${paramCount}`;
      params.push(endDate);
    }
    if (type) {
      paramCount++;
      queryText += ` AND type = $${paramCount}`;
      params.push(type);
    }
    if (category) {
      paramCount++;
      queryText += ` AND category = $${paramCount}`;
      params.push(category);
    }

    queryText += ' ORDER BY date DESC';

    const result = await query(queryText, params);

    res.json({
      transactions: result.rows,
      count: result.rows.length,
    });
  } catch (error) {
    console.error('Get transactions error:', error);
    res.status(500).json({ error: 'Failed to fetch transactions.' });
  }
});

/**
 * POST /transactions
 * Create a new transaction
 */
router.post(
  '/',
  authMiddleware,
  transactionValidation,
  validate,
  async (req, res) => {
    try {
      const userId = req.user.userId;
      const { date, category, type, amount, description, merchant } = req.body;

      const result = await query(
        'INSERT INTO transactions (user_id, date, category, type, amount, description, merchant) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
        [userId, date, category, type, amount, description || '', merchant || '']
      );

      const transaction = result.rows[0];
      await invalidateCacheByPrefix(`dashboard:`);
      await invalidateCacheByPrefix(`forecast:v2:${userId}`);

      res.status(201).json({
        message: 'Transaction created successfully',
        transaction,
      });
    } catch (error) {
      console.error('Create transaction error:', error);
      res.status(500).json({ error: 'Failed to create transaction.' });
    }
  }
);

/**
 * POST /transactions/upload
 * Upload transactions from CSV file
 */
router.post(
  '/upload',
  authMiddleware,
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded.' });
      }

      const userId = req.user.userId;
      const csvData = req.file.buffer.toString('utf8');
      const transactions = [];
      const errors = [];

      // Parse CSV
      const parser = parse(csvData, {
        bom: true,
        columns: (headers) =>
          headers.map((header) => header.replace(/^\uFEFF/, '').trim().toLowerCase()),
        skip_empty_lines: true,
        trim: true,
      });

      for await (const record of parser) {
        try {
          // Validate required fields
          if (!record.date || !record.category || !record.type || !record.amount) {
            errors.push(`Invalid row: ${JSON.stringify(record)}`);
            continue;
          }

          // Validate type
          if (!['income', 'expense'].includes(record.type.toLowerCase())) {
            errors.push(`Invalid type in row: ${JSON.stringify(record)}`);
            continue;
          }

          // Parse amount
          const amount = parseFloat(record.amount);
          if (isNaN(amount) || amount <= 0) {
            errors.push(`Invalid amount in row: ${JSON.stringify(record)}`);
            continue;
          }

          transactions.push({
            date: record.date,
            category: record.category,
            type: record.type.toLowerCase(),
            amount,
            description: record.description || '',
            merchant: record.merchant || '',
          });
        } catch (err) {
          errors.push(`Error parsing row: ${err.message}`);
        }
      }

      // Insert transactions
      let insertedCount = 0;
      const insertedTransactions = [];
      for (const transaction of transactions) {
        try {
          const result = await query(
            'INSERT INTO transactions (user_id, date, category, type, amount, description, merchant) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
            [
              userId,
              transaction.date,
              transaction.category,
              transaction.type,
              transaction.amount,
              transaction.description,
              transaction.merchant,
            ]
          );
          insertedCount++;
          insertedTransactions.push(result.rows[0]);
        } catch (err) {
          errors.push(`Failed to insert transaction: ${err.message}`);
        }
      }

      if (insertedTransactions.length > 0) {
        await invalidateCacheByPrefix(`dashboard:`);
        await invalidateCacheByPrefix(`forecast:v2:${userId}`);
      }

      res.json({
        message: `Successfully uploaded ${insertedCount} transactions`,
        inserted: insertedCount,
        total: transactions.length,
        errors: errors.length > 0 ? errors : undefined,
      });
    } catch (error) {
      console.error('CSV upload error:', error);
      res.status(500).json({ error: 'Failed to upload CSV file.' });
    }
  }
);

/**
 * DELETE /transactions
 * Delete all transactions for authenticated user
 */
router.delete('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;

    const result = await query(
      'DELETE FROM transactions WHERE user_id = $1 RETURNING id',
      [userId]
    );

    const deletedIds = result.rows.map((row) => row.id);

    if (deletedIds.length > 0) {
      await invalidateCacheByPrefix(`dashboard:`);
      await invalidateCacheByPrefix(`forecast:v2:${userId}`);
    }

    res.json({
      message: 'Transactions deleted successfully',
      deletedCount: deletedIds.length,
    });
  } catch (error) {
    console.error('Delete all transactions error:', error);
    res.status(500).json({ error: 'Failed to delete transactions.' });
  }
});

/**
 * DELETE /transactions/:id
 * Delete a transaction
 */
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const transactionId = req.params.id;

    const result = await query(
      'DELETE FROM transactions WHERE id = $1 AND user_id = $2 RETURNING *',
      [transactionId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }

    await invalidateCacheByPrefix(`dashboard:`);
    await invalidateCacheByPrefix(`forecast:v2:${userId}`);

    res.json({
      message: 'Transaction deleted successfully',
      transaction: result.rows[0],
    });
  } catch (error) {
    console.error('Delete transaction error:', error);
    res.status(500).json({ error: 'Failed to delete transaction.' });
  }
});

export default router;
