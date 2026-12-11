export function AiLogsView({ messages, loading }) {
  return (
    <section className="card">
      <div className="card-header">
        <div>
          <span className="eyebrow">CHATBOT GOVERNANCE</span>
          <h3>AI Life Advisor Logs ({messages.length})</h3>
        </div>
      </div>

      {loading ? (
        <div className="loading-state">Loading AI conversation logs...</div>
      ) : messages.length === 0 ? (
        <p className="muted-note">No AI conversations logged yet.</p>
      ) : (
        <div className="ai-log-feed">
          {messages.map((m) => (
            <div className="ai-log-card" key={m.id}>
              <div className="ai-log-meta">
                <div className="ai-log-badges">
                  <span className={`chip ${m.role === 'user' ? 'chip-cyan' : 'chip-indigo'}`}>
                    {m.role.toUpperCase()}
                  </span>
                  {m.moodContext && <span className="chip chip-slate">{m.moodContext}</span>}
                  <strong>{m.user?.name || 'User'}</strong>
                  <small>{m.user?.email}</small>
                </div>
                <small>{new Date(m.created_at).toLocaleString()}</small>
              </div>
              <p className="ai-log-content">{m.content}</p>
              {Array.isArray(m.suggestions) && m.suggestions.length > 0 && (
                <div className="ai-sugg-chips">
                  {m.suggestions.map((s, idx) => (
                    <span className="chip chip-emerald" key={`${m.id}-${idx}`}>
                      {s.type}: {s.title}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
