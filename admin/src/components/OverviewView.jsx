const MOOD_COLORS = {
  Happy: '#facc15',
  Calm: '#2dd4bf',
  Sad: '#60a5fa',
  Stressed: '#fb923c',
  Anxious: '#a78bfa',
  Motivated: '#f472b6',
};

export function OverviewView({ data, loading, onRefresh, onNavigate }) {
  if (loading && !data) {
    return <div className="card loading-state">Loading live MongoDB telemetry...</div>;
  }

  const kpis = data?.kpis || {};
  const moods = data?.moodBreakdown || [];
  const maxMoodCount = Math.max(1, ...moods.map((m) => m.count));
  const trend = data?.dailyTrend || [];
  const maxTrend = Math.max(1, ...trend.map((t) => t.count));
  const integrations = data?.integrations || {};

  return (
    <div className="view-stack">
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>TOTAL ACCOUNTS</span>
            <span className="chip chip-cyan">+{kpis.newUsers7d || 0} / 7d</span>
          </div>
          <strong>{kpis.totalUsers ?? 0}</strong>
          <small>
            {kpis.activeUsers ?? 0} active · {kpis.suspendedUsers ?? 0} suspended ·{' '}
            {kpis.superAdmins ?? 0} admin
          </small>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>EMOTION SCANS</span>
            <span className="chip chip-emerald">{kpis.cameraRate ?? 0}% Camera</span>
          </div>
          <strong>{kpis.totalEmotions ?? 0}</strong>
          <small>{kpis.cameraEmotions ?? 0} facial detections logged</small>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>SAVED MEDIA</span>
            <span className="chip chip-indigo">Movies &amp; Books</span>
          </div>
          <strong>{kpis.totalSaved ?? 0}</strong>
          <small>Persisted across user collections</small>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>AI CONVERSATIONS</span>
            <span className="chip chip-amber">Live Q&amp;A</span>
          </div>
          <strong>{kpis.totalAiMessages ?? 0}</strong>
          <small>Multi-turn advisor messages</small>
        </div>
      </div>

      <div className="two-col-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <span className="eyebrow">EXPRESSION ANALYTICS</span>
              <h3>Emotion Distribution</h3>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => onNavigate('Emotions')}>
              Audit Logs →
            </button>
          </div>

          {moods.length === 0 ? (
            <p className="muted-note">No emotion scans recorded yet.</p>
          ) : (
            <div className="bar-list">
              {moods.map((m) => (
                <div className="bar-item" key={m.mood}>
                  <div className="bar-label-row">
                    <span>{m.mood}</span>
                    <span>
                      {m.count} scans · {m.avgConfidence}% avg conf
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.round((m.count / maxMoodCount) * 100)}%`,
                        background: MOOD_COLORS[m.mood] || '#38bdf8',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <span className="eyebrow">INFRASTRUCTURE HEALTH</span>
              <h3>Database &amp; External APIs</h3>
            </div>
            <button type="button" className="btn btn-ghost" onClick={onRefresh}>
              ↻ Refresh
            </button>
          </div>

          <div className="status-matrix">
            {[
              ['MongoDB Cluster', integrations.mongodb === 'connected', integrations.mongodb || 'disconnected'],
              [
                'Redis Cache',
                Boolean(integrations.redis?.connected),
                integrations.redis?.connected
                  ? `Connected · ${integrations.redis.hits || 0} hits / ${integrations.redis.keys || 0} keys`
                  : `Memory Fallback · ${integrations.redis?.hits || 0} hits`,
              ],
              ['TMDB (1M+ Movies)', integrations.tmdb, integrations.tmdb ? 'Key Active' : 'Fallback Mode'],
              ['Open Library Books', integrations.openLibrary, 'Free Keyless Active'],
              ['Groq Llama 3.3', integrations.groq, integrations.groq ? 'Key Active' : 'Not Configured'],
              ['Google Gemini', integrations.gemini, integrations.gemini ? 'Key Active' : 'Not Configured'],
              ['Pollinations Live AI', integrations.pollinations, 'Free Keyless Ready'],
            ].map(([label, ok, detail]) => (
              <div className="status-row" key={label}>
                <div className="status-name">
                  <span className={`dot ${ok ? 'dot-ok' : 'dot-warn'}`} />
                  <span>{label}</span>
                </div>
                <span className={`chip ${ok ? 'chip-emerald' : 'chip-slate'}`}>{detail}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="two-col-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <span className="eyebrow">7-DAY PULSE</span>
              <h3>Daily Emotion Check-ins</h3>
            </div>
          </div>

          {trend.length === 0 ? (
            <p className="muted-note">No activity recorded in the last 7 days.</p>
          ) : (
            <div className="spark-chart">
              {trend.map((d) => (
                <div className="spark-col" key={d.date}>
                  <span className="spark-val">{d.count}</span>
                  <div className="spark-track">
                    <div
                      className="spark-bar"
                      style={{ height: `${Math.max(12, Math.round((d.count / maxTrend) * 100))}%` }}
                    />
                  </div>
                  <span className="spark-date">{d.date.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <span className="eyebrow">TOP BOOKMARKS</span>
              <h3>Most Saved Movies &amp; Books</h3>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => onNavigate('Content & API')}>
              Manage →
            </button>
          </div>

          {(data?.topSaved || []).length === 0 ? (
            <p className="muted-note">No items saved by users yet.</p>
          ) : (
            <div className="top-saved-list">
              {data.topSaved.map((item) => (
                <div className="top-saved-row" key={`${item.itemType}-${item.title}`}>
                  <div className="top-saved-meta">
                    <span className="chip chip-indigo">{item.itemType.toUpperCase()}</span>
                    <strong>{item.title}</strong>
                  </div>
                  <span className="saves-pill">{item.saves} saves</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
