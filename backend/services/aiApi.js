import { getMoodProfile } from './moodMap.js';

function buildSystemPrompt({ mood, confidence, intent, movies, books }) {
  const movieTitles = movies.slice(0, 4).map((m) => m.title).join(', ');
  const bookTitles = books.slice(0, 4).map((b) => `${b.title} by ${b.subtitle}`).join(', ');

  return `You are EMOTIQ AI — a warm, insightful, practical Life & Wellbeing Companion and Media Curator (not a licensed therapist or doctor).

Context about the user right now:
- Detected/selected emotional state: "${mood}" (${Math.round(confidence * 100)}% confidence)
- Mood goal: "${intent === 'lift' ? 'Lift / shift mood gently' : 'Match and honor current mood'}"
- Available movie picks for this mood: ${movieTitles || 'curated films'}
- Available book picks for this mood: ${bookTitles || 'curated books'}

Guidelines:
1. Answer ANY question about life thoughtfully and practically — including career, relationships, habits, procrastination, overthinking, purpose, confidence, studying, daily routines, emotional clarity, philosophy, or entertainment.
2. Be clear, grounded, empathetic, and structured (use short paragraphs or bullet points when helpful, never robotic fluff).
3. Include 2–3 tailored "suggestions" (movies, books, or actionable life/wellness steps) when helpful or when asked for recommendations; otherwise keep suggestions concise or empty [].

Respond ONLY with valid JSON matching this schema:
{
  "reply": "Your thoughtful, well-structured answer (supports newlines and bullet points).",
  "suggestions": [
    { "type": "movie" | "book" | "activity", "title": "...", "reason": "1 concise sentence explaining why it fits" }
  ]
}`;
}

function parseAiOutput(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed.reply === 'string' && parsed.reply.trim()) {
      return {
        reply: parsed.reply.trim(),
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 4) : [],
      };
    }
  } catch {
    // Try extracting embedded JSON block if wrapped in prose
    const match = cleaned.match(/\{[\s\S]*"reply"\s*:[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (parsed?.reply) {
          return {
            reply: String(parsed.reply).trim(),
            suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 4) : [],
          };
        }
      } catch {
        // Fall through to raw text
      }
    }
  }

  return {
    reply: trimmed,
    suggestions: [],
  };
}

function buildConversationMessages(systemPrompt, history, userMessage) {
  const recent = (Array.isArray(history) ? history : [])
    .slice(-8)
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 800),
    }));

  const currentPrompt = userMessage
    ? userMessage
    : 'Check in with me based on my current mood and suggest a helpful perspective, movie, book, and small action.';

  return [
    { role: 'system', content: systemPrompt },
    ...recent,
    { role: 'user', content: currentPrompt },
  ];
}

function buildLocalLifeFallback({ mood, intent, userMessage, profile, movies, books }) {
  const q = (userMessage || '').toLowerCase();
  const topMovie = movies[0];
  const topBook = books[0];

  let reply;
  if (/procrastinat|focus|lazy|productiv|study|work/.test(q)) {
    reply =
      'Procrastination is rarely laziness — it is usually emotional friction around starting something that feels too big or uncertain.\n\n• Shrink the task to a 5-minute "ugly first draft" version.\n• Remove one obvious distraction from reach before setting a 15-minute timer.\n• Reward completion of starting, not perfection.';
  } else if (/overthink|anxious|worry|panic|stress|sleep/.test(q)) {
    reply =
      'When your mind loops on "what ifs", logic alone rarely stops it — giving your nervous system a concrete anchor helps first.\n\n• Write down the top worry and separate what is in your control today vs. what is not.\n• Do 3 slow rounds of 4-7-8 breathing (longer exhales signal safety).\n• Shift to a low-stakes comforting story or warm audio to interrupt the loop.';
  } else if (/career|job|lost|purpose|future|decision|confus/.test(q)) {
    reply =
      'Feeling uncertain about direction usually means you are comparing where you are to a finished chapter in someone else’s life.\n\n• Focus on the next 30 days of curiosity rather than a 10-year master plan.\n• List 2 things that gave you energy recently and 1 thing that drained you.\n• Run a tiny low-risk experiment this week instead of trying to decide everything in your head.';
  } else if (/relationship|friend|love|lonely|breakup|family/.test(q)) {
    reply =
      'Relationships test both our boundaries and our patience. Clarity and kindness can live in the same conversation.\n\n• Speak from your own feelings ("I felt...") rather than guessing intentions.\n• Notice whether you need comfort right now or an honest boundary conversation.\n• Give yourself permission to take a calm pause before replying when emotions run high.';
  } else {
    const moodNotes = {
      Happy: 'You are in a bright, open headspace — a great moment to invest energy in creative work, meaningful conversations, or savoring what is going well.',
      Calm: 'Your steady, grounded mood is ideal for deep thinking, unhurried reading, or making clear decisions without urgency.',
      Sad: 'Heavy moods are signals to slow down and treat yourself with the patience you would offer a close friend. Small comforts matter today.',
      Stressed: 'Carrying too many tabs open mentally wears you down fast. Step back, pick just one priority, and let the rest wait until tomorrow.',
      Anxious: 'Anxious energy pushes you to solve the future all at once. Bring your attention back to the next gentle hour.',
      Motivated: 'Your momentum is strong right now — channel it into one concrete milestone before splitting your focus across too many goals.',
    };
    reply = moodNotes[profile.mood] || moodNotes.Calm;
    if (userMessage) {
      reply += `\n\nFor your question ("${userMessage.slice(0, 90)}"), start with one small, honest step you can finish today — clarity usually follows action rather than preceding it.`;
    }
  }

  const suggestions = [];
  if (topMovie) {
    suggestions.push({
      type: 'movie',
      title: topMovie.title,
      reason: `${profile.reason} (${topMovie.subtitle})`,
    });
  }
  if (topBook) {
    suggestions.push({
      type: 'book',
      title: `${topBook.title} — ${topBook.subtitle}`,
      reason: `Pairs with your ${profile.mood.toLowerCase()} state (${intent === 'lift' ? 'uplifting perspective' : 'comforting resonance'}).`,
    });
  }
  suggestions.push({
    type: 'activity',
    title: '5-Minute Brain Dump + 4-7-8 Reset',
    reason: 'Clear mental clutter onto paper, then take 3 slow breaths.',
  });

  return {
    provider: 'EMOTIQ Life Coach (Offline Fallback)',
    reply,
    suggestions,
  };
}

