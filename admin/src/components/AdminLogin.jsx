import { useState } from 'react';
import { adminApi } from '../services/adminApi';

export function AdminLogin({ onAuthenticated }) {
  const [email, setEmail] = useState('admin@emotiq.local');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState('credentials');
  const [info, setInfo] = useState('');
  const [devHint, setDevHint] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function goToStep(nextStep) {
    setStep(nextStep);
    setError('');
    setInfo('');
    setDevHint('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (step === 'credentials') {
        const res = await adminApi.login(email, password);
        if (res.requires2fa) {
          setStep('2fa');
          setTotpCode('');
        } else {
          onAuthenticated(res.user);
        }
      } else if (step === '2fa') {
        const res = await adminApi.verify2faLogin(totpCode.trim());
        onAuthenticated(res.user);
      } else if (step === 'forgot') {
        const res = await adminApi.forgotPassword(email);
        setInfo(res.message);
        setDevHint(res.devCode ? `Dev mode reset code: ${res.devCode}` : '');
        setResetCode('');
        setStep('reset');
      } else if (step === 'reset') {
        const res = await adminApi.resetPassword({
          email,
          code: resetCode.trim(),
          newPassword,
        });
        setInfo(res.message);
        setDevHint('');
        setPassword('');
        setNewPassword('');
        setResetCode('');
        setStep('credentials');
      }
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  const badgeText =
    step === '2fa'
      ? '2FA VERIFICATION REQUIRED'
      : step === 'forgot' || step === 'reset'
        ? 'ADMIN PASSWORD RECOVERY'
        : 'SUPER ADMIN CONSOLE';

  return (
    <div className="admin-login-shell">
      <div className="login-glow" />
      <div className="admin-login-card">
        <div className="login-badge">{badgeText}</div>
        <div className="login-brand">
          <div className="brand-mark">✦</div>
          <div>
            <h1>EMOTIQ CONTROL</h1>
            <span>HTTPONLY COOKIE AUTH · 2FA PROTECTED</span>
          </div>
        </div>

        <p className="login-desc">
          {step === '2fa'
            ? `Enter the 6-digit TOTP code from your authenticator app for ${email}.`
            : step === 'forgot'
              ? 'Enter your Super Admin email to receive a 6-digit password reset code.'
              : step === 'reset'
                ? `Enter the 6-digit code sent to ${email} and choose a new password.`
                : 'Sign in with your Super Admin credentials configured in backend/.env.'}
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          {(step === 'credentials' || step === 'forgot' || step === 'reset') && (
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
          )}

          {step === 'credentials' && (
            <label className="field">
              <div className="field-label-row">
                <span>PASSWORD</span>
                <button
                  type="button"
                  className="admin-link-btn"
                  onClick={() => goToStep('forgot')}
                >
                  Forgot password?
                </button>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter super admin password"
                autoComplete="current-password"
              />
            </label>
          )}

          {step === '2fa' && (
            <label className="field">
              <span>6-DIGIT AUTHENTICATOR CODE</span>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                autoFocus
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
              />
            </label>
          )}

          {step === 'reset' && (
            <>
              <label className="field">
                <span>6-DIGIT RESET CODE</span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                />
              </label>

              <label className="field">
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

          {info && <div className="info-box">{info}</div>}
          {devHint && <div className="dev-hint-box">{devHint}</div>}

          {error && (
            <div className="error-box">
              <div>{error}</div>
              {step === 'credentials' && (
                <button
                  type="button"
                  className="error-recovery-link"
                  onClick={() => goToStep('forgot')}
                >
                  Forgot your password? Reset it now →
                </button>
              )}
            </div>
          )}

          <button type="submit" className="btn btn-primary full-btn" disabled={loading}>
            {loading
              ? 'Verifying...'
              : step === '2fa'
                ? 'Verify 2FA & Enter Console →'
                : step === 'forgot'
                  ? 'Send 6-Digit Reset Code →'
                  : step === 'reset'
                    ? 'Update Password →'
                    : 'Access Command Console →'}
          </button>

          {step !== 'credentials' && (
            <button
              type="button"
              className="btn btn-ghost full-btn"
              onClick={() => goToStep('credentials')}
            >
              ← Back to Credentials
            </button>
          )}
        </form>

        <div className="login-hint">
          Default local seed: <code>admin@emotiq.local</code> / <code>Admin@123456</code>
        </div>
      </div>
    </div>
  );
}
