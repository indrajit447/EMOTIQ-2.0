import { useState } from 'react';
import { adminApi, setAdminToken } from '../services/adminApi';

export function AdminLogin({ onAuthenticated }) {
  const [email, setEmail] = useState('admin@emotiq.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await adminApi.login(email, password);
      setAdminToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-login-shell">
      <div className="login-glow" />
      <div className="admin-login-card">
        <div className="login-badge">SUPER ADMIN CONSOLE</div>
        <div className="login-brand">
          <div className="brand-mark">✦</div>
          <div>
            <h1>EMOTIQ CONTROL</h1>
            <span>PLATFORM TELEMETRY &amp; GOVERNANCE</span>
          </div>
        </div>

        <p className="login-desc">
          Sign in with your Super Admin credentials configured in <code>backend/.env</code>.
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          <label className="field">
            <span>ADMIN EMAIL</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@emotiq.local"
              autoComplete="email"
            />
          </label>

          <label className="field">
            <span>PASSWORD</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter super admin password"
              autoComplete="current-password"
            />
          </label>

          {error && <div className="error-box">{error}</div>}

          <button type="submit" className="btn btn-primary full-btn" disabled={loading}>
            {loading ? 'Verifying Privileges...' : 'Access Command Console →'}
          </button>
        </form>

        <div className="login-hint">
          Default local seed: <code>admin@emotiq.local</code> / <code>Admin@123456</code>
        </div>
      </div>
    </div>
  );
}
