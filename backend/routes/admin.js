import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { z } from 'zod';
import { User } from '../models/User.js';
import { EmotionLog } from '../models/EmotionLog.js';
import { SavedItem } from '../models/SavedItem.js';
import { AiMessage } from '../models/AiMessage.js';
import { RefreshToken } from '../models/RefreshToken.js';
import {
  COOKIE_NAMES,
  getCookieOptions,
  hashOpaqueToken,
  issueSessionCookies,
  requireSuperAdmin,
  revokeRefreshCookie,
  signPending2faToken,
  verifyPending2faToken,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { cacheGet, cacheSet, cacheDel, getCacheStats } from '../db/redis.js';
import { fetchMoviesForMood } from '../services/moviesApi.js';
import { fetchBooksForMood } from '../services/booksApi.js';

const router = Router();

const adminLoginLimiter = createRateLimiter({
  prefix: 'rl:admin_login',
  windowSeconds: 60,
  maxRequests: 15,
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email required.'),
  password: z.string().min(1, 'Password is required.'),
});

const totpCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter a 6-digit authenticator code.'),
});

const disable2faSchema = z.object({
  password: z.string().min(1, 'Current password is required.'),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter a 6-digit authenticator code.'),
});

const userPatchSchema = z
  .object({
    role: z.enum(['user', 'superadmin']).optional(),
    status: z.enum(['active', 'suspended']).optional(),
  })
  .refine((data) => data.role !== undefined || data.status !== undefined, {
    message: 'Provide role or status to update.',
  });

const previewSchema = z.object({
  mood: z.enum(['Happy', 'Calm', 'Sad', 'Stressed', 'Anxious', 'Motivated']).default('Sad'),
  intent: z.enum(['match', 'lift']).default('lift'),
  query: z.string().trim().max(120).default(''),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

function buildTotp(email, base32Secret) {
  return new OTPAuth.TOTP({
    issuer: 'EMOTIQ Super Admin',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(base32Secret),
  });
}

function formatAdminUser(doc, stats = {}) {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role || 'user',
    status: doc.status || 'active',
    emailVerified: Boolean(doc.emailVerified),
    twoFactorEnabled: Boolean(doc.twoFactorEnabled),
    created_at: doc.created_at,
    emotionCount: stats.emotionCount || 0,
    savedCount: stats.savedCount || 0,
    aiCount: stats.aiCount || 0,
    lastMood: stats.lastMood || null,
    lastActive: stats.lastActive || doc.created_at,
  };
}

/**
 * Step 1 of Super Admin login (sets httpOnly cookies or pending 2FA cookie).
 */
router.post('/login', adminLoginLimiter, validateBody(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;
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

    if (userDoc.twoFactorEnabled && userDoc.twoFactorSecret) {
      const pendingToken = signPending2faToken(String(userDoc._id));
      res.cookie(
        COOKIE_NAMES.admin2faPending,
        pendingToken,
        getCookieOptions(req, 5 * 60 * 1000)
      );
      return res.json({
        requires2fa: true,
        email: userDoc.email,
      });
    }

    const user = formatAdminUser(userDoc);
    await issueSessionCookies(res, req, user, 'admin');
    return res.json({ user, requires2fa: false });
  } catch (err) {
    console.error('Admin login error:', err.message);
    return res.status(500).json({ error: 'Admin authentication failed.' });
  }
});

/**
 * Step 2 of Super Admin login when 2FA is enabled.
 */
