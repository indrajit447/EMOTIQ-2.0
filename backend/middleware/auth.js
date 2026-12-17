import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';

const getSecret = () => process.env.JWT_SECRET || 'emotiq_dev_secret_change_in_production_2026';
const getRefreshSecret = () =>
  process.env.REFRESH_SECRET || `${getSecret()}_refresh`;

export const COOKIE_NAMES = {
  userAccess: 'emotiq_access',
  userRefresh: 'emotiq_refresh',
  adminAccess: 'emotiq_admin_access',
  adminRefresh: 'emotiq_admin_refresh',
  admin2faPending: 'emotiq_admin_2fa_pending',
};

export function hashOpaqueToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

export function getCookieOptions(req, maxAgeMs) {
  const crossSite = process.env.COOKIE_CROSS_SITE === 'true';
  const isHttps =
    Boolean(req?.secure) ||
    req?.headers?.['x-forwarded-proto'] === 'https' ||
    crossSite;

  return {
    httpOnly: true,
    path: '/',
    maxAge: maxAgeMs,
    sameSite: crossSite ? 'none' : 'lax',
    secure: isHttps,
  };
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role || 'user',
    },
    getSecret(),
    { expiresIn: '15m' }
  );
}

export function signPending2faToken(userId) {
  return jwt.sign({ id: userId, pending2fa: true }, getRefreshSecret(), { expiresIn: '5m' });
}

export function verifyPending2faToken(token) {
  const payload = jwt.verify(token, getRefreshSecret());
  if (!payload?.pending2fa || !payload?.id) {
    throw new Error('Invalid 2FA session.');
  }
  return payload;
}

/**
 * Issues short-lived access JWT + rotating opaque refresh token in httpOnly cookies.
 */
export async function issueSessionCookies(res, req, user, scope = 'user') {
  const accessToken = signAccessToken(user);
  const rawRefresh = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashOpaqueToken(rawRefresh);
  const refreshDaysMs = 7 * 24 * 60 * 60 * 1000;

  await RefreshToken.create({
    userId: user.id,
    tokenHash,
    scope,
    expiresAt: new Date(Date.now() + refreshDaysMs),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
  });

  const accessCookie =
    scope === 'admin' ? COOKIE_NAMES.adminAccess : COOKIE_NAMES.userAccess;
  const refreshCookie =
    scope === 'admin' ? COOKIE_NAMES.adminRefresh : COOKIE_NAMES.userRefresh;

  res.cookie(accessCookie, accessToken, getCookieOptions(req, 15 * 60 * 1000));
  res.cookie(refreshCookie, rawRefresh, getCookieOptions(req, refreshDaysMs));
}

export async function revokeRefreshCookie(req, res, scope = 'user') {
  const accessCookie =
    scope === 'admin' ? COOKIE_NAMES.adminAccess : COOKIE_NAMES.userAccess;
  const refreshCookie =
    scope === 'admin' ? COOKIE_NAMES.adminRefresh : COOKIE_NAMES.userRefresh;

  const rawRefresh = req.cookies?.[refreshCookie];
  if (rawRefresh) {
    await RefreshToken.updateOne(
      { tokenHash: hashOpaqueToken(rawRefresh), revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  const clearOpts = getCookieOptions(req, 0);
  delete clearOpts.maxAge;
  res.clearCookie(accessCookie, clearOpts);
  res.clearCookie(refreshCookie, clearOpts);
}

function extractToken(req, cookieName) {
  if (req.cookies?.[cookieName]) {
    return req.cookies[cookieName];
  }
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

/**
 * Verifies user session via httpOnly cookie (or Bearer token fallback).
 */
export function requireAuth(req, res, next) {
  const token = extractToken(req, COOKIE_NAMES.userAccess);
  const canRefresh = Boolean(req.cookies?.[COOKIE_NAMES.userRefresh]);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.', canRefresh });
  }
  try {
    req.user = jwt.verify(token, getSecret());
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Refreshing...', canRefresh });
  }
}

/**
 * Verifies Super Admin session via httpOnly admin cookie (or Bearer fallback) + live MongoDB role check.
 */
export async function requireSuperAdmin(req, res, next) {
  const token = extractToken(req, COOKIE_NAMES.adminAccess);
  if (!token) {
    return res.status(401).json({ error: 'Super Admin authentication required.' });
  }
  try {
    const payload = jwt.verify(token, getSecret());
    req.user = payload;
    const userDoc = await User.findById(payload.id).lean();
    if (!userDoc) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }
    if (userDoc.status === 'suspended') {
      return res.status(403).json({ error: 'This account is suspended.' });
    }
    if (userDoc.role !== 'superadmin') {
      return res.status(403).json({ error: 'Super Admin access required.' });
    }
    req.adminUser = userDoc;
    return next();
  } catch {
    return res.status(401).json({ error: 'Admin session expired.' });
  }
}
