export function MediaCard({ item, savedRecord, onToggleSave, onOpenDetail }) {
  const isSaved = Boolean(savedRecord);
  const typeLabel = item.itemType === 'book' ? 'BOOK' : 'MOVIE';

  return (
    <article className="movie-card">
      <div
        className="movie-art clickable-art"
        onClick={() => onOpenDetail?.(item, savedRecord)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenDetail?.(item, savedRecord);
          }
        }}
      >
        {item.imageUrl ? (
          <>
            <img
              className="art-backdrop"
              src={item.imageUrl}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
            />
            <img
              className="art-poster"
              src={item.imageUrl}
              alt={item.title}
              loading="lazy"
              decoding="async"
            />
          </>
        ) : (
          <span className="fallback-art">{item.itemType === 'book' ? '📚' : '🎬'}</span>
        )}

        <span className="movie-label">
          {typeLabel}
          {item.year ? ` · ${item.year}` : ''}
        </span>
      </div>

      <div className="movie-info">
        <div className="movie-genre">{item.subtitle || item.genre}</div>
        <h3 onClick={() => onOpenDetail?.(item, savedRecord)} className="clickable-title">
          {item.title}
        </h3>
        <p>{item.description}</p>

        <div className="card-actions">
          <button
            type="button"
            className={`save-button ${isSaved ? 'saved' : ''}`}
            onClick={() => onToggleSave(item, savedRecord)}
          >
            {isSaved ? '♥ Saved' : '♡ Save'}
          </button>

          <button
            type="button"
            className="card-link-btn"
            onClick={() => onOpenDetail?.(item, savedRecord)}
          >
            Details ↗
          </button>
        </div>
      </div>
    </article>
  );
}