router.post('/2fa/verify-login', adminLoginLimiter, validateBody(totpCodeSchema), async (req, res) => {
  try {
    const pendingCookie = req.cookies?.[COOKIE_NAMES.admin2faPending];
    if (!pendingCookie) {
      return res.status(401).json({ error: '2FA challenge expired. Please log in again.' });
    }

    const payload = verifyPending2faToken(pendingCookie);
    const userDoc = await User.findById(payload.id);
    if (
      !userDoc ||
      userDoc.role !== 'superadmin' ||
      userDoc.status === 'suspended' ||
      !userDoc.twoFactorEnabled ||
      !userDoc.twoFactorSecret
    ) {
      return res.status(403).json({ error: '2FA verification not allowed.' });
    }

    const totp = buildTotp(userDoc.email, userDoc.twoFactorSecret);
    const delta = totp.validate({ token: req.body.code, window: 1 });
    if (delta === null) {
      return res.status(401).json({ error: 'Invalid 6-digit authenticator code.' });
    }

    const clearOpts = getCookieOptions(req, 0);
    delete clearOpts.maxAge;
    res.clearCookie(COOKIE_NAMES.admin2faPending, clearOpts);

    const user = formatAdminUser(userDoc);
    await issueSessionCookies(res, req, user, 'admin');
    return res.json({ user });
  } catch (err) {
    console.error('Admin 2FA verify error:', err.message);
    return res.status(401).json({ error: 'Invalid or expired 2FA session.' });
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const rawRefresh = req.cookies?.[COOKIE_NAMES.adminRefresh];
    if (!rawRefresh) {
      return res.status(401).json({ error: 'No admin refresh session.' });
    }

    const tokenHash = hashOpaqueToken(rawRefresh);
    const tokenDoc = await RefreshToken.findOne({ tokenHash, scope: 'admin' });
    if (!tokenDoc || tokenDoc.revokedAt || tokenDoc.expiresAt.getTime() < Date.now()) {
      return res.status(401).json({ error: 'Admin refresh session expired.' });
    }

    const userDoc = await User.findById(tokenDoc.userId).lean();
    if (!userDoc || userDoc.role !== 'superadmin' || userDoc.status === 'suspended') {
      return res.status(403).json({ error: 'Admin privileges unavailable.' });
    }

    tokenDoc.revokedAt = new Date();
    await tokenDoc.save();

    const user = formatAdminUser(userDoc);
    await issueSessionCookies(res, req, user, 'admin');
    return res.json({ user });
  } catch (err) {
    console.error('Admin refresh error:', err.message);
    return res.status(401).json({ error: 'Admin refresh failed.' });
  }
});

router.post('/logout', async (req, res) => {
  await revokeRefreshCookie(req, res, 'admin');
  return res.json({ loggedOut: true });
});

// Protected Super Admin routes
router.use(requireSuperAdmin);

router.get('/me', (req, res) => {
  return res.json({ user: formatAdminUser(req.adminUser) });
});

router.post('/2fa/setup', async (req, res) => {
  try {
    const userDoc = await User.findById(req.adminUser._id);
    if (!userDoc) return res.status(404).json({ error: 'Admin account not found.' });

    const secret = new OTPAuth.Secret({ size: 20 });
    userDoc.twoFactorTempSecret = secret.base32;
    await userDoc.save();

    const totp = buildTotp(userDoc.email, secret.base32);
    const otpauthUri = totp.toString();
    const qrDataUrl = await QRCode.toDataURL(otpauthUri);

    return res.json({
      qrDataUrl,
      manualSecret: secret.base32,
      otpauthUri,
    });
  } catch (err) {
    console.error('2FA setup error:', err.message);
    return res.status(500).json({ error: 'Failed to generate 2FA setup.' });
  }
});

router.post('/2fa/enable', validateBody(totpCodeSchema), async (req, res) => {
  try {
    const userDoc = await User.findById(req.adminUser._id);
    if (!userDoc || !userDoc.twoFactorTempSecret) {
      return res.status(400).json({ error: 'Start 2FA setup first before verifying.' });
    }

    const totp = buildTotp(userDoc.email, userDoc.twoFactorTempSecret);
    const delta = totp.validate({ token: req.body.code, window: 1 });
    if (delta === null) {
      return res.status(400).json({ error: 'Invalid 6-digit code. Check your authenticator clock.' });
    }

    userDoc.twoFactorSecret = userDoc.twoFactorTempSecret;
    userDoc.twoFactorTempSecret = '';
    userDoc.twoFactorEnabled = true;
    await userDoc.save();

    return res.json({ user: formatAdminUser(userDoc), twoFactorEnabled: true });
  } catch (err) {
    console.error('2FA enable error:', err.message);
    return res.status(500).json({ error: 'Failed to enable 2FA.' });
  }
});

