/**
 * Maps EMOTIQ moods and user intent ('match' vs 'lift') to external API queries:
 * - tmdbGenres: TMDB genre IDs (35 Comedy, 12 Adventure, 18 Drama, 16 Animation, 10751 Family, 99 Documentary, 10402 Music, 14 Fantasy, 10749 Romance)
 * - tmdbWithoutGenres: excludes dark/heavy genres when mood-refreshing
 * - bookSubjects: Open Library subject slugs
 */
export const MOOD_API_PROFILES = {
  Happy: {
    match: {
      listTitle: 'Radiant Adventures & Feel-Good Hits',
      tmdbGenres: '35,12,10751',
      tmdbWithoutGenres: '27,53,80,10752',
      itunesTerm: 'comedy adventure',
      bookSubject: 'humor',
      bookListTitle: 'Joyful Stories & Bright Reads',
      reason: 'Celebrates your upbeat energy with vibrant stories and playful humor.',
    },
    lift: {
      listTitle: 'Inspiring Journeys to Keep Momentum',
      tmdbGenres: '12,14',
      tmdbWithoutGenres: '27,53,10752',
      itunesTerm: 'adventure inspiration',
      bookSubject: 'travel',
      bookListTitle: 'Exploration & Big Ideas',
      reason: 'Channels your positive mood into curiosity and fresh horizons.',
    },
  },
  Calm: {
    match: {
      listTitle: 'Quiet Cinema & Slow-Living Picks',
      tmdbGenres: '18,99',
      tmdbWithoutGenres: '27,53',
      itunesTerm: 'documentary nature',
      bookSubject: 'poetry',
      bookListTitle: 'Reflective Pages & Mindfulness',
      reason: 'Preserves your grounded headspace with gentle pacing and depth.',
    },
    lift: {
      listTitle: 'Warm & Uplifting Discoveries',
      tmdbGenres: '16,10751,12',
      tmdbWithoutGenres: '27,53,80,10752',
      itunesTerm: 'animation family',
      bookSubject: 'philosophy',
      bookListTitle: 'Thought-Provoking Classics',
      reason: 'Gently sparks wonder without disrupting your calm.',
    },
  },
  Sad: {
    match: {
      listTitle: 'Heartfelt Stories That Understand',
      tmdbGenres: '18,10749',
      tmdbWithoutGenres: '27,53,80',
      itunesTerm: 'drama hope',
      bookSubject: 'fiction',
      bookListTitle: 'Comforting & Cathartic Fiction',
      reason: 'Offers warm, validating stories when you want company with your feelings.',
    },
    lift: {
      listTitle: 'Mood-Refreshing Comedies & Warm Escapes',
      tmdbGenres: '35,10751,16',
      tmdbWithoutGenres: '18,27,53,80,9648,10752',
      itunesTerm: 'feel good comedy',
      bookSubject: 'humor',
      bookListTitle: 'Mood-Refreshing & Hopeful Reads',
      reason: 'Picked to refresh a heavy mood with warmth, gentle laughs, and bright storytelling.',
    },
  },
  Stressed: {
    match: {
      listTitle: 'Unwind & Decompress Picks',
      tmdbGenres: '16,10751',
      tmdbWithoutGenres: '27,53,80,10752',
      itunesTerm: 'animation',
      bookSubject: 'mindfulness',
      bookListTitle: 'Stress Relief & Calm Habits',
      reason: 'Low-stakes, soothing stories to help your nervous system exhale.',
    },
    lift: {
      listTitle: 'Mood-Refreshing Laughs & Light Escapes',
      tmdbGenres: '35,10402,10751',
      tmdbWithoutGenres: '18,27,53,80,10752',
      itunesTerm: 'comedy',
      bookSubject: 'short_stories',
      bookListTitle: 'Bite-Sized Escapes & Wit',
      reason: 'Refreshes mental fatigue with bright humor, music, and easygoing pacing.',
    },
  },
  Anxious: {
    match: {
      listTitle: 'Safe, Cozy & Grounding Watches',
      tmdbGenres: '16,10751,99',
      tmdbWithoutGenres: '27,53,80,9648,10752',
      itunesTerm: 'family animation',
      bookSubject: 'meditation',
      bookListTitle: 'Grounding Guides & Calm Minds',
      reason: 'Predictable, reassuring atmospheres that ease mental overload.',
    },
    lift: {
      listTitle: 'Mood-Refreshing & Heartwarming Comedies',
      tmdbGenres: '35,10751,16',
      tmdbWithoutGenres: '18,27,53,80,9648,10752',
      itunesTerm: 'comedy family',
      bookSubject: 'psychology',
      bookListTitle: 'Understanding Emotions & Clarity',
      reason: 'Gently refreshes anxious energy into light smiles and grounded calm.',
    },
  },
  Motivated: {
    match: {
      listTitle: 'Drive, Grit & Breakthrough Films',
      tmdbGenres: '18,36,12',
      tmdbWithoutGenres: '27',
      itunesTerm: 'sports biography',
      bookSubject: 'biography',
      bookListTitle: 'Momentum, Mastery & Biographies',
      reason: 'Fuels your ambition with real-world determination and bold stories.',
    },
    lift: {
      listTitle: 'Creative Breakthroughs & Visionaries',
      tmdbGenres: '99,878,12',
      tmdbWithoutGenres: '27',
      itunesTerm: 'adventure',
      bookSubject: 'entrepreneurship',
      bookListTitle: 'Strategy, Creativity & Growth',
      reason: 'Turns raw motivation into practical creative focus.',
    },
  },
};

export function getMoodProfile(mood, intent = 'match') {
  const normalizedMood = MOOD_API_PROFILES[mood] ? mood : 'Calm';
  const normalizedIntent = intent === 'lift' ? 'lift' : 'match';
  return {
    mood: normalizedMood,
    intent: normalizedIntent,
    ...MOOD_API_PROFILES[normalizedMood][normalizedIntent],
  };
}
