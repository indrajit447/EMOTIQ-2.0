import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { SavedItem } from '../models/SavedItem.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { cacheDel } from '../db/redis.js';

const router = Router();

const saveItemSchema = z.object({
  itemType: z.enum(['movie', 'book', 'music']),
  externalId: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(300),
  subtitle: z.string().trim().max(300).default(''),
  imageUrl: z.string().trim().max(500).default(''),
  moodTag: z.string().trim().max(40).default(''),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

function formatItem(doc) {
  return {
    id: String(doc._id),
    item_type: doc.item_type,
    external_id: doc.external_id,
    title: doc.title,
    subtitle: doc.subtitle,
    image_url: doc.image_url,
    mood_tag: doc.mood_tag,
    metadata: doc.metadata || {},
    created_at: doc.created_at,
  };
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const items = await SavedItem.find({ userId: req.user.id })
      .sort({ created_at: -1 })
      .lean();
    return res.json({ items: items.map(formatItem) });
  } catch (err) {
    console.error('Fetch saved items error:', err.message);
    return res.status(500).json({ error: 'Failed to load saved items.' });
  }
});

router.post('/', requireAuth, validateBody(saveItemSchema), async (req, res) => {
  try {
    const { itemType, externalId, title, subtitle, imageUrl, moodTag, metadata } = req.body;
    const updated = await SavedItem.findOneAndUpdate(
      { userId: req.user.id, item_type: itemType, external_id: externalId },
      {
        $set: {
          title,
          subtitle,
          image_url: imageUrl,
          mood_tag: moodTag,
          metadata,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    await cacheDel('admin:overview');
    return res.status(201).json({ item: formatItem(updated) });
  } catch (err) {
    console.error('Save item error:', err.message);
    return res.status(500).json({ error: 'Failed to save item.' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid item id.' });
    }

    const deleted = await SavedItem.findOneAndDelete({
      _id: id,
      userId: req.user.id,
    }).lean();

    if (!deleted) {
      return res.status(404).json({ error: 'Saved item not found.' });
    }
    await cacheDel('admin:overview');
    return res.json({ deletedId: id });
  } catch (err) {
    console.error('Delete saved item error:', err.message);
    return res.status(500).json({ error: 'Failed to remove saved item.' });
  }
});

export default router;
