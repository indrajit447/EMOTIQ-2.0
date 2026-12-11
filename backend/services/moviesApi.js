import { getMoodProfile } from './moodMap.js';
import { cacheGet, cacheSet } from '../db/redis.js';

const CACHE_TTL_SECONDS = 15 * 60;

const FALLBACK_MOVIES = {
  Happy: [
    { externalId: 'cur-happy-1', title: 'Zindagi Na Milegi Dobara', subtitle: 'Adventure · Friendship', year: 2011, description: 'Celebrate life, friendship, and new horizons across Spain.' },
    { externalId: 'cur-happy-2', title: 'Chef', subtitle: 'Comedy · Feel-Good', year: 2014, description: 'Warm, rhythmic comfort about passion, food, and family.' },
    { externalId: 'cur-happy-3', title: 'Paddington 2', subtitle: 'Family · Comedy', year: 2017, description: 'Pure cinematic joy filled with kindness and charm.' },
  ],
  Calm: [
    { externalId: 'cur-calm-1', title: 'The Secret Life of Walter Mitty', subtitle: 'Adventure · Reflection', year: 2013, description: 'A quiet, visually breathtaking journey of discovery.' },
    { externalId: 'cur-calm-2', title: 'Paterson', subtitle: 'Drama · Slice of Life', year: 2016, description: 'Gentle beauty in everyday routines and quiet poetry.' },
    { externalId: 'cur-calm-3', title: 'My Neighbor Totoro', subtitle: 'Animation · Family', year: 1988, description: 'Peaceful countryside wonder and restorative warmth.' },
  ],
  Sad: [
    { externalId: 'cur-sad-1', title: 'The Pursuit of Happyness', subtitle: 'Biography · Drama', year: 2006, description: 'A deeply moving story of hope and perseverance.' },
    { externalId: 'cur-sad-2', title: 'Soul', subtitle: 'Animation · Music', year: 2020, description: 'A gentle reminder of what makes everyday living meaningful.' },
    { externalId: 'cur-sad-3', title: 'Good Will Hunting', subtitle: 'Drama · Healing', year: 1997, description: 'Compassion, growth, and letting people in.' },
  ],
  Stressed: [
    { externalId: 'cur-stressed-1', title: '3 Idiots', subtitle: 'Comedy · Inspiration', year: 2009, description: 'Laughter, friendship, and releasing unrealistic pressure.' },
    { externalId: 'cur-stressed-2', title: "Kiki's Delivery Service", subtitle: 'Animation · Cozy', year: 1989, description: 'A soothing story about burnout, rest, and finding your pace.' },
    { externalId: 'cur-stressed-3', title: 'The Intern', subtitle: 'Comedy · Workplace', year: 2015, description: 'Gentle humor and calm mentorship without heavy conflict.' },
  ],
  Anxious: [
    { externalId: 'cur-anxious-1', title: 'Inside Out', subtitle: 'Animation · Emotional', year: 2015, description: 'A reassuring look at why every emotion has a helpful role.' },
    { externalId: 'cur-anxious-2', title: 'Marcel the Shell with Shoes On', subtitle: 'Mockumentary · Gentle', year: 2021, description: 'Soft, comforting, and disarmingly kind.' },
    { externalId: 'cur-anxious-3', title: 'School of Rock', subtitle: 'Comedy · Music', year: 2003, description: 'Upbeat energy that shifts worry into playful momentum.' },
  ],
  Motivated: [
    { externalId: 'cur-mot-1', title: 'Dangal', subtitle: 'Sports · Biography', year: 2016, description: 'Relentless grit, training, and breaking barriers.' },
    { externalId: 'cur-mot-2', title: 'Hidden Figures', subtitle: 'History · Drama', year: 2016, description: 'Brilliance, teamwork, and achieving the extraordinary.' },
    { externalId: 'cur-mot-3', title: 'Spider-Man: Into the Spider-Verse', subtitle: 'Animation · Action', year: 2018, description: 'High-energy visual storytelling about taking a leap of faith.' },
  ],
};

function stripHtml(text = '') {
  return String(text).replace(/<[^>]*>/g, '').trim();
}

function getTmdbAuth() {
  const rawToken = (process.env.TMDB_ACCESS_TOKEN || '').trim();
  const rawKey = (process.env.TMDB_API_KEY || '').trim();

  if (rawToken) {
    return { type: 'bearer', value: rawToken };
  }
  if (rawKey.startsWith('eyJ')) {
    return { type: 'bearer', value: rawKey };
  }
  if (rawKey) {
    return { type: 'apikey', value: rawKey };
  }
  return null;
}

/**
 * Fetches mood-tailored or searched movies via TMDB (1,000,000+ movies, v3 key or v4 Bearer token),
 * with TVMaze free keyless API and curated movie list fallbacks.
 */
