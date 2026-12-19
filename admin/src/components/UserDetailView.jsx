import { useState } from 'react';
import { adminApi } from '../services/adminApi';

export function UserDetailView({
  objectId,
  detail,
  loading,
  error,
  currentAdminId,
  onBack,
  onRefresh,
  onUpdateUser,
  onDeleteUser,
  notify,
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const user = detail?.user;
  const isSelf = user?.id === currentAdminId;

  function handleCopyId() {
    const idToCopy = user?.id || objectId;
    if (!idToCopy) return;
    navigator.clipboard?.writeText(idToCopy);
    notify?.('User ObjectId copied to clipboard.', 'success');
  }

  async function handleRevokeSessions() {
    if (!user?.id) return;
    setRevoking(true);
    try {
      const res = await adminApi.revokeUserSessions(user.id);
      notify?.(`Revoked ${res.revokedCount} active session(s).`, 'success');
      onRefresh?.();
    } catch (err) {
      notify?.(err.message || 'Could not revoke user sessions.', 'error');
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="view-stack">
      <div className="detail-nav-bar">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          ← Back to Users
        </button>
        <div className="detail-route-tag">
          <span className="muted-cell">Route:</span>
          <code>/users/{objectId}</code>
          <button type="button" className="btn btn-xs btn-ghost" onClick={handleCopyId}>
            Copy ID
          </button>
        </div>
      </div>

      {loading ? (
        <section className="card">
          <p className="table-empty">Loading user details for ObjectId {objectId}...</p>
        </section>
      ) : error || !user ? (
        <section className="card">
          <div className="card-header">
            <div>
              <span className="eyebrow">USER LOOKUP FAILED</span>
              <h3>Unable to load user</h3>
              <p className="muted-note">{error || 'No user found for the provided ObjectId.'}</p>
            </div>
            <button type="button" className="btn btn-primary" onClick={onBack}>
              Return to User Directory
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="card">
            <div className="user-detail-header">
              <div className="user-cell">
                <div className="mini-avatar detail-avatar">
                  {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="detail-name-row">
                    <h2>{user.name}</h2>
                    {isSelf && <span className="you-tag">(You)</span>}
                    <span
                      className={`chip ${
                        user.role === 'superadmin' ? 'chip-indigo' : 'chip-slate'
                      }`}
                    >
                      {user.role}
                    </span>
                    <span
                      className={`chip ${
                        user.status === 'suspended' ? 'chip-rose' : 'chip-emerald'
                      }`}
                    >
                      {user.status}
                    </span>
                  </div>
                  <div className="detail-sub">{user.email}</div>
                  <div className="detail-id-line">
                    <span className="muted-cell">ObjectId:</span>
                    <code className="id-pill">{user.id}</code>
                  </div>
                </div>
              </div>

              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  disabled={revoking}
                  onClick={handleRevokeSessions}
                >
                  {revoking ? 'Revoking...' : 'Revoke Tokens'}
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  disabled={isSelf}
                  onClick={() =>
                    onUpdateUser(user.id, {
                      role: user.role === 'superadmin' ? 'user' : 'superadmin',
                    })
                  }
                >
                  {user.role === 'superadmin' ? 'Demote' : 'Make Admin'}
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-ghost"
                  disabled={isSelf}
                  onClick={() =>
                    onUpdateUser(user.id, {
                      status: user.status === 'suspended' ? 'active' : 'suspended',
                    })
                  }
                >
                  {user.status === 'suspended' ? 'Activate' : 'Suspend'}
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-danger"
                  disabled={isSelf}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="detail-meta-grid">
              <div className="detail-meta-item">
                <span>Joined</span>
                <strong>{new Date(user.created_at).toLocaleString()}</strong>
              </div>
              <div className="detail-meta-item">
                <span>Last Active</span>
                <strong>
                  {user.lastActive ? new Date(user.lastActive).toLocaleString() : '—'}
                </strong>
              </div>
              <div className="detail-meta-item">
                <span>Last Detected Mood</span>
                <strong>{user.lastMood || '—'}</strong>
              </div>
              <div className="detail-meta-item">
                <span>2FA Status</span>
                <strong>{user.twoFactorEnabled ? 'Enabled' : 'Disabled'}</strong>
              </div>
            </div>
          </section>

          <div className="detail-kpi-grid">
            <div className="kpi-card">
              <span>EMOTION SCANS</span>
              <strong>{user.emotionCount}</strong>
            </div>
            <div className="kpi-card">
              <span>SAVED ITEMS</span>
              <strong>{user.savedCount}</strong>
            </div>
            <div className="kpi-card">
              <span>AI MESSAGES</span>
              <strong>{user.aiCount}</strong>
            </div>
            <div className="kpi-card">
              <span>ACTIVE TOKENS</span>
              <strong>{user.activeSessions ?? 0}</strong>
            </div>
          </div>

          <div className="detail-panels-grid">
            <section className="card">
              <div className="card-header">
                <div>
                  <span className="eyebrow">ACTIVITY</span>
                  <h3>Recent Emotion Scans ({detail.emotions?.length || 0})</h3>
                </div>
              </div>
              {!detail.emotions?.length ? (
                <p className="muted-note">No emotion scans recorded for this user.</p>
              ) : (
                <div className="detail-list">
                  {detail.emotions.map((item) => (
                    <div className="session-row" key={item.id}>
                      <div className="session-top">
                        <span className="chip chip-indigo">{item.mood}</span>
                        <span className="chip chip-slate">{item.source}</span>
                        <span className="chip chip-cyan">
                          {Math.round((item.confidence || 0) * 100)}%
                        </span>
                      </div>
                      <small className="muted-cell">
                        {item.note ? `${item.note} · ` : ''}
                        {new Date(item.created_at).toLocaleString()}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <div>
                  <span className="eyebrow">BOOKMARKS</span>
                  <h3>Saved Movies &amp; Books ({detail.savedItems?.length || 0})</h3>
                </div>
              </div>
              {!detail.savedItems?.length ? (
                <p className="muted-note">No saved recommendations yet.</p>
              ) : (
                <div className="detail-list">
                  {detail.savedItems.map((item) => (
                    <div className="session-row" key={item.id}>
                      <div className="session-top">
                        <span className="chip chip-cyan">{item.itemType}</span>
                        {item.moodTag && <span className="chip chip-slate">{item.moodTag}</span>}
                        <strong>{item.title}</strong>
                      </div>
                      <small className="muted-cell">
                        {item.subtitle ? `${item.subtitle} · ` : ''}
                        {new Date(item.created_at).toLocaleString()}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <div>
                  <span className="eyebrow">AI ADVISOR</span>
                  <h3>Recent AI Messages ({detail.aiMessages?.length || 0})</h3>
                </div>
              </div>
              {!detail.aiMessages?.length ? (
                <p className="muted-note">No AI advisor messages recorded.</p>
              ) : (
                <div className="detail-list">
                  {detail.aiMessages.map((msg) => (
                    <div className="session-row" key={msg.id}>
                      <div className="session-top">
                        <span
                          className={`chip ${
                            msg.role === 'assistant' ? 'chip-indigo' : 'chip-emerald'
                          }`}
                        >
                          {msg.role}
                        </span>
                        {msg.mood && <span className="chip chip-slate">{msg.mood}</span>}
                      </div>
                      <p className="detail-msg-text">{msg.content}</p>
                      <small className="muted-cell">
                        {new Date(msg.created_at).toLocaleString()}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <div>
                  <span className="eyebrow">SESSIONS</span>
                  <h3>Refresh Tokens ({detail.sessions?.length || 0})</h3>
                </div>
              </div>
              {!detail.sessions?.length ? (
                <p className="muted-note">No refresh sessions found.</p>
              ) : (
                <div className="detail-list">
                  {detail.sessions.map((s) => (
                    <div className="session-row" key={s.id}>
                      <div className="session-top">
                        <span className={`chip ${s.active ? 'chip-emerald' : 'chip-slate'}`}>
                          {s.active ? 'ACTIVE' : 'REVOKED/EXPIRED'}
                        </span>
                        <span className="chip chip-indigo">{s.scope}</span>
                        <code>{s.tokenHashPreview}</code>
                      </div>
                      <small className="muted-cell">
                        {s.userAgent.slice(0, 56)} · Expires{' '}
                        {new Date(s.expiresAt).toLocaleString()}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {confirmDelete && user && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(false)} role="presentation">
          <div className="confirm-modal" onClick={(e) => e.stopPropagation()} role="dialog">
            <h3>Delete User Account?</h3>
            <p>
              This permanently removes <strong>{user.name}</strong> ({user.email}) and cascades all
              their emotion scans, saved items, and AI chat history.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-solid"
                onClick={async () => {
                  await onDeleteUser(user.id);
                  setConfirmDelete(false);
                  onBack();
                }}
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
