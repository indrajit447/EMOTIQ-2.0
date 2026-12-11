import { Router } from 'express';
import { EmotionLog } from '../models/EmotionLog.js';
import { requireAuth } from '../middleware/auth.js';
import { cacheDel } from '../db/redis.js';

const router = Router();
const VALID_MOODS = new Set(['Happy', 'Calm', 'Sad', 'Stressed', 'Anxious', 'Motivated']);
const VALID_SOURCES = new Set(['camera', 'photo', 'manual']);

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

router.post('/', requireAuth, async (req, res) => {
  try {
    const mood = String(req.body?.mood || '').trim();
    const source = VALID_SOURCES.has(req.body?.source) ? req.body.source : 'manual';
    const rawConfidence = Number(req.body?.confidence);
    const confidence = Number.isFinite(rawConfidence)
      ? Math.max(0, Math.min(1, rawConfidence))
      : 1.0;
    const note = String(req.body?.note || '').trim().slice(0, 1500);

    if (!VALID_MOODS.has(mood)) {
      return res.status(400).json({ error: 'Invalid mood selected.' });
    }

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
