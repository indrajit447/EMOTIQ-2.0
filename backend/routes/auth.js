import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = Router();

function formatUser(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role || 'user',
    status: doc.status || 'active',
    created_at: doc.created_at,
  };
}

router.post('/register', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({ name, email, passwordHash, role: 'user', status: 'active' });
    const user = formatUser(created);
    const token = signToken(user);
    return res.status(201).json({ user, token });
  } catch (err) {
    console.error('Register error:', err.message);
    return res.status(500).json({ error: 'Unable to create account. Check MongoDB connection.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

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
    const token = signToken(user);
    return res.json({ user, token });
  } catch (err) {
    console.error('Login error:', err.message);
    return res.status(500).json({ error: 'Unable to log in. Check MongoDB connection.' });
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
