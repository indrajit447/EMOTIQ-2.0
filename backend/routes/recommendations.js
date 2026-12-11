import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { fetchBooksForMood } from '../services/booksApi.js';
import { fetchMoviesForMood } from '../services/moviesApi.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const mood = String(req.query.mood || 'Calm');
    const intent = req.query.intent === 'lift' ? 'lift' : 'match';
    const page = Math.max(1, Math.min(500, Number(req.query.page) || 1));
    const query = String(req.query.query || '').trim().slice(0, 120);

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
