import { MOODS } from '../../data/moods';

export function EmotionHistory({
  mood,
  setMood,
  journal,
  setJournal,
  onSaveCheckin,
  savingCheckin,
  history,
}) {
  const totalLogs = history.length;
  const cameraLogs = history.filter((h) => h.source === 'camera' || h.source === 'photo').length;

  const moodCounts = history.reduce((acc, item) => {
    acc[item.mood] = (acc[item.mood] || 0) + 1;
    return acc;
  }, {});
  const topMoodEntry = Object.entries(moodCounts).sort((a, b) => b[1] - a[1])[0];
  const topMoodMeta = MOODS.find((m) => m.name === topMoodEntry?.[0]);

  return (
    <section>
      <div className="stats-grid">
        <div className="stat-card">
          <span className="eyebrow">TOTAL CHECK-INS</span>
          <strong>{totalLogs}</strong>
          <small>Synced to MongoDB</small>
        </div>
        <div className="stat-card">
          <span className="eyebrow">MOST FREQUENT MOOD</span>
          <strong>
            {topMoodEntry ? `${topMoodMeta?.emoji || ''} ${topMoodEntry[0]}` : '—'}
          </strong>
          <small>{topMoodEntry ? `${topMoodEntry[1]} entries` : 'Log a mood to track'}</small>
        </div>
        <div className="stat-card">
          <span className="eyebrow">FACE SCANS</span>
          <strong>{cameraLogs}</strong>
          <small>
            {totalLogs > 0
              ? `${Math.round((cameraLogs / totalLogs) * 100)}% camera/selfie`
              : 'Ready in scanner'}
          </small>
        </div>
      </div>

      <div className="panel">
        <span className="eyebrow">MANUAL ADJUSTMENT &amp; JOURNAL</span>
        <h2>Fine-Tune Your Mood</h2>
        <p>Prefer to pick or adjust your emotion manually? Select one and add a reflection note.</p>

        <div className="mood-grid">
          {MOODS.map((item) => (
            <button
              type="button"
              key={item.name}
              className={`mood-option ${mood === item.name ? 'selected' : ''}`}
              onClick={() => setMood(item.name)}
            >
              <span>{item.emoji}</span>
              {item.name}
            </button>
          ))}
        </div>

        <div className="journal-area">
          <label htmlFor="emotion-note">PERSONAL EMOTION JOURNAL</label>
          <textarea
            id="emotion-note"
            value={journal}
            onChange={(e) => setJournal(e.target.value)}
            placeholder="Write about your day, thoughts or feelings..."
            rows={4}
          />
          <button
            type="button"
            className="primary-button save-checkin"
            onClick={onSaveCheckin}
            disabled={savingCheckin}
          >
            {savingCheckin ? 'Saving to MongoDB...' : 'Save Check-in to History →'}
          </button>
        </div>

        <p className="disclaimer">
          Emotion scans and journal notes are stored in your private account and are not a medical diagnosis.
        </p>
      </div>

      <div className="panel">
        <div className="section-heading">
          <div>
            <span className="eyebrow">MONGODB PERSONAL RECORDS</span>
            <h2>Emotion History</h2>
            <p>Your saved facial scans and manual check-ins.</p>
          </div>
          <span className="today-label">{history.length} RECORDS</span>
        </div>

        {history.length === 0 ? (
          <p className="empty-history">
            No records yet. Scan your face or save your first emotional check-in!
          </p>
        ) : (
          <div className="history-list">
            {history.map((entry) => {
              const selectedMood = MOODS.find((item) => item.name === entry.mood);
              const sourceLabel =
                entry.source === 'camera'
                  ? '📷 Camera Scan'
                  : entry.source === 'photo'
                    ? '🖼️ Selfie Scan'
                    : '✍️ Manual';

              return (
                <div className="history-item" key={entry.id}>
                  <div className="history-emoji">{selectedMood?.emoji || '💙'}</div>
                  <div className="history-details">
                    <div className="history-row">
                      <strong>{entry.mood}</strong>
                      <span className="source-pill">
                        {sourceLabel}
                        {entry.source !== 'manual' && entry.confidence
                          ? ` · ${Math.round(entry.confidence * 100)}%`
                          : ''}
                      </span>
                    </div>
                    <small>{new Date(entry.created_at || entry.createdAt).toLocaleString()}</small>
                    {entry.note && <p>{entry.note}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
