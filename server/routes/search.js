import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import { semanticSearchTransactions } from '../services/searchService.js';

const router = express.Router();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const q = String(req.query.q || '').trim();

    if (!q) {
      return res.status(400).json({ error: 'Query parameter q is required.' });
    }

    const results = await semanticSearchTransactions(userId, q, 12);

    res.json({ success: true, query: q, results });
  } catch (error) {
    res.status(500).json({ error: 'Search failed.' });
  }
});

export default router;
