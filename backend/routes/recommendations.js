import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateQuery } from '../middleware/validate.js';
import { fetchBooksForMood } from '../services/booksApi.js';
import { fetchMoviesForMood } from '../services/moviesApi.js';

const router = Router();

const recQuerySchema = z.object({
  mood: z.enum(['Happy', 'Calm', 'Sad', 'Stressed', 'Anxious', 'Motivated']).default('Calm'),
  intent: z.enum(['match', 'lift']).default('match'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  query: z.string().trim().max(120).default(''),
});

router.get('/', requireAuth, validateQuery(recQuerySchema), async (req, res) => {
  try {
    const { mood, intent, page, query } = req.validatedQuery;
    const [movies, books] = await Promise.all([
      fetchMoviesForMood(mood, intent, { page, query }),
      fetchBooksForMood(mood, intent, { page, query }),
    ]);

    return res.json({ mood, intent, page, query, movies, books });
  } catch (err) {
    console.error('Recommendations error:', err.message);
    return res.status(500).json({ error: 'Failed to load recommendations.' });
  }
});

export default router;
