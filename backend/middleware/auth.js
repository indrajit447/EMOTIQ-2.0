import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

const getSecret = () => process.env.JWT_SECRET || 'emotiq_dev_secret_change_in_production_2026';

/**
 * Signs a JWT for an authenticated user.
 */
export function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role || 'user',
    },
    getSecret(),
    { expiresIn: '7d' }
  );
}

/**
 * Express middleware verifying Bearer token and attaching req.user.
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const payload = jwt.verify(token, getSecret());
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }
}

/**
 * Express middleware verifying the user is an active Super Admin in MongoDB.
 */
export async function requireSuperAdmin(req, res, next) {
  try {
    const userDoc = await User.findById(req.user?.id).lean();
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
    return res.status(500).json({ error: 'Authorization check failed.' });
  }
}
