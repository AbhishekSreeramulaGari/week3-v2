import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import { generateInsights, getStoredInsights, handleChatQuery } from '../services/aiService.js';
import { addDocumentsToChroma } from '../services/ragService.js';

const router = express.Router();

/**
 * POST /ai/insights
 * Generate AI-powered financial insights
 */
router.post('/insights', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const result = await generateInsights(userId);

    res.json({
      success: true,
      insights: result.insights,
      metrics: result.metrics,
    });
  } catch (error) {
    console.error('Generate insights error:', error);
    res.status(500).json({ error: 'Failed to generate insights.' });
  }
});

/**
 * GET /ai/insights
 * Get stored insights
 */
router.get('/insights', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const refresh = String(req.query.refresh || 'false').toLowerCase() === 'true';

    if (refresh) {
      const generated = await generateInsights(userId);
      return res.json({
        success: true,
        insights: generated.insights,
        metrics: generated.metrics,
        refreshed: true,
      });
    }

    const insights = await getStoredInsights(userId);

    res.json({
      success: true,
      insights,
      refreshed: false,
    });
  } catch (error) {
    console.error('Get insights error:', error);
    res.status(500).json({ error: 'Failed to retrieve insights.' });
  }
});

/**
 * POST /ai/chat
 * Handle chat queries with RAG
 */
router.post('/chat', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { question } = req.body;

    if (!question || question.trim().length === 0) {
      return res.status(400).json({ error: 'Question is required.' });
    }

    const result = await handleChatQuery(userId, question);

    res.json({
      success: true,
      answer: result.response,
      source: result.source || null,
      semanticMatches: result.semanticMatches || [],
    });
  } catch (error) {
    console.error('Chat query error:', error);
    res.status(500).json({ error: 'Failed to process chat query.' });
  }
});

router.post('/ask', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { question } = req.body;

    if (!question || question.trim().length === 0) {
      return res.status(400).json({ error: 'Question is required.' });
    }

    const result = await handleChatQuery(userId, question);

    res.json({
      success: true,
      answer: result.response,
      source: result.source || null,
      semanticMatches: result.semanticMatches || [],
    });
  } catch (error) {
    console.error('Ask query error:', error);
    res.status(500).json({ error: 'Failed to process ask query.' });
  }
});

/**
 * POST /ai/rag/documents
 * Upload financial advice documents to Chroma for RAG
 */
router.post('/rag/documents', authMiddleware, async (req, res) => {
  try {
    const { documents } = req.body;

    if (!Array.isArray(documents) || documents.length === 0) {
      return res.status(400).json({ error: 'Documents array is required.' });
    }

    const validated = documents.map((doc) => ({
      text: doc.text,
      source: doc.source || 'uploaded_document',
      topic: doc.topic || 'general',
      category: 'advice',
    }));

    await addDocumentsToChroma(validated);

    res.json({
      success: true,
      message: `Successfully added ${validated.length} documents to knowledge base`,
      count: validated.length,
    });
  } catch (error) {
    console.error('RAG document upload error:', error);
    res.status(500).json({ error: 'Failed to upload documents to knowledge base.' });
  }
});

export default router;
