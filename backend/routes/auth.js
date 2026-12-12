import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import {
  COOKIE_NAMES,
  hashOpaqueToken,
  issueSessionCookies,
  requireAuth,
  revokeRefreshCookie,
} from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendPasswordResetEmail } from '../services/mailer.js';

const router = Router();
const BCRYPT_ROUNDS = 12;

const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password is too long.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
  password: strongPassword,
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const emailOnlySchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required.'),
});

const resetSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required.'),
  code: z.string().trim().length(6, 'Reset code must be 6 digits.'),
  newPassword: strongPassword,
});

function formatUser(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role || 'user',
    status: doc.status || 'active',
    emailVerified: Boolean(doc.emailVerified),
    created_at: doc.created_at,
  };
}

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function isDevMailerFallback() {
  return !(process.env.BREVO_API_KEY || '').trim() && process.env.NODE_ENV !== 'production';
}

router.post('/register', validateBody(registerSchema), async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const created = await User.create({
      name,
      email,
      passwordHash,
      role: 'user',
      status: 'active',
      emailVerified: true,
    });

    const user = formatUser(created);
    await issueSessionCookies(res, req, user, 'user');
    return res.status(201).json({ user });
  } catch (err) {
    console.error('Register error:', err.message);
    return res.status(500).json({ error: 'Unable to create account.' });
  }
});

router.post('/login', validateBody(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;
    const userDoc = await User.findOne({ email });
    if (!userDoc) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (userDoc.status === 'suspended') {
      return res.status(403).json({ error: 'This account has been suspended by an administrator.' });
    }

    const matches = await bcrypt.compare(password, userDoc.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = formatUser(userDoc);
    await issueSessionCookies(res, req, user, 'user');
    return res.json({ user });
  } catch (err) {
    console.error('Login error:', err.message);
    return res.status(500).json({ error: 'Unable to log in.' });
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const rawRefresh = req.cookies?.[COOKIE_NAMES.userRefresh];
    if (!rawRefresh) {
      return res.status(401).json({ error: 'No refresh session.' });
    }

    const tokenHash = hashOpaqueToken(rawRefresh);
    const tokenDoc = await RefreshToken.findOne({ tokenHash, scope: 'user' });
    if (!tokenDoc || tokenDoc.revokedAt || tokenDoc.expiresAt.getTime() < Date.now()) {
      return res.status(401).json({ error: 'Refresh session expired. Please log in again.' });
    }

    const userDoc = await User.findById(tokenDoc.userId).lean();
    if (!userDoc || userDoc.status === 'suspended') {
      return res.status(401).json({ error: 'Account unavailable.' });
    }

    // Rotate refresh token
    tokenDoc.revokedAt = new Date();
    await tokenDoc.save();

    const user = formatUser(userDoc);
    await issueSessionCookies(res, req, user, 'user');
    return res.json({ user });
  } catch (err) {
    console.error('Refresh error:', err.message);
    return res.status(401).json({ error: 'Session refresh failed.' });
  }
});

router.post('/logout', async (req, res) => {
  await revokeRefreshCookie(req, res, 'user');
  return res.json({ loggedOut: true });
});

router.post('/logout-all', requireAuth, async (req, res) => {
  await RefreshToken.updateMany(
    { userId: req.user.id, scope: 'user', revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  await revokeRefreshCookie(req, res, 'user');
  return res.json({ loggedOutAll: true });
});

router.get('/sessions', requireAuth, async (req, res) => {
  try {
    const tokens = await RefreshToken.find({ userId: req.user.id })
      .sort({ created_at: -1 })
      .limit(20)
      .lean();

    return res.json({
      accessToken: {
        storage: 'httpOnly cookie (emotiq_access)',
        ttl: '15m',
        active: Boolean(req.cookies?.[COOKIE_NAMES.userAccess]),
      },
      refreshSessions: tokens.map((t) => ({
        id: String(t._id),
        scope: t.scope,
        tokenPreview: `${t.tokenHash.slice(0, 8)}...${t.tokenHash.slice(-6)}`,
        userAgent: t.userAgent || 'Browser Session',
        active: !t.revokedAt && t.expiresAt.getTime() > Date.now(),
        createdAt: t.created_at,
        expiresAt: t.expiresAt,
        revokedAt: t.revokedAt,
      })),
    });
  } catch (err) {
    console.error('Sessions error:', err.message);
    return res.status(500).json({ error: 'Failed to load sessions.' });
  }
});

router.post('/forgot-password', validateBody(emailOnlySchema), async (req, res) => {
  try {
    const { email } = req.body;
    const userDoc = await User.findOne({ email });
    if (!userDoc) {
      return res.json({
        message: 'If an account with that email exists, a reset code has been sent.',
      });
    }

    const code = generateSixDigitCode();
    userDoc.resetTokenHash = hashOpaqueToken(`${email}:${code}`);
    userDoc.resetExpires = new Date(Date.now() + 15 * 60 * 1000);
    await userDoc.save();

    const clientBase = (process.env.CLIENT_URL || 'https://localhost:5173').replace(/\/+$/, '');
    const resetUrl = `${clientBase}/?resetEmail=${encodeURIComponent(email)}&code=${code}`;
    await sendPasswordResetEmail({ to: email, name: userDoc.name, code, resetUrl });

    return res.json({
      message: 'If an account with that email exists, a 6-digit reset code has been sent.',
      ...(isDevMailerFallback() ? { devCode: code } : {}),
    });
  } catch (err) {
    console.error('Forgot password error:', err.message);
    return res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

router.post('/reset-password', validateBody(resetSchema), async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    const userDoc = await User.findOne({ email });
    const expectedHash = hashOpaqueToken(`${email}:${code}`);

    if (
      !userDoc ||
      !userDoc.resetTokenHash ||
      userDoc.resetTokenHash !== expectedHash ||
      !userDoc.resetExpires ||
      userDoc.resetExpires.getTime() < Date.now()
    ) {
      return res.status(400).json({ error: 'Reset code is invalid or expired.' });
    }

    userDoc.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    userDoc.resetTokenHash = '';
    userDoc.resetExpires = null;
    await userDoc.save();

    // Revoke all active refresh sessions after password reset
    await RefreshToken.updateMany(
      { userId: userDoc._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    return res.json({ message: 'Password updated successfully. Please log in.' });
  } catch (err) {
    console.error('Reset password error:', err.message);
    return res.status(500).json({ error: 'Password reset failed.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const userDoc = await User.findById(req.user.id).lean();
    if (!userDoc) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (userDoc.status === 'suspended') {
      return res.status(403).json({ error: 'This account has been suspended.' });
    }
    return res.json({ user: formatUser(userDoc) });
  } catch (err) {
    console.error('Auth me error:', err.message);
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

export default router;
