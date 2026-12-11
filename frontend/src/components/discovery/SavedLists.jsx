import { useState } from 'react';

export function SavedLists({ savedItems, onRemove }) {
  const [tab, setTab] = useState('all');

  const filtered =
    tab === 'all' ? savedItems : savedItems.filter((item) => item.item_type === tab);

  return (
    <section className="panel">
      <div className="section-heading">
        <div>
          <span className="eyebrow">MONGODB SAVED COLLECTION</span>
          <h2>My Saved Movies &amp; Books</h2>
          <p>Items you bookmarked across mood scans stay synced to your account.</p>
        </div>
        <span className="today-label">{savedItems.length} SAVED</span>
      </div>

      <div className="pill-group saved-tabs">
        {[
          ['all', 'All'],
          ['movie', '🎬 Movies'],
          ['book', '📚 Books'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`pill-btn ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="empty-history">
          No saved items yet. Tap &quot;♡ Save&quot; on any movie or book recommendation!
        </p>
      ) : (
        <div className="movie-grid">
          {filtered.map((item) => (
            <article className="movie-card" key={item.id}>
              <div className="movie-art">
                {item.image_url ? (
                  <>
                    <img
                      className="art-backdrop"
                      src={item.image_url}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      decoding="async"
                    />
                    <img
                      className="art-poster"
                      src={item.image_url}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                    />
                  </>
                ) : (
                  <span className="fallback-art">{item.item_type === 'book' ? '📚' : '🎬'}</span>
                )}
                <span className="movie-label">
                  {item.item_type.toUpperCase()}
                  {item.mood_tag ? ` · ${item.mood_tag}` : ''}
                </span>
              </div>
              <div className="movie-info">
                <div className="movie-genre">{item.subtitle}</div>
                <h3>{item.title}</h3>
                <p>{item.metadata?.description || 'Saved from your EMOTIQ mood discovery.'}</p>
                <div className="card-actions">
                  <button
                    type="button"
                    className="save-button saved"
                    onClick={() => onRemove(item.id)}
                  >
                    ✕ Remove
                  </button>
                  {item.metadata?.externalUrl && (
                    <a
                      className="card-link"
                      href={item.metadata.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open ↗
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
