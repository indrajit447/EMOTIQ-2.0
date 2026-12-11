import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';

/**
 * Ensures at least one Super Admin account exists using ADMIN_EMAIL / ADMIN_PASSWORD from .env.
 */
export async function ensureSuperAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin@emotiq.local').trim().toLowerCase();
  const password = (process.env.ADMIN_PASSWORD || 'Admin@123456').trim();
  const name = (process.env.ADMIN_NAME || 'Super Admin').trim();

  if (!email || !password) return;

  const existing = await User.findOne({ email });
  if (!existing) {
    const passwordHash = await bcrypt.hash(password, 10);
    await User.create({
      name,
      email,
      passwordHash,
      role: 'superadmin',
      status: 'active',
    });
    console.log(`Seeded Super Admin account: ${email}`);
  } else if (existing.role !== 'superadmin') {
    existing.role = 'superadmin';
    existing.status = 'active';
    await existing.save();
    console.log(`Upgraded ${email} to superadmin role.`);
  }
}
