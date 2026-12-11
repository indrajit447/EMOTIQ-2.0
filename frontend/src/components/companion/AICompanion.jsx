import { useState, useRef, useEffect } from 'react';

const LIFE_PROMPTS = [
  { label: 'Overthinking', text: 'How do I stop overthinking at night and calm my mind?' },
  { label: 'Career & Direction', text: 'I feel a bit stuck in my career and goals. How should I reset my direction?' },
  { label: 'Daily Habits', text: 'Help me build a realistic 20-minute morning routine for focus and energy.' },
  { label: 'Relationships', text: 'How do I communicate boundaries kindly without feeling guilty?' },
  { label: 'Mood Media Picks', text: 'Suggest a great movie and book tailored to how I feel right now.' },
];

export function AICompanion({
  mood,
  intent,
  messages,
  providerLabel,
  loading,
  onAskAi,
  onClearChat,
}) {
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function handleSubmit(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    await onAskAi(text);
  }

  return (
    <section className="panel chat-panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">LIFE COACH &amp; EMOTION AI</span>
          <h2>Ask Anything About Life, Mindset &amp; Media ✧</h2>
          <p>
            Active mood: <strong>{mood || 'Calm'}</strong> (
            {intent === 'lift' ? 'Lift mood' : 'Match mood'})
            {providerLabel && <span className="provider-pill">{providerLabel}</span>}
          </p>
        </div>

        <div className="chat-header-actions">
          {messages.length > 0 && (
            <button
              type="button"
              className="secondary-button"
              onClick={onClearChat}
              disabled={loading}
            >
              Clear Chat
            </button>
          )}
          <button
            type="button"
            className="primary-button scanner-btn"
            onClick={() => onAskAi('')}
            disabled={loading}
          >
            {loading ? 'Thinking...' : '✨ Mood Check-in'}
          </button>
        </div>
      </div>

      <div className="quick-prompts">
        {LIFE_PROMPTS.map((item) => (
          <button
            key={item.label}
            type="button"
            className="prompt-chip"
            onClick={() => onAskAi(item.text)}
            disabled={loading}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="bot-message">
            <strong>Welcome to EMOTIQ AI.</strong>
            <div className="chat-text">
              Ask me any life question — career clarity, stress, overthinking, habits, relationships,
              or let me curate movies and books for your current {mood || 'Calm'} mood.
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={msg.role === 'user' ? 'user-message' : 'bot-message'}
          >
            <div className="chat-text">{msg.content}</div>
            {Array.isArray(msg.suggestions) && msg.suggestions.length > 0 && (
              <div className="ai-suggestion-list">
                {msg.suggestions.map((s, idx) => (
                  <div className="ai-suggestion-card" key={`${msg.id}-${idx}`}>
                    <span className="ai-tag">
                      {s.type === 'movie'
                        ? '🎬 MOVIE'
                        : s.type === 'book'
                          ? '📚 BOOK'
                          : '🧘 ACTION'}
                    </span>
                    <strong>{s.title}</strong>
                    <small>{s.reason}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="bot-message typing-bubble" aria-label="AI is typing">
            <span className="typing-dots">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}

        <div ref={endRef} />
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask any question about life, habits, decisions, or media..."
        />
        <button type="submit" disabled={loading || !input.trim()}>
          {loading ? '...' : 'Send ↑'}
        </button>
      </form>

      <small className="disclaimer">
        Powered by free AI models with multi-turn memory. For reflection and guidance — not medical or emergency care.
      </small>
    </section>
  );
}
