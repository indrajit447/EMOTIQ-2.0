export const MOODS = [
  { name: 'Happy', emoji: '😊', color: '#F8C65C', desc: 'Bright, upbeat & open' },
  { name: 'Calm', emoji: '😌', color: '#64C8B4', desc: 'Grounded & steady' },
  { name: 'Sad', emoji: '😔', color: '#829BEA', desc: 'Heavy, reflective or low' },
  { name: 'Stressed', emoji: '😣', color: '#E99A78', desc: 'Overloaded or tense' },
  { name: 'Anxious', emoji: '😟', color: '#B59BE9', desc: 'Restless or worried' },
  { name: 'Motivated', emoji: '🔥', color: '#EF8D9A', desc: 'Focused & energized' },
];

export const REFRESH_DEFAULT_MOODS = new Set(['Sad', 'Stressed', 'Anxious']);

export function getDefaultIntentForMood(mood) {
  return REFRESH_DEFAULT_MOODS.has(mood) ? 'lift' : 'match';
}

/**
 * Calibrated mapping from face-api 7 expressions to EMOTIQ moods.
 * Weights subtle non-neutral expressions (sad, happy, fearful, angry) higher
 * so real human micro-expressions aren't masked by neutral baseline scores.
 */
export function mapExpressionToMood(expressions = {}) {
  const weights = {
    happy: 1.5,
    sad: 2.0,
    fearful: 2.15,
    angry: 1.9,
    disgusted: 1.85,
    surprised: 1.7,
    neutral: 0.72,
  };

  const exprToMood = {
    happy: 'Happy',
    sad: 'Sad',
    angry: 'Stressed',
    disgusted: 'Stressed',
    fearful: 'Anxious',
    surprised: 'Motivated',
    neutral: 'Calm',
  };

  const weighted = Object.entries(expressions)
    .map(([expr, prob]) => ({
      expr,
      prob: Number(prob) || 0,
      score: (Number(prob) || 0) * (weights[expr] || 1),
    }))
    .sort((a, b) => b.score - a.score);

  const top = weighted[0] || { expr: 'neutral', prob: 0.5, score: 0.5 };
  const totalScore = weighted.reduce((acc, item) => acc + item.score, 0) || 1;
  const normalizedConfidence = Math.min(0.99, Math.max(top.prob, top.score / totalScore));
  const mood = exprToMood[top.expr] || 'Calm';

  const topExpressions = Object.entries(expressions)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, value]) => ({ name, value: Number(value) || 0 }));

  return {
    rawExpression: top.expr,
    mood,
    confidence: normalizedConfidence,
    recommendedIntent: getDefaultIntentForMood(mood),
    topExpressions,
  };
}
