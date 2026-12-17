import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';

function getInitialAuthParams() {
  const params = new URLSearchParams(window.location.search);
  const resetEmailParam = params.get('resetEmail');
  const codeParam = params.get('code') || '';

  if (resetEmailParam) {
    return { view: 'reset', email: resetEmailParam, code: codeParam };
  }
  return { view: 'login', email: '', code: '' };
}

export function AuthGate() {
  const { login, register } = useAuth();
  const initial = getInitialAuthParams();

  const [mode, setMode] = useState(initial.view);
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initial.email);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState(initial.code);
  const [newPassword, setNewPassword] = useState('');
  const [info, setInfo] = useState('');
  const [devHint, setDevHint] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setInfo('');
    setDevHint('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
      } else if (mode === 'register') {
        await register(name, email, password);
      } else if (mode === 'forgot') {
        const res = await api.forgotPassword(email);
        setInfo(res.message);
        setDevHint(res.devCode ? `Dev mode reset code: ${res.devCode}` : '');
        setCode('');
        setMode('reset');
      } else if (mode === 'reset') {
        const res = await api.resetPassword({
          email,
          code: code.trim(),
          newPassword,
        });
        setInfo(res.message);
        setDevHint('');
        setPassword('');
        setNewPassword('');
        setCode('');
        setMode('login');
      }
    } catch (err) {
      setError(err.message || 'Request failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const headings = {
    login: 'Sign in to continue',
    register: 'Create your EMOTIQ account',
    forgot: 'Reset your password',
    reset: 'Enter reset code & new password',
  };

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
          <h2>{headings[mode]}</h2>
          <p>
            Secured with httpOnly refresh cookies, strong password rules, and on-device facial
            recognition.
          </p>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => switchMode('login')}
            >
              Login
            </button>
            <button
              type="button"
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => switchMode('register')}
            >
              Create Account
            </button>
          </div>
        )}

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

          {(mode === 'login' || mode === 'register') && (
            <label className="auth-field">
              <div className="field-label-row">
                <span>PASSWORD</span>
                {mode === 'login' && (
                  <button
                    type="button"
                    className="text-link-btn inline-forgot-btn"
                    onClick={() => switchMode('forgot')}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'register'
                    ? '8+ chars with a letter & number'
                    : 'Enter your password'
                }
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>
          )}

          {mode === 'reset' && (
            <>
              <label className="auth-field">
                <span>6-DIGIT RESET CODE</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                />
              </label>

              <label className="auth-field">
                <span>NEW PASSWORD</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="8+ chars with a letter & number"
                  autoComplete="new-password"
                />
              </label>
            </>
          )}

          {info && <div className="auth-info-box">{info}</div>}
          {devHint && <div className="auth-dev-hint">{devHint}</div>}
          {error && (
            <div className="auth-error">
              <div>{error}</div>
              {mode === 'login' && (
                <button
                  type="button"
                  className="error-recovery-btn"
                  onClick={() => switchMode('forgot')}
                >
                  Forgot your password? Reset it here →
                </button>
              )}
            </div>
          )}

          <button className="primary-button auth-submit" type="submit" disabled={submitting}>
            {submitting
              ? 'Processing...'
              : mode === 'login'
                ? 'Log In & Open Camera Scanner →'
                : mode === 'register'
                  ? 'Create Account & Start →'
                  : mode === 'forgot'
                    ? 'Send 6-Digit Reset Code →'
                    : 'Update Password →'}
          </button>
        </form>

        <div className="auth-links-row">
          {mode === 'login' && (
            <button type="button" className="text-link-btn" onClick={() => switchMode('forgot')}>
              Forgot password?
            </button>
          )}
          {(mode === 'forgot' || mode === 'reset') && (
            <button type="button" className="text-link-btn" onClick={() => switchMode('login')}>
              ← Back to login
            </button>
          )}
        </div>

        <div className="auth-flow-note">
          <strong>Getting Started:</strong>
          <span>1. Sign Up / Log In → 2. Face Scan → 3. Movies, Books &amp; AI</span>
        </div>
      </div>
    </div>
  );
}