router.post('/2fa/disable', validateBody(disable2faSchema), async (req, res) => {
  try {
    const userDoc = await User.findById(req.adminUser._id);
    if (!userDoc || !userDoc.twoFactorEnabled) {
      return res.status(400).json({ error: '2FA is not currently enabled.' });
    }

    const matches = await bcrypt.compare(req.body.password, userDoc.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Incorrect password.' });
    }

    const totp = buildTotp(userDoc.email, userDoc.twoFactorSecret);
    const delta = totp.validate({ token: req.body.code, window: 1 });
    if (delta === null) {
      return res.status(401).json({ error: 'Invalid 6-digit authenticator code.' });
    }

    userDoc.twoFactorEnabled = false;
    userDoc.twoFactorSecret = '';
    userDoc.twoFactorTempSecret = '';
    await userDoc.save();

    return res.json({ user: formatAdminUser(userDoc), twoFactorEnabled: false });
  } catch (err) {
    console.error('2FA disable error:', err.message);
    return res.status(500).json({ error: 'Failed to disable 2FA.' });
  }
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
      if (mongoose.Types.ObjectId.isValid(search)) {
        filter.$or.push({ _id: search });
      }
    }
    if (role === 'user' || role === 'superadmin') filter.role = role;
    if (status === 'active' || status === 'suspended') filter.status = status;

    const [users, emotionStats, savedStats, aiStats, sessionStats] = await Promise.all([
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
      RefreshToken.aggregate([
        { $match: { revokedAt: null, expiresAt: { $gt: new Date() } } },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ]),
    ]);

    const emoMap = new Map(emotionStats.map((e) => [String(e._id), e]));
    const savMap = new Map(savedStats.map((s) => [String(s._id), s.count]));
    const aiMap = new Map(aiStats.map((a) => [String(a._id), a.count]));
    const sessMap = new Map(sessionStats.map((s) => [String(s._id), s.count]));

    const formatted = users.map((u) => {
      const uid = String(u._id);
      const emo = emoMap.get(uid);
      return {
        ...formatAdminUser(u, {
          emotionCount: emo?.count || 0,
          lastMood: emo?.lastMood || null,
          lastActive: emo?.lastActive || u.created_at,
          savedCount: savMap.get(uid) || 0,
          aiCount: aiMap.get(uid) || 0,
        }),
        activeSessions: sessMap.get(uid) || 0,
      };
    });

    return res.json({ users: formatted });
  } catch (err) {
    console.error('Admin users error:', err.message);
    return res.status(500).json({ error: 'Failed to load users.' });
  }
});

