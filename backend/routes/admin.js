import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { EmotionLog } from '../models/EmotionLog.js';
import { SavedItem } from '../models/SavedItem.js';
import { AiMessage } from '../models/AiMessage.js';
import { requireAuth, requireSuperAdmin, signToken } from '../middleware/auth.js';
import { cacheGet, cacheSet, cacheDel, getCacheStats } from '../db/redis.js';
import { fetchMoviesForMood } from '../services/moviesApi.js';
import { fetchBooksForMood } from '../services/booksApi.js';

const router = Router();

function formatAdminUser(doc, stats = {}) {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role || 'user',
    status: doc.status || 'active',
    created_at: doc.created_at,
    emotionCount: stats.emotionCount || 0,
    savedCount: stats.savedCount || 0,
    aiCount: stats.aiCount || 0,
    lastMood: stats.lastMood || null,
    lastActive: stats.lastActive || doc.created_at,
  };
}

/**
 * Dedicated Super Admin login endpoint.
 */
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const userDoc = await User.findOne({ email });
    if (!userDoc) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const matches = await bcrypt.compare(password, userDoc.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if (userDoc.status === 'suspended') {
      return res.status(403).json({ error: 'This admin account is suspended.' });
    }
    if (userDoc.role !== 'superadmin') {
      return res.status(403).json({ error: 'Access denied. Super Admin privileges required.' });
    }

    const user = formatAdminUser(userDoc);
    const token = signToken(user);
    return res.json({ user, token });
  } catch (err) {
    console.error('Admin login error:', err.message);
    return res.status(500).json({ error: 'Admin authentication failed.' });
  }
});

// All remaining /api/admin routes require valid JWT + superadmin role
router.use(requireAuth, requireSuperAdmin);

router.get('/me', (req, res) => {
  return res.json({ user: formatAdminUser(req.adminUser) });
});

router.get('/overview', async (_req, res) => {
  try {
    const cached = await cacheGet('admin:overview');
    if (cached) {
      const cacheStats = await getCacheStats();
      return res.json({
        ...cached,
        integrations: { ...cached.integrations, redis: cacheStats },
      });
    }

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      superAdmins,
      newUsers7d,
      totalEmotions,
      cameraEmotions,
      totalSaved,
      totalAiMessages,
      moodBreakdown,
      dailyTrend,
      topSaved,
      recentUsers,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ status: { $ne: 'suspended' } }),
      User.countDocuments({ status: 'suspended' }),
      User.countDocuments({ role: 'superadmin' }),
      User.countDocuments({ created_at: { $gte: sevenDaysAgo } }),
      EmotionLog.countDocuments(),
      EmotionLog.countDocuments({ source: { $in: ['camera', 'photo'] } }),
      SavedItem.countDocuments(),
      AiMessage.countDocuments(),
      EmotionLog.aggregate([
        { $group: { _id: '$mood', count: { $sum: 1 }, avgConf: { $avg: '$confidence' } } },
        { $sort: { count: -1 } },
      ]),
      EmotionLog.aggregate([
        { $match: { created_at: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      SavedItem.aggregate([
        {
          $group: {
            _id: { title: '$title', item_type: '$item_type', image_url: '$image_url' },
            saves: { $sum: 1 },
            moods: { $addToSet: '$mood_tag' },
          },
        },
        { $sort: { saves: -1 } },
        { $limit: 6 },
      ]),
      User.find().sort({ created_at: -1 }).limit(5).lean(),
    ]);

    const rawOpenRouter = (process.env.OPENROUTER_API_KEY || '').trim();
    const hasGroq = Boolean((process.env.GROQ_API_KEY || '').trim() || rawOpenRouter.startsWith('gsk_'));
    const cacheStats = await getCacheStats();

    const payload = {
      kpis: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        superAdmins,
        newUsers7d,
        totalEmotions,
        cameraEmotions,
        cameraRate: totalEmotions > 0 ? Math.round((cameraEmotions / totalEmotions) * 100) : 0,
        totalSaved,
        totalAiMessages,
      },
      moodBreakdown: moodBreakdown.map((m) => ({
        mood: m._id,
        count: m.count,
        avgConfidence: Math.round((m.avgConf || 0) * 100),
      })),
      dailyTrend: dailyTrend.map((d) => ({ date: d._id, count: d.count })),
      topSaved: topSaved.map((s) => ({
        title: s._id.title,
        itemType: s._id.item_type,
        imageUrl: s._id.image_url,
        saves: s.saves,
        moods: s.moods.filter(Boolean),
      })),
      recentUsers: recentUsers.map((u) => formatAdminUser(u)),
      integrations: {
        mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
        redis: cacheStats,
        tmdb: Boolean((process.env.TMDB_API_KEY || '').trim() || (process.env.TMDB_ACCESS_TOKEN || '').trim()),
        openLibrary: true,
        groq: hasGroq,
        gemini: Boolean((process.env.GEMINI_API_KEY || '').trim()),
        pollinations: true,
      },
    };

    await cacheSet('admin:overview', payload, 30);
    return res.json(payload);
  } catch (err) {
    console.error('Admin overview error:', err.message);
    return res.status(500).json({ error: 'Failed to load overview metrics.' });
  }
});