/**
 * Multi-provider free AI chat & emotion recommendation engine.
 * Priority: Groq (free key) -> Gemini (free key) -> OpenRouter (free key) -> Pollinations AI (free, no key) -> Local fallback.
 */
export async function generateAiSuggestions({
  mood,
  confidence = 0.85,
  intent = 'match',
  userMessage = '',
  history = [],
  movies = [],
  books = [],
}) {
  const profile = getMoodProfile(mood, intent);
  const systemPrompt = buildSystemPrompt({
    mood: profile.mood,
    confidence,
    intent: profile.intent,
    movies,
    books,
  });
  const messages = buildConversationMessages(systemPrompt, history, userMessage);

  // 1. Groq Free Tier (Llama 3.3 70B)
  const rawOpenRouter = (process.env.OPENROUTER_API_KEY || '').trim();
  const groqKey =
    (process.env.GROQ_API_KEY || '').trim() ||
    (rawOpenRouter.startsWith('gsk_') ? rawOpenRouter : '');
  if (groqKey) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages,
          temperature: 0.7,
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = parseAiOutput(data?.choices?.[0]?.message?.content);
        if (parsed) return { provider: 'Groq Llama 3.3 70B (Free)', ...parsed };
      }
    } catch (err) {
      console.warn('Groq provider failed:', err.message);
    }
  }

  // 2. Google Gemini Free Tier
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const transcript = messages
        .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
        .join('\n\n');
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: transcript }] }],
          generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = parseAiOutput(data?.candidates?.[0]?.content?.parts?.[0]?.text);
        if (parsed) return { provider: 'Google Gemini 2.0 Flash (Free)', ...parsed };
      }
    } catch (err) {
      console.warn('Gemini provider failed:', err.message);
    }
  }

  // 3. OpenRouter Free Models
  const openRouterKey = rawOpenRouter.startsWith('gsk_') ? '' : rawOpenRouter;
  if (openRouterKey) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openRouterKey}`,
          'HTTP-Referer': process.env.CLIENT_URL || 'https://localhost:5173',
          'X-Title': 'EMOTIQ',
        },
        body: JSON.stringify({
          model: 'meta-llama/llama-3.3-70b-instruct:free',
          messages,
          temperature: 0.7,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = parseAiOutput(data?.choices?.[0]?.message?.content);
        if (parsed) return { provider: 'OpenRouter Llama 3.3 (Free)', ...parsed };
      }
    } catch (err) {
      console.warn('OpenRouter provider failed:', err.message);
    }
  }

  // 4. Pollinations AI (100% Free, Zero API Key Required)
  try {
    const res = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai',
        messages,
        temperature: 0.7,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const data = await res.json();
      const parsed = parseAiOutput(data?.choices?.[0]?.message?.content);
      if (parsed) return { provider: 'Pollinations Live AI (Free)', ...parsed };
    }
  } catch (err) {
    console.warn('Pollinations AI fallback triggered:', err.message);
  }

  return buildLocalLifeFallback({
    mood: profile.mood,
    intent: profile.intent,
    userMessage,
    profile,
    movies,
    books,
  });
}
