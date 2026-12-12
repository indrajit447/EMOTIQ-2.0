import { Router } from 'express';
import { z } from 'zod';
import { AiMessage } from '../models/AiMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { generateAiSuggestions } from '../services/aiApi.js';
import { fetchBooksForMood } from '../services/booksApi.js';
import { fetchMoviesForMood } from '../services/moviesApi.js';

const router = Router();

const aiSuggestSchema = z.object({
  mood: z.enum(['Happy', 'Calm', 'Sad', 'Stressed', 'Anxious', 'Motivated']).default('Calm'),
  intent: z.enum(['match', 'lift']).default('match'),
  confidence: z.coerce.number().min(0).max(1).default(0.85),
  message: z.string().trim().max(1000).default(''),
});

function formatMessage(doc) {
  return {
    id: String(doc._id),
    mood_context: doc.mood_context,
    role: doc.role,
    content: doc.content,
    suggestions: Array.isArray(doc.suggestions) ? doc.suggestions : [],
    created_at: doc.created_at,
  };
}

router.get('/history', requireAuth, async (req, res) => {
  try {
    const messages = await AiMessage.find({ userId: req.user.id })
      .sort({ created_at: 1 })
      .limit(60)
      .lean();
    return res.json({ messages: messages.map(formatMessage) });
  } catch (err) {
    console.error('AI history error:', err.message);
    return res.status(500).json({ error: 'Failed to load AI conversation history.' });
  }
});

router.delete('/history', requireAuth, async (req, res) => {
  try {
    await AiMessage.deleteMany({ userId: req.user.id });
    return res.json({ cleared: true });
  } catch (err) {
    console.error('Clear AI history error:', err.message);
    return res.status(500).json({ error: 'Failed to clear chat history.' });
  }
});

router.post('/suggest', requireAuth, validateBody(aiSuggestSchema), async (req, res) => {
  try {
    const { mood, intent, confidence, message: userMessage } = req.body;

    const [moviesRes, booksRes, recentHistory] = await Promise.all([
      fetchMoviesForMood(mood, intent),
      fetchBooksForMood(mood, intent),
      AiMessage.find({ userId: req.user.id })
        .sort({ created_at: -1 })
        .limit(8)
        .lean(),
    ]);

    const orderedHistory = recentHistory.reverse();

    const aiResult = await generateAiSuggestions({
      mood,
      confidence,
      intent,
      userMessage,
      history: orderedHistory,
      movies: moviesRes.items,
      books: booksRes.items,
    });

    if (userMessage) {
      await AiMessage.create({
        userId: req.user.id,
        mood_context: mood,
        role: 'user',
        content: userMessage,
      });
    }

    const savedReply = await AiMessage.create({
      userId: req.user.id,
      mood_context: mood,
      role: 'assistant',
      content: aiResult.reply,
      suggestions: aiResult.suggestions,
    });

    return res.json({
      provider: aiResult.provider,
      message: formatMessage(savedReply),
    });
  } catch (err) {
    console.error('AI suggest error:', err.message);
    return res.status(500).json({ error: 'Failed to generate AI suggestions.' });
  }
});

export default router;
