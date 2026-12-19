import { useState } from 'react';
import { adminApi } from '../services/adminApi';

export function UsersView({
  users,
  loading,
  currentAdminId,
  filters,
  onChangeFilters,
  onUpdateUser,
  onDeleteUser,
  onViewUser,
  notify,
  onRefreshUsers,
}) {
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [sessionModal, setSessionModal] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [lookupId, setLookupId] = useState('');

  function handleLookupSubmit(e) {
    e.preventDefault();
    const trimmed = lookupId.trim();
    if (!trimmed) return;
    onViewUser?.(trimmed);
  }

  async function openSessions(user) {
    setSessionLoading(true);
    setSessionModal({ user, sessions: [], tokenPolicy: null });
    try {
      const res = await adminApi.getUserSessions(user.id);
      setSessionModal(res);
    } catch (err) {
      notify?.(err.message || 'Could not load user sessions.', 'error');
      setSessionModal(null);
    } finally {
      setSessionLoading(false);
    }
  }

  async function handleRevokeAll(userId) {
    try {
      const res = await adminApi.revokeUserSessions(userId);
      notify?.(`Revoked ${res.revokedCount} active refresh token(s).`, 'success');
      const updated = await adminApi.getUserSessions(userId);
      setSessionModal(updated);
      onRefreshUsers?.();
    } catch (err) {
      notify?.(err.message || 'Could not revoke sessions.', 'error');
    }
  }

  return (
    <div className="view-stack">
      <section className="card">
        <div className="card-header">
          <div>
            <span className="eyebrow">IDENTITY &amp; ACCESS CONTROL</span>
            <h3>User Accounts ({users.length})</h3>
          </div>

          <div className="toolbar-row">
            <form className="lookup-form" onSubmit={handleLookupSubmit}>
              <input
                type="text"
                className="control-input lookup-input"
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="View by ObjectId (24 hex)..."
              />
              <button type="submit" className="btn btn-xs btn-primary">
                Open ID
              </button>
            </form>
            <input
              type="search"
              className="control-input"
              value={filters.search}
              onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
              placeholder="Search name, email, or ObjectId..."
            />
            <select
              className="control-select"
              value={filters.role}
              onChange={(e) => onChangeFilters({ ...filters, role: e.target.value })}
            >
              <option value="">All Roles</option>
              <option value="user">User</option>
              <option value="superadmin">Super Admin</option>
            </select>
            <select
              className="control-select"
              value={filters.status}
              onChange={(e) => onChangeFilters({ ...filters, status: e.target.value })}
            >
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>Tokens</th>
                <th>Scans</th>
                <th>Saved</th>
                <th>Last Mood</th>
                <th>Joined</th>
                <th className="align-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="table-empty">
                    Loading user directory...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={9} className="table-empty">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentAdminId;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="user-cell">
                          <div className="mini-avatar">
                            {(u.name || u.email || 'U').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <strong>
                              {u.name} {isSelf && <span className="you-tag">(You)</span>}
                            </strong>
                            <small>{u.email}</small>
                            <button
                              type="button"
                              className="id-pill-btn"
                              title="Open user details"
                              onClick={() => onViewUser?.(u.id)}
                            >
                              {u.id}
                            </button>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`chip ${u.role === 'superadmin' ? 'chip-indigo' : 'chip-slate'
                            }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`chip ${u.status === 'suspended' ? 'chip-rose' : 'chip-emerald'
                            }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td>
                        <span className="chip chip-cyan">{u.activeSessions ?? 0} active</span>
                      </td>
                      <td className="num">{u.emotionCount}</td>
                      <td className="num">{u.savedCount}</td>
                      <td>{u.lastMood || '—'}</td>
                      <td className="muted-cell">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>
                      <td className="align-right">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-xs btn-primary"
                            onClick={() => onViewUser?.(u.id)}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs btn-ghost"
                            onClick={() => openSessions(u)}
                          >
                            Tokens
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs btn-ghost"
                            disabled={isSelf}
                            onClick={() =>
                              onUpdateUser(u.id, {
                                role: u.role === 'superadmin' ? 'user' : 'superadmin',
                              })
                            }
                          >
                            {u.role === 'superadmin' ? 'Demote' : 'Make Admin'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs btn-ghost"
                            disabled={isSelf}
                            onClick={() =>
                              onUpdateUser(u.id, {
                                status: u.status === 'suspended' ? 'active' : 'suspended',
                              })
                            }
                          >
                            {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs btn-danger"
                            disabled={isSelf}
                            onClick={() => setConfirmDelete(u)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {sessionModal && (
        <div className="modal-backdrop" onClick={() => setSessionModal(null)} role="presentation">
          <div className="confirm-modal sessions-modal" onClick={(e) => e.stopPropagation()} role="dialog">
            <div className="card-header">
              <div>
                <span className="eyebrow">USER ACCESS &amp; REFRESH TOKENS</span>
                <h3>{sessionModal.user.name}</h3>
                <small className="muted-cell">{sessionModal.user.email}</small>
              </div>
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => setSessionModal(null)}
              >
                ✕
              </button>
            </div>

            {sessionModal.tokenPolicy && (
              <div className="token-policy-box">
                <div>
                  <strong>Access Token:</strong> {sessionModal.tokenPolicy.accessTtl}
                </div>
                <div>
                  <strong>Refresh Token:</strong> {sessionModal.tokenPolicy.refreshTtl}
                </div>
              </div>
            )}

            {sessionLoading ? (
              <p className="muted-note">Loading sessions...</p>
            ) : sessionModal.sessions.length === 0 ? (
              <p className="muted-note">No refresh token sessions recorded for this user yet.</p>
            ) : (
              <div className="sessions-list">
                {sessionModal.sessions.map((s) => (
                  <div className="session-row" key={s.id}>
                    <div>
                      <div className="session-top">
                        <span className={`chip ${s.active ? 'chip-emerald' : 'chip-slate'}`}>
                          {s.active ? 'ACTIVE' : 'REVOKED/EXPIRED'}
                        </span>
                        <span className="chip chip-indigo">{s.scope}</span>
                        <code>{s.tokenHashPreview}</code>
                      </div>
                      <small className="muted-cell">
                        {s.userAgent.slice(0, 64)} · Expires{' '}
                        {new Date(s.expiresAt).toLocaleString()}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setSessionModal(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn btn-danger-solid"
                onClick={() => handleRevokeAll(sessionModal.user.id)}
              >
                Revoke All Refresh Tokens
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)} role="presentation">
          <div className="confirm-modal" onClick={(e) => e.stopPropagation()} role="dialog">
            <h3>Delete User Account?</h3>
            <p>
              This permanently removes <strong>{confirmDelete.name}</strong> ({confirmDelete.email})
              and cascades all their emotion scans, saved items, and AI chat history.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setConfirmDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-solid"
                onClick={() => {
                  onDeleteUser(confirmDelete.id);
                  setConfirmDelete(null);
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
