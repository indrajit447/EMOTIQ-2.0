export function EmotionsView({ logs, loading, filters, onChangeFilters, onDeleteLog }) {
  return (
    <section className="card">
      <div className="card-header">
        <div>
          <span className="eyebrow">BIOMETRIC &amp; CHECK-IN STREAM</span>
          <h3>Emotion Detection Audit ({logs.length})</h3>
        </div>

        <div className="toolbar-row">
          <select
            className="control-select"
            value={filters.mood}
            onChange={(e) => onChangeFilters({ ...filters, mood: e.target.value })}
          >
            <option value="">All Moods</option>
            {['Happy', 'Calm', 'Sad', 'Stressed', 'Anxious', 'Motivated'].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            className="control-select"
            value={filters.source}
            onChange={(e) => onChangeFilters({ ...filters, source: e.target.value })}
          >
            <option value="">All Sources</option>
            <option value="camera">Camera Scan</option>
            <option value="photo">Photo Upload</option>
            <option value="manual">Manual</option>
          </select>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Mood</th>
              <th>Source</th>
              <th>Confidence</th>
              <th>Journal Note</th>
              <th>Timestamp</th>
              <th className="align-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="table-empty">
                  Loading emotion audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={7} className="table-empty">
                  No emotion logs match the current filters.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td>
                    <div className="user-cell">
                      <div>
                        <strong>{log.user?.name || 'Unknown'}</strong>
                        <small>{log.user?.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="chip chip-cyan">{log.mood}</span>
                  </td>
                  <td>
                    <span className="chip chip-slate">{log.source}</span>
                  </td>
                  <td className="num">{Math.round((log.confidence || 0) * 100)}%</td>
                  <td className="note-cell">{log.note || '—'}</td>
                  <td className="muted-cell">{new Date(log.created_at).toLocaleString()}</td>
                  <td className="align-right">
                    <button
                      type="button"
                      className="btn btn-xs btn-danger"
                      onClick={() => onDeleteLog(log.id)}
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
  );
}
