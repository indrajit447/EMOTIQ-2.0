import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { connectMongo } from './db/connect.js';
import { connectRedis, getCacheStats } from './db/redis.js';
import { ensureSuperAdmin } from './db/seedAdmin.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/auth.js';
import emotionRoutes from './routes/emotions.js';
import recommendationRoutes from './routes/recommendations.js';
import savedRoutes from './routes/saved.js';
import aiRoutes from './routes/ai.js';
import adminRoutes from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '.env') });

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  const cache = await getCacheStats();
  if (connected) {
    return res.json({ status: 'ok', database: 'mongodb connected', cache });
  }
  return res.status(503).json({
    status: 'degraded',
    database: 'mongodb disconnected',
    cache,
    error: 'Verify MONGODB_URI in backend/.env and ensure MongoDB is running.',
  });
});

const authLimiter = createRateLimiter({ prefix: 'rl:auth', windowSeconds: 60, maxRequests: 30 });
const aiLimiter = createRateLimiter({ prefix: 'rl:ai', windowSeconds: 60, maxRequests: 25 });

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/emotions', emotionRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/saved', savedRoutes);
app.use('/api/ai', aiLimiter, aiRoutes);
app.use('/api/admin', adminRoutes);

async function start() {
  try {
    await connectMongo();
    console.log('MongoDB connected for EMOTIQ.');
    await ensureSuperAdmin();
  } catch (err) {
    console.error(
      'MongoDB connection warning (verify MONGODB_URI in backend/.env):',
      err.message
    );
  }

  await connectRedis();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EMOTIQ API server listening on http://localhost:${PORT}`);
  });
}

start();