export async function fetchMoviesForMood(mood, intent = 'match', { page = 1, query = '' } = {}) {
  const profile = getMoodProfile(mood, intent);
  const safePage = Math.max(1, Math.min(500, Number(page) || 1));
  const cleanQuery = String(query || '').trim();
  const tmdbAuth = getTmdbAuth();

  const cacheKey = `rec:movies:${profile.mood}:${profile.intent}:p${safePage}:q${cleanQuery}:${Boolean(tmdbAuth)}`;
  const cached = await cacheGet(cacheKey);
  if (cached) {
    return cached;
  }

  if (tmdbAuth) {
    try {
      const withoutParam = profile.tmdbWithoutGenres
        ? `&without_genres=${encodeURIComponent(profile.tmdbWithoutGenres)}`
        : '';
      const baseEndpoint = cleanQuery
        ? `https://api.themoviedb.org/3/search/movie?query=${encodeURIComponent(cleanQuery)}&include_adult=false&language=en-US&page=${safePage}`
        : `https://api.themoviedb.org/3/discover/movie?with_genres=${encodeURIComponent(profile.tmdbGenres)}${withoutParam}&sort_by=popularity.desc&vote_average.gte=6.8&vote_count.gte=500&include_adult=false&language=en-US&page=${safePage}`;

      const url =
        tmdbAuth.type === 'apikey'
          ? `${baseEndpoint}&api_key=${encodeURIComponent(tmdbAuth.value)}`
          : baseEndpoint;

      const headers =
        tmdbAuth.type === 'bearer'
          ? { Authorization: `Bearer ${tmdbAuth.value}`, Accept: 'application/json' }
          : { Accept: 'application/json' };

      const res = await fetch(url, { headers, signal: AbortSignal.timeout(7000) });
      if (res.ok) {
        const payload = await res.json();
        const items = (payload.results || []).slice(0, 9).map((m) => ({
          itemType: 'movie',
          externalId: `tmdb-${m.id}`,
          title: m.title,
          subtitle: `TMDB ★ ${Number(m.vote_average || 0).toFixed(1)} · ${m.vote_count || 0} votes`,
          year: m.release_date ? m.release_date.slice(0, 4) : '',
          genre: cleanQuery ? `Search: ${cleanQuery}` : profile.listTitle,
          imageUrl: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : '',
          description: m.overview || profile.reason,
          externalUrl: `https://www.themoviedb.org/movie/${m.id}`,
          source: 'TMDB API',
        }));

        const data = {
          listTitle: cleanQuery ? `TMDB Movie Search: "${cleanQuery}"` : profile.listTitle,
          reason: cleanQuery
            ? `Showing results from TMDB's 1,000,000+ movie catalog (Page ${safePage}).`
            : profile.reason,
          provider: 'TMDB API (1M+ Movies)',
          page: safePage,
          totalPages: Math.min(500, Number(payload.total_pages || 1)),
          totalResults: Number(payload.total_results || items.length),
          needsTmdbKey: false,
          items,
        };
        await cacheSet(cacheKey, data, CACHE_TTL_SECONDS);
        return data;
      }
      console.warn(`TMDB HTTP ${res.status} — verify TMDB_API_KEY in backend/.env`);
    } catch (err) {
      console.warn('TMDB request failed, using keyless fallback:', err.message);
    }
  }

  // Free keyless TVMaze fallback (returns live posters & ratings with zero API key)
  try {
    const searchTerm = cleanQuery || profile.itunesTerm.split(' ')[0] || 'drama';
    const tvRes = await fetch(
      `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(searchTerm)}`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (tvRes.ok) {
      const payload = await tvRes.json();
      const items = (Array.isArray(payload) ? payload : [])
        .map((entry) => entry.show)
        .filter(Boolean)
        .slice(0, 6)
        .map((show) => ({
          itemType: 'movie',
          externalId: `tvmaze-${show.id}`,
          title: show.name,
          subtitle: `${(show.genres || []).slice(0, 2).join(' · ') || 'Series'}${
            show.rating?.average ? ` · ★ ${show.rating.average}` : ''
          }`,
          year: show.premiered ? show.premiered.slice(0, 4) : '',
          genre: (show.genres || []).join(' · ') || 'Screen Pick',
          imageUrl: show.image?.medium || show.image?.original || '',
          description: stripHtml(show.summary) || profile.reason,
          externalUrl: show.url || '',
          source: 'TVMaze Free API',
        }));

      if (items.length > 0) {
        const data = {
          listTitle: cleanQuery ? `Screen Results: "${cleanQuery}"` : profile.listTitle,
          reason: profile.reason,
          provider: 'TVMaze Free API (Add TMDB_API_KEY for 1M+ Movies)',
          page: 1,
          totalPages: 1,
          totalResults: items.length,
          needsTmdbKey: true,
          items,
        };
        await cacheSet(cacheKey, data, CACHE_TTL_SECONDS);
        return data;
      }
    }
  } catch (err) {
    console.warn('TVMaze fallback triggered:', err.message);
  }

  const fallbackItems = (FALLBACK_MOVIES[profile.mood] || FALLBACK_MOVIES.Calm).map((m) => ({
    itemType: 'movie',
    externalId: m.externalId,
    title: m.title,
    subtitle: m.subtitle,
    year: m.year,
    genre: m.subtitle,
    imageUrl: '',
    description: m.description,
    externalUrl: `https://www.themoviedb.org/search?query=${encodeURIComponent(m.title)}`,
    source: 'Curated Fallback',
  }));

  return {
    listTitle: profile.listTitle,
    reason: profile.reason,
    provider: 'Curated Movie List (Add TMDB_API_KEY for 1M+ Movies)',
    page: 1,
    totalPages: 1,
    totalResults: fallbackItems.length,
    needsTmdbKey: true,
    items: fallbackItems,
  };
}
