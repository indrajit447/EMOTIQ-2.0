import { NavIcon } from '../common/Icons';

export function MobileNav({ navItems, active, onSelect, savedCount }) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      {navItems.map(([name, shortLabel]) => (
        <button
          key={name}
          type="button"
          className={`mobile-nav-btn ${active === name ? 'active' : ''}`}
          onClick={() => onSelect(name)}
        >
          <span className="mobile-nav-icon">
            <NavIcon name={name} size={19} />
            {name === 'Saved' && savedCount > 0 && (
              <span className="mobile-badge">{savedCount}</span>
            )}
          </span>
          <span className="mobile-nav-label">{shortLabel}</span>
        </button>
      ))}
    </nav>
  );
}
