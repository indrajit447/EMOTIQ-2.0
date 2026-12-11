import { getMoodProfile } from './moodMap.js';
import { cacheGet, cacheSet } from '../db/redis.js';

const CACHE_TTL_SECONDS = 15 * 60;

const FALLBACK_BOOKS = {
  Happy: [
    { externalId: 'ol-happy-1', title: 'The House in the Cerulean Sea', author: 'TJ Klune', year: 2020, description: 'A heartwarming story about belonging, kindness, and unexpected joy.' },
    { externalId: 'ol-happy-2', title: 'Project Hail Mary', author: 'Andy Weir', year: 2021, description: 'An uplifting, inventive sci-fi adventure driven by curiosity and friendship.' },
    { externalId: 'ol-happy-3', title: 'A Walk in the Woods', author: 'Bill Bryson', year: 1998, description: 'Witty travel storytelling full of warmth and humor.' },
  ],
  Calm: [
    { externalId: 'ol-calm-1', title: 'Braiding Sweetgrass', author: 'Robin Wall Kimmerer', year: 2013, description: 'Gentle reflections on nature, gratitude, and quiet attentiveness.' },
    { externalId: 'ol-calm-2', title: 'Before the Coffee Gets Cold', author: 'Toshikazu Kawaguchi', year: 2015, description: 'A serene, contemplative tale set in a small Tokyo cafe.' },
    { externalId: 'ol-calm-3', title: 'Meditations', author: 'Marcus Aurelius', year: 180, description: 'Timeless reflections for steadiness and inner calm.' },
  ],
  Sad: [
    { externalId: 'ol-sad-1', title: 'The Midnight Library', author: 'Matt Haig', year: 2020, description: 'A compassionate story about regret, second chances, and choosing life.' },
    { externalId: 'ol-sad-2', title: 'The Boy, the Mole, the Fox and the Horse', author: 'Charlie Mackesy', year: 2019, description: 'Illustrated comfort about kindness, hope, and asking for help.' },
    { externalId: 'ol-sad-3', title: 'Reasons to Stay Alive', author: 'Matt Haig', year: 2015, description: 'Honest, hopeful reflections on moving through heavy days.' },
  ],
  Stressed: [
    { externalId: 'ol-stressed-1', title: 'Four Thousand Weeks', author: 'Oliver Burkeman', year: 2021, description: 'A liberating guide to letting go of perfectionism and reclaiming peace.' },
    { externalId: 'ol-stressed-2', title: 'The Things You Can See Only When You Slow Down', author: 'Haemin Sunim', year: 2017, description: 'Short, calming essays on pausing in a busy world.' },
    { externalId: 'ol-stressed-3', title: 'Legends & Lattes', author: 'Travis Baldree', year: 2022, description: 'Low-stakes cozy fantasy about starting fresh and finding peace.' },
  ],
  Anxious: [
    { externalId: 'ol-anxious-1', title: 'Unwinding Anxiety', author: 'Judson Brewer', year: 2021, description: 'Practical science for gently breaking worry loops.' },
    { externalId: 'ol-anxious-2', title: 'A Psalm for the Wild-Built', author: 'Becky Chambers', year: 2021, description: 'A deeply comforting, gentle novella about rest and purpose.' },
    { externalId: 'ol-anxious-3', title: 'Notes on a Nervous Planet', author: 'Matt Haig', year: 2018, description: 'Warm, grounding observations for an overstimulated mind.' },
  ],
  Motivated: [
    { externalId: 'ol-mot-1', title: 'Atomic Habits', author: 'James Clear', year: 2018, description: 'Actionable steps for building momentum through tiny daily habits.' },
    { externalId: 'ol-mot-2', title: 'Grit', author: 'Angela Duckworth', year: 2016, description: 'How passion and perseverance fuel long-term breakthroughs.' },
    { externalId: 'ol-mot-3', title: 'Make Your Bed', author: 'William H. McRaven', year: 2017, description: 'Short, focused lessons on discipline and resilience.' },
  ],
};

/**
 * Fetches mood-tailored or searched books from the free Open Library API.
 */