router.get('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ObjectId.' });
    }

    const [
      userDoc,
      emotionCount,
      savedCount,
      aiCount,
      emotions,
      savedItems,
      aiMessages,
      tokens,
    ] = await Promise.all([
      User.findById(id).lean(),
      EmotionLog.countDocuments({ userId: id }),
      SavedItem.countDocuments({ userId: id }),
      AiMessage.countDocuments({ userId: id }),
      EmotionLog.find({ userId: id }).sort({ created_at: -1 }).limit(15).lean(),
      SavedItem.find({ userId: id }).sort({ created_at: -1 }).limit(15).lean(),
      AiMessage.find({ userId: id }).sort({ created_at: -1 }).limit(15).lean(),
      RefreshToken.find({ userId: id }).sort({ created_at: -1 }).limit(20).lean(),
    ]);

    if (!userDoc) {
      return res.status(404).json({ error: 'User not found for that ObjectId.' });
    }

    const now = Date.now();
    const sessions = tokens.map((t) => ({
      id: String(t._id),
      scope: t.scope,
      tokenHashPreview: `${t.tokenHash.slice(0, 10)}...${t.tokenHash.slice(-6)}`,
      userAgent: t.userAgent || 'Browser Session',
      active: !t.revokedAt && t.expiresAt.getTime() > now,
      createdAt: t.created_at,
      expiresAt: t.expiresAt,
      revokedAt: t.revokedAt,
    }));

    const latestEmotion = emotions[0];
    const activeSessions = sessions.filter((s) => s.active).length;

    return res.json({
      user: {
        ...formatAdminUser(userDoc, {
          emotionCount,
          savedCount,
          aiCount,
          lastMood: latestEmotion?.mood || null,
          lastActive: latestEmotion?.created_at || userDoc.created_at,
        }),
        updated_at: userDoc.updated_at,
        activeSessions,
      },
      emotions: emotions.map((e) => ({
        id: String(e._id),
        mood: e.mood,
        source: e.source,
        confidence: e.confidence,
        note: e.note || '',
        created_at: e.created_at,
      })),
      savedItems: savedItems.map((s) => ({
        id: String(s._id),
        itemType: s.item_type,
        title: s.title,
        subtitle: s.subtitle || '',
        moodTag: s.mood_tag || '',
        created_at: s.created_at,
      })),
      aiMessages: aiMessages.map((m) => ({
        id: String(m._id),
        role: m.role,
        mood: m.mood || '',
        content: m.content,
        created_at: m.created_at,
      })),
      sessions,
    });
  } catch (err) {
    console.error('Admin user detail error:', err.message);
    return res.status(500).json({ error: 'Failed to load user details.' });
  }
});

router.patch('/users/:id', validateBody(userPatchSchema), async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user id.' });
    }
    if (String(req.adminUser._id) === id) {
      return res.status(400).json({ error: 'You cannot demote or suspend your own active session.' });
    }

    const updated = await User.findByIdAndUpdate(id, { $set: req.body }, { new: true }).lean();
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
      RefreshToken.deleteMany({ userId: id }),
      cacheDel('admin:overview'),
    ]);

    return res.json({ deletedId: id });
  } catch (err) {
    console.error('Admin delete user error:', err.message);
    return res.status(500).json({ error: 'Failed to delete user.' });
  }
});

router.get('/users/:id/sessions', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user id.' });
    }
    const [userDoc, tokens] = await Promise.all([
      User.findById(id).lean(),
      RefreshToken.find({ userId: id }).sort({ created_at: -1 }).limit(30).lean(),
    ]);
    if (!userDoc) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({
      user: formatAdminUser(userDoc),
      tokenPolicy: {
        accessTtl: '15m (httpOnly cookie)',
        refreshTtl: '7d (httpOnly rotating cookie, SHA-256 hashed in MongoDB)',
      },
      sessions: tokens.map((t) => ({
        id: String(t._id),
        scope: t.scope,
        tokenHashPreview: `${t.tokenHash.slice(0, 10)}...${t.tokenHash.slice(-6)}`,
        userAgent: t.userAgent || 'Browser Session',
        active: !t.revokedAt && t.expiresAt.getTime() > Date.now(),
        createdAt: t.created_at,
        expiresAt: t.expiresAt,
        revokedAt: t.revokedAt,
      })),
    });
  } catch (err) {
    console.error('Admin user sessions error:', err.message);
    return res.status(500).json({ error: 'Failed to load user token sessions.' });
  }
});

router.post('/users/:id/revoke-sessions', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user id.' });
    }
    const result = await RefreshToken.updateMany(
      { userId: id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    return res.json({ revokedCount: result.modifiedCount || 0 });
  } catch (err) {
    console.error('Revoke user sessions error:', err.message);
    return res.status(500).json({ error: 'Failed to revoke user sessions.' });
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
    await cacheDel('admin:overview');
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
    await cacheDel('admin:overview');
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

router.post('/recommendations/preview', validateBody(previewSchema), async (req, res) => {
  try {
    const { mood, intent, query, page } = req.body;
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
