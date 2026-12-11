import { useState } from 'react';

export function UsersView({
  users,
  loading,
  currentAdminId,
  filters,
  onChangeFilters,
  onUpdateUser,
  onDeleteUser,
}) {
  const [confirmDelete, setConfirmDelete] = useState(null);

  return (
    <div className="view-stack">
      <section className="card">
        <div className="card-header">
          <div>
            <span className="eyebrow">IDENTITY &amp; ACCESS CONTROL</span>
            <h3>User Accounts ({users.length})</h3>
          </div>

          <div className="toolbar-row">
            <input
              type="search"
              className="control-input"
              value={filters.search}
              onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
              placeholder="Search name or email..."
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
                <th>Scans</th>
                <th>Saved</th>
                <th>AI Chats</th>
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
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`chip ${
                            u.role === 'superadmin' ? 'chip-indigo' : 'chip-slate'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`chip ${
                            u.status === 'suspended' ? 'chip-rose' : 'chip-emerald'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="num">{u.emotionCount}</td>
                      <td className="num">{u.savedCount}</td>
                      <td className="num">{u.aiCount}</td>
                      <td>{u.lastMood || '—'}</td>
                      <td className="muted-cell">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>
                      <td className="align-right">
                        <div className="row-actions">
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