export async function fetchBooksForMood(mood, intent = 'match', { page = 1, query = '' } = {}) {
  const profile = getMoodProfile(mood, intent);
  const safePage = Math.max(1, Math.min(100, Number(page) || 1));
  const cleanQuery = String(query || '').trim();
  const offset = (safePage - 1) * 9;

  const cacheKey = `rec:books:${profile.mood}:${profile.intent}:p${safePage}:q${cleanQuery}`;
  const cached = await cacheGet(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    if (cleanQuery) {
      const searchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(cleanQuery)}&limit=9&page=${safePage}`;
      const res = await fetch(searchUrl, { signal: AbortSignal.timeout(7000) });
      if (res.ok) {
        const payload = await res.json();
        const docs = Array.isArray(payload?.docs) ? payload.docs : [];
        const items = docs.slice(0, 9).map((doc) => ({
          itemType: 'book',
          externalId: String(doc.key || doc.title),
          title: doc.title,
          subtitle: Array.isArray(doc.author_name) ? doc.author_name.slice(0, 2).join(', ') : 'Open Library Author',
          year: doc.first_publish_year || '',
          genre: `Search: ${cleanQuery}`,
          imageUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : '',
          description: `Matched "${cleanQuery}" in Open Library's global book catalog.`,
          externalUrl: doc.key ? `https://openlibrary.org${doc.key}` : 'https://openlibrary.org',
          source: 'Open Library API',
        }));

        const data = {
          listTitle: `Open Library Book Search: "${cleanQuery}"`,
          reason: `Showing books matching "${cleanQuery}" (Page ${safePage}).`,
          provider: 'Open Library API (Free)',
          items,
        };
        await cacheSet(cacheKey, data, CACHE_TTL_SECONDS);
        return data;
      }
    }

    const url = `https://openlibrary.org/subjects/${encodeURIComponent(profile.bookSubject)}.json?limit=9&offset=${offset}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error(`Open Library status ${response.status}`);

    const payload = await response.json();
    const works = Array.isArray(payload?.works) ? payload.works : [];

    const items = works.slice(0, 9).map((work) => {
      const authors = Array.isArray(work.authors)
        ? work.authors.map((a) => a.name).filter(Boolean).join(', ')
        : 'Open Library Author';
      const coverUrl = work.cover_id
        ? `https://covers.openlibrary.org/b/id/${work.cover_id}-M.jpg`
        : '';
      const subjectPreview = Array.isArray(work.subject)
        ? work.subject.slice(0, 3).join(' · ')
        : profile.bookSubject;

      return {
        itemType: 'book',
        externalId: String(work.key || work.title),
        title: work.title,
        subtitle: authors || 'Unknown Author',
        year: work.first_publish_year || '',
        genre: subjectPreview,
        imageUrl: coverUrl,
        description: `Curated from Open Library for your ${profile.mood.toLowerCase()} state (${profile.intent === 'lift' ? 'mood lift' : 'mood match'}).`,
        externalUrl: work.key ? `https://openlibrary.org${work.key}` : 'https://openlibrary.org',
        source: 'Open Library API',
      };
    });

    if (items.length > 0) {
      const data = {
        listTitle: profile.bookListTitle,
        reason: profile.reason,
        provider: 'Open Library API (Free)',
        items,
      };
      await cacheSet(cacheKey, data, CACHE_TTL_SECONDS);
      return data;
    }
  } catch (err) {
    console.warn('Open Library fallback triggered:', err.message);
  }

  const fallbackList = (FALLBACK_BOOKS[profile.mood] || FALLBACK_BOOKS.Calm).map((book) => ({
    itemType: 'book',
    externalId: book.externalId,
    title: book.title,
    subtitle: book.author,
    year: book.year,
    genre: profile.bookSubject,
    imageUrl: '',
    description: book.description,
    externalUrl: `https://openlibrary.org/search?q=${encodeURIComponent(book.title)}`,
    source: 'Curated Fallback',
  }));

  return {
    listTitle: profile.bookListTitle,
    reason: profile.reason,
    provider: 'Curated Book Library',
    items: fallbackList,
  };
}
