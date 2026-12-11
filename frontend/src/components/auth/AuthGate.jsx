import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';

export function AuthGate() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'register') {
        await register(name, email, password);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Check server & MongoDB.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-icon">✦</div>
          <div>
            <h1>EMOTIQ</h1>
            <span>HUMAN INTELLIGENCE · EMOTION DISCOVERY</span>
          </div>
        </div>

        <div className="auth-intro">
          <h2>{mode === 'login' ? 'Sign in to continue' : 'Create your EMOTIQ account'}</h2>
          <p>
            Log in first to scan your facial expression, unlock AI mood insights, and save
            personalized movies &amp; books to your MongoDB profile.
          </p>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Login
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Create Account
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label className="auth-field">
              <span>FULL NAME</span>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                autoComplete="name"
              />
            </label>
          )}

          <label className="auth-field">
            <span>EMAIL ADDRESS</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          <label className="auth-field">
            <span>PASSWORD</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>

          {error && <div className="auth-error">{error}</div>}

          <button className="primary-button auth-submit" type="submit" disabled={submitting}>
            {submitting
              ? 'Connecting...'
              : mode === 'login'
                ? 'Log In & Open Camera Scanner →'
                : 'Sign Up & Start →'}
          </button>
        </form>

        <div className="auth-flow-note">
          <strong>3-Step Experience:</strong>
          <span>1. Login → 2. Camera Emotion Scan → 3. AI, Movies &amp; Book Lists</span>
        </div>
      </div>
    </div>
  );
}