router.get('/users', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const role = String(req.query.role || '').trim();
    const status = String(req.query.status || '').trim();

    const filter = {};
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }
    if (role === 'user' || role === 'superadmin') filter.role = role;
    if (status === 'active' || status === 'suspended') filter.status = status;

    const [users, emotionStats, savedStats, aiStats] = await Promise.all([
      User.find(filter).sort({ created_at: -1 }).lean(),
      EmotionLog.aggregate([
        { $sort: { created_at: -1 } },
        {
          $group: {
            _id: '$userId',
            count: { $sum: 1 },
            lastMood: { $first: '$mood' },
            lastActive: { $first: '$created_at' },
          },
        },
      ]),
      SavedItem.aggregate([{ $group: { _id: '$userId', count: { $sum: 1 } } }]),
      AiMessage.aggregate([{ $group: { _id: '$userId', count: { $sum: 1 } } }]),
    ]);

    const emoMap = new Map(emotionStats.map((e) => [String(e._id), e]));
    const savMap = new Map(savedStats.map((s) => [String(s._id), s.count]));
    const aiMap = new Map(aiStats.map((a) => [String(a._id), a.count]));

    const formatted = users.map((u) => {
      const uid = String(u._id);
      const emo = emoMap.get(uid);
      return formatAdminUser(u, {
        emotionCount: emo?.count || 0,
        lastMood: emo?.lastMood || null,
        lastActive: emo?.lastActive || u.created_at,
        savedCount: savMap.get(uid) || 0,
        aiCount: aiMap.get(uid) || 0,
      });
    });

    return res.json({ users: formatted });
  } catch (err) {
    console.error('Admin users error:', err.message);
    return res.status(500).json({ error: 'Failed to load users.' });
  }
});

router.patch('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user id.' });
    }

    if (String(req.adminUser._id) === id) {
      return res.status(400).json({ error: 'You cannot demote or suspend your own active session.' });
    }

    const updates = {};
    if (req.body?.role === 'user' || req.body?.role === 'superadmin') {
      updates.role = req.body.role;
    }
    if (req.body?.status === 'active' || req.body?.status === 'suspended') {
      updates.status = req.body.status;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid updates provided.' });
    }

    const updated = await User.findByIdAndUpdate(id, { $set: updates }, { new: true }).lean();
    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }

    await cacheDel('admin:overview');
    return res.json({ user: formatAdminUser(updated) });
  } catch (err) {
    console.error('Admin user update error:', err.message);
    return res.status(500).json({ error: 'Failed to update user.' });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user id.' });
    }
    if (String(req.adminUser._id) === id) {
      return res.status(400).json({ error: 'You cannot delete your own Super Admin account.' });
    }

    const deleted = await User.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'User not found.' });
    }

    await Promise.all([
      EmotionLog.deleteMany({ userId: id }),
      SavedItem.deleteMany({ userId: id }),
      AiMessage.deleteMany({ userId: id }),
      cacheDel('admin:overview'),
    ]);

    return res.json({ deletedId: id });
  } catch (err) {
    console.error('Admin delete user error:', err.message);
    return res.status(500).json({ error: 'Failed to delete user.' });
  }
});

