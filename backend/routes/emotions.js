import { Router } from 'express';
import { z } from 'zod';
import { EmotionLog } from '../models/EmotionLog.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { cacheDel } from '../db/redis.js';

const router = Router();

const emotionSchema = z.object({
  mood: z.enum(['Happy', 'Calm', 'Sad', 'Stressed', 'Anxious', 'Motivated']),
  source: z.enum(['camera', 'photo', 'manual']).default('manual'),
  confidence: z.coerce.number().min(0).max(1).default(1),
  note: z.string().trim().max(1500).default(''),
});

function formatLog(doc) {
  return {
    id: String(doc._id),
    mood: doc.mood,
    source: doc.source,
    confidence: doc.confidence,
    note: doc.note,
    created_at: doc.created_at,
  };
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const logs = await EmotionLog.find({ userId: req.user.id })
      .sort({ created_at: -1 })
      .limit(100)
      .lean();
    return res.json({ logs: logs.map(formatLog) });
  } catch (err) {
    console.error('Fetch emotions error:', err.message);
    return res.status(500).json({ error: 'Failed to load emotion history.' });
  }
});

router.post('/', requireAuth, validateBody(emotionSchema), async (req, res) => {
  try {
    const { mood, source, confidence, note } = req.body;
    const created = await EmotionLog.create({
      userId: req.user.id,
      mood,
      source,
      confidence,
      note,
    });

    await cacheDel('admin:overview');
    return res.status(201).json({ log: formatLog(created) });
  } catch (err) {
    console.error('Create emotion error:', err.message);
    return res.status(500).json({ error: 'Failed to save emotion check-in.' });
  }
});

export default router;
