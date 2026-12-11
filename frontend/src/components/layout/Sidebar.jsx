import { NavIcon, LogOutIcon } from '../common/Icons';

export function Sidebar({ navItems, active, onSelect, user, savedCount, onLogout }) {
  const initial = (user?.name || user?.email || 'U').charAt(0).toUpperCase();

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">✦</div>
        <div>
          <h2>EMOTIQ</h2>
          <span>INTELLIGENT WELLNESS</span>
        </div>
      </div>

      <div className="menu-label">WORKSPACE</div>
      <nav>
        {navItems.map(([name]) => (
          <button
            key={name}
            type="button"
            className={`nav-item ${active === name ? 'active' : ''}`}
            onClick={() => onSelect(name)}
          >
            <span className="nav-svg">
              <NavIcon name={name} size={18} />
            </span>
            <span className="nav-text">{name}</span>
            {name === 'Saved' && savedCount > 0 && (
              <span className="nav-badge">{savedCount}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="support-card">
          <div className="support-pill">PRIVACY-FIRST AI</div>
          <strong>On-device face scan</strong>
          <p>Camera frames stay in your browser. Only mood results &amp; saves sync to MongoDB.</p>
        </div>

        <div className="profile">
          <div className="avatar">{initial}</div>
          <div className="profile-meta">
            <strong>{user?.name || 'Member'}</strong>
            <small>{user?.email || 'Connected'}</small>
          </div>
          <button type="button" className="logout-btn" onClick={onLogout} title="Log out">
            <LogOutIcon />
          </button>
        </div>
      </div>
    </aside>
  );
}
