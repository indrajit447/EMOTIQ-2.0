import { useState, useMemo } from 'react';
import { MediaCard } from './MediaCard';

function SkeletonGrid() {
  return (
    <div className="movie-grid">
      {[1, 2, 3].map((n) => (
        <div className="movie-card skeleton-card" key={n}>
          <div className="skeleton-art shimmer" />
          <div className="movie-info">
            <div className="skeleton-line short shimmer" />
            <div className="skeleton-line title shimmer" />
            <div className="skeleton-line shimmer" />
            <div className="skeleton-line short shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RecommendationHub({
  mood,
  intent,
  page = 1,
  searchQuery = '',
  onChangeIntent,
  onSearch,
  onPageChange,
  data,
  loading,
  error,
  savedItems,
  onToggleSave,
  onRefresh,
}) {
  const [filter, setFilter] = useState('all');
  const [selectedItem, setSelectedItem] = useState(null);
  const [draftSearch, setDraftSearch] = useState(searchQuery);

  const savedLookup = useMemo(() => {
    const map = new Map();
    for (const s of savedItems) {
      map.set(`${s.item_type}:${s.external_id}`, s);
    }
    return map;
  }, [savedItems]);

  function findSavedRecord(item) {
    return savedLookup.get(`${item.itemType}:${item.externalId}`);
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    onSearch?.(draftSearch.trim());
  }

  function handleClearSearch() {
    setDraftSearch('');
    onSearch?.('');
  }

  const movieSection = data?.movies;
  const bookSection = data?.books;
  const selectedSavedRecord = selectedItem ? findSavedRecord(selectedItem) : null;

  return (
    <section className="recommendations">
      <div className="panel discovery-controls">
        <div className="section-heading">
          <div>
            <span className="eyebrow">STEP 3 · LIVE API RECOMMENDATIONS</span>
            <h2>{mood ? `Curated for your ${mood} state` : 'Emotion-Driven Discovery'}</h2>
            <p>Real-time movie lists and Open Library books matched to your emotional intent.</p>
          </div>

          <button type="button" className="secondary-button" onClick={onRefresh} disabled={loading}>
            {loading ? 'Refreshing...' : '↻ Refresh Lists'}
          </button>
        </div>

        <div className="discovery-toolbar">
          <div className="pill-group" role="group" aria-label="Mood intent">
            <button
              type="button"
              className={`pill-btn ${intent === 'match' ? 'active' : ''}`}
              onClick={() => onChangeIntent('match')}
            >
              Match My Vibe
            </button>
            <button
              type="button"
              className={`pill-btn ${intent === 'lift' ? 'active' : ''}`}
              onClick={() => onChangeIntent('lift')}
            >
              ✨ Lift My Mood
            </button>
          </div>

          <div className="pill-group" role="group" aria-label="Media category">
            {[
              ['all', 'All Lists'],
              ['movies', '🎬 Movies'],
              ['books', '📚 Books'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`pill-btn ${filter === key ? 'active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <form className="discovery-search" onSubmit={handleSearchSubmit}>
          <input
            type="search"
            value={draftSearch}
            onChange={(e) => setDraftSearch(e.target.value)}
            placeholder="Search 1M+ TMDB movies or Open Library books (e.g. Interstellar, Atomic Habits)..."
          />
          {searchQuery && (
            <button type="button" className="secondary-button" onClick={handleClearSearch}>
              Reset
            </button>
          )}
          <button type="submit" className="primary-button search-submit-btn" disabled={loading}>
            Search
          </button>
        </form>

        {movieSection?.needsTmdbKey && (
          <div className="tmdb-hint">
            <span>🎬 Currently showing keyless fallback.</span>
            <span>
              Add a free <code>TMDB_API_KEY</code> in <code>backend/.env</code> from{' '}
              <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">
                themoviedb.org/settings/api
              </a>{' '}
              to unlock 1,000,000+ movies &amp; live posters.
            </span>
          </div>
        )}
      </div>

      {error && <div className="scanner-error">{error}</div>}

      {loading && !data ? (
        <div className="media-section">
          <SkeletonGrid />
        </div>
      ) : (
        <>
          {(filter === 'all' || filter === 'movies') && movieSection && (
            <div className="media-section">
              <div className="media-section-header">
                <div>
                  <span className="provider-tag">{movieSection.provider}</span>
                  <h3>{movieSection.listTitle}</h3>
                  <p>{movieSection.reason}</p>
                </div>
                <span className="count-pill">{movieSection.items.length} PICKS</span>
              </div>

              {loading ? (
                <SkeletonGrid />
              ) : (
                <div className="movie-grid">
                  {movieSection.items.map((movie) => (
                    <MediaCard
                      key={`${movie.itemType}-${movie.externalId}`}
                      item={movie}
                      savedRecord={findSavedRecord(movie)}
                      onToggleSave={onToggleSave}
                      onOpenDetail={setSelectedItem}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {(filter === 'all' || filter === 'books') && bookSection && (
            <div className="media-section">
              <div className="media-section-header">
                <div>
                  <span className="provider-tag">{bookSection.provider}</span>
                  <h3>{bookSection.listTitle}</h3>
                  <p>{bookSection.reason}</p>
                </div>
                <span className="count-pill">{bookSection.items.length} PICKS</span>
              </div>

              {loading ? (
                <SkeletonGrid />
              ) : (
                <div className="movie-grid">
                  {bookSection.items.map((book) => (
                    <MediaCard
                      key={`${book.itemType}-${book.externalId}`}
                      item={book}
                      savedRecord={findSavedRecord(book)}
                      onToggleSave={onToggleSave}
                      onOpenDetail={setSelectedItem}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="pagination-bar">
            <button
              type="button"
              className="secondary-button"
              disabled={loading || page <= 1}
              onClick={() => onPageChange?.(page - 1)}
            >
              ← Previous Page
            </button>
            <span className="page-indicator">
              Page {page}
              {movieSection?.totalPages > 1 ? ` of ${movieSection.totalPages}` : ''}
            </span>
            <button
              type="button"
              className="secondary-button"
              disabled={loading || (movieSection?.totalPages > 1 && page >= movieSection.totalPages)}
              onClick={() => onPageChange?.(page + 1)}
            >
              More Picks →
            </button>
          </div>
        </>
      )}

      {selectedItem && (
        <div className="modal-backdrop" onClick={() => setSelectedItem(null)} role="presentation">
          <div
            className="detail-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setSelectedItem(null)}
              aria-label="Close modal"
            >
              ✕
            </button>

            <div className="modal-body">
              <div className="modal-cover">
                {selectedItem.imageUrl ? (
                  <img src={selectedItem.imageUrl} alt={selectedItem.title} />
                ) : (
                  <span className="fallback-art">
                    {selectedItem.itemType === 'book' ? '📚' : '🎬'}
                  </span>
                )}
              </div>

              <div className="modal-info">
                <span className="eyebrow">
                  {selectedItem.itemType === 'book' ? 'BOOK RECOMMENDATION' : 'MOVIE RECOMMENDATION'}
                  {selectedItem.year ? ` · ${selectedItem.year}` : ''}
                </span>
                <h2>{selectedItem.title}</h2>
                <div className="modal-subtitle">{selectedItem.subtitle || selectedItem.genre}</div>
                <p>{selectedItem.description}</p>

                <div className="modal-actions">
                  <button
                    type="button"
                    className={`save-button ${selectedSavedRecord ? 'saved' : ''}`}
                    onClick={() => onToggleSave(selectedItem, selectedSavedRecord)}
                  >
                    {selectedSavedRecord ? '♥ Saved to MongoDB' : '♡ Save to Collection'}
                  </button>

                  {selectedItem.externalUrl && (
                    <a
                      className="primary-button modal-ext-btn"
                      href={selectedItem.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open Source ↗
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