router.get('/emotions', async (req, res) => {
  try {
    const mood = String(req.query.mood || '').trim();
    const source = String(req.query.source || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 60));

    const filter = {};
    if (mood) filter.mood = mood;
    if (source) filter.source = source;

    const logs = await EmotionLog.find(filter)
      .sort({ created_at: -1 })
      .limit(limit)
      .populate('userId', 'name email')
      .lean();

    return res.json({
      logs: logs.map((l) => ({
        id: String(l._id),
        mood: l.mood,
        source: l.source,
        confidence: l.confidence,
        note: l.note,
        created_at: l.created_at,
        user: l.userId
          ? { id: String(l.userId._id), name: l.userId.name, email: l.userId.email }
          : { id: '', name: 'Deleted User', email: '' },
      })),
    });
  } catch (err) {
    console.error('Admin emotions error:', err.message);
    return res.status(500).json({ error: 'Failed to load emotion logs.' });
  }
});

router.delete('/emotions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid log id.' });
    }
    const deleted = await EmotionLog.findByIdAndDelete(id).lean();
    if (!deleted) return res.status(404).json({ error: 'Log not found.' });
    return res.json({ deletedId: id });
  } catch (err) {
    console.error('Admin delete emotion error:', err.message);
    return res.status(500).json({ error: 'Failed to delete emotion log.' });
  }
});

router.get('/saved', async (req, res) => {
  try {
    const type = String(req.query.type || '').trim();
    const filter = type === 'movie' || type === 'book' ? { item_type: type } : {};

    const items = await SavedItem.find(filter)
      .sort({ created_at: -1 })
      .limit(80)
      .populate('userId', 'name email')
      .lean();

    return res.json({
      items: items.map((item) => ({
        id: String(item._id),
        itemType: item.item_type,
        externalId: item.external_id,
        title: item.title,
        subtitle: item.subtitle,
        imageUrl: item.image_url,
        moodTag: item.mood_tag,
        created_at: item.created_at,
        user: item.userId
          ? { id: String(item.userId._id), name: item.userId.name, email: item.userId.email }
          : { id: '', name: 'Deleted User', email: '' },
      })),
    });
  } catch (err) {
    console.error('Admin saved items error:', err.message);
    return res.status(500).json({ error: 'Failed to load saved items.' });
  }
});

router.delete('/saved/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid item id.' });
    }
    const deleted = await SavedItem.findByIdAndDelete(id).lean();
    if (!deleted) return res.status(404).json({ error: 'Saved item not found.' });
    return res.json({ deletedId: id });
  } catch (err) {
    console.error('Admin delete saved item error:', err.message);
    return res.status(500).json({ error: 'Failed to remove saved item.' });
  }
});

router.get('/ai-logs', async (_req, res) => {
  try {
    const messages = await AiMessage.find()
      .sort({ created_at: -1 })
      .limit(80)
      .populate('userId', 'name email')
      .lean();

    return res.json({
      messages: messages.map((m) => ({
        id: String(m._id),
        moodContext: m.mood_context,
        role: m.role,
        content: m.content,
        suggestions: Array.isArray(m.suggestions) ? m.suggestions : [],
        created_at: m.created_at,
        user: m.userId
          ? { id: String(m.userId._id), name: m.userId.name, email: m.userId.email }
          : { id: '', name: 'Deleted User', email: '' },
      })),
    });
  } catch (err) {
    console.error('Admin AI logs error:', err.message);
    return res.status(500).json({ error: 'Failed to load AI logs.' });
  }
});

router.post('/recommendations/preview', async (req, res) => {
  try {
    const mood = String(req.body?.mood || 'Sad');
    const intent = req.body?.intent === 'lift' ? 'lift' : 'match';
    const query = String(req.body?.query || '').trim();
    const page = Math.max(1, Number(req.body?.page) || 1);

    const [movies, books] = await Promise.all([
      fetchMoviesForMood(mood, intent, { page, query }),
      fetchBooksForMood(mood, intent, { page, query }),
    ]);

    return res.json({ mood, intent, query, page, movies, books });
  } catch (err) {
    console.error('Admin preview error:', err.message);
    return res.status(500).json({ error: 'Failed to preview recommendations.' });
  }
});

export default router;
