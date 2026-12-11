import { useState } from 'react';
import { adminApi } from '../services/adminApi';

export function ContentView({ savedItems, loadingSaved, typeFilter, onChangeTypeFilter, onDeleteSaved }) {
  const [mood, setMood] = useState('Sad');
  const [intent, setIntent] = useState('lift');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  async function runPreview(e) {
    e.preventDefault();
    setPreviewLoading(true);
    try {
      const res = await adminApi.previewRecommendations({ mood, intent, query, page: 1 });
      setPreview(res);
    } finally {
      setPreviewLoading(false);
    }
  }

  return (
    <div className="view-stack">
      <section className="card">
        <div className="card-header">
          <div>
            <span className="eyebrow">LIVE RECOMMENDATION DIAGNOSTIC</span>
            <h3>Test TMDB (1M+ Movies) &amp; Open Library</h3>
          </div>
        </div>

        <form className="preview-form" onSubmit={runPreview}>
          <select className="control-select" value={mood} onChange={(e) => setMood(e.target.value)}>
            {['Happy', 'Calm', 'Sad', 'Stressed', 'Anxious', 'Motivated'].map((m) => (
              <option key={m} value={m}>
                Mood: {m}
              </option>
            ))}
          </select>

          <select
            className="control-select"
            value={intent}
            onChange={(e) => setIntent(e.target.value)}
          >
            <option value="lift">Intent: Lift / Mood Refreshing</option>
            <option value="match">Intent: Match Current Vibe</option>
          </select>

          <input
            type="search"
            className="control-input flex-1"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Optional search query (e.g. Interstellar)..."
          />

          <button type="submit" className="btn btn-primary" disabled={previewLoading}>
            {previewLoading ? 'Fetching...' : 'Run Live Query →'}
          </button>
        </form>

        {preview && (
          <div className="preview-results">
            <div className="preview-col">
              <div className="preview-col-head">
                <strong>Movies: {preview.movies.listTitle}</strong>
                <span className="chip chip-cyan">{preview.movies.provider}</span>
              </div>
              <div className="preview-items">
                {preview.movies.items.slice(0, 5).map((m) => (
                  <div className="preview-item" key={m.externalId}>
                    {m.imageUrl && <img src={m.imageUrl} alt={m.title} />}
                    <div>
                      <strong>{m.title}</strong>
                      <small>
                        {m.year} · {m.subtitle}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="preview-col">
              <div className="preview-col-head">
                <strong>Books: {preview.books.listTitle}</strong>
                <span className="chip chip-indigo">{preview.books.provider}</span>
              </div>
              <div className="preview-items">
                {preview.books.items.slice(0, 5).map((b) => (
                  <div className="preview-item" key={b.externalId}>
                    {b.imageUrl && <img src={b.imageUrl} alt={b.title} />}
                    <div>
                      <strong>{b.title}</strong>
                      <small>
                        {b.year} · {b.subtitle}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <span className="eyebrow">USER BOOKMARKS</span>
            <h3>Saved Media Moderation ({savedItems.length})</h3>
          </div>

          <select
            className="control-select"
            value={typeFilter}
            onChange={(e) => onChangeTypeFilter(e.target.value)}
          >
            <option value="">All Types</option>
            <option value="movie">Movies Only</option>
            <option value="book">Books Only</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Mood Tag</th>
                <th>Saved By</th>
                <th>Date</th>
                <th className="align-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loadingSaved ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    Loading saved media...
                  </td>
                </tr>
              ) : savedItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    No saved items yet.
                  </td>
                </tr>
              ) : (
                savedItems.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="media-cell">
                        {item.imageUrl && <img src={item.imageUrl} alt={item.title} />}
                        <div>
                          <strong>{item.title}</strong>
                          <small>{item.subtitle}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="chip chip-indigo">{item.itemType}</span>
                    </td>
                    <td>{item.moodTag || '—'}</td>
                    <td>{item.user?.email || item.user?.name}</td>
                    <td className="muted-cell">{new Date(item.created_at).toLocaleDateString()}</td>
                    <td className="align-right">
                      <button
                        type="button"
                        className="btn btn-xs btn-danger"
                        onClick={() => onDeleteSaved(item.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
