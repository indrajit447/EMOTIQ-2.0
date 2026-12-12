import { useState } from 'react';
import { adminApi } from '../services/adminApi';

export function Security2FAModal({ adminUser, onUpdated, onClose, notify }) {
  const [setupData, setSetupData] = useState(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleStartSetup() {
    setError('');
    setBusy(true);
    try {
      const res = await adminApi.setup2fa();
      setSetupData(res);
    } catch (err) {
      setError(err.message || 'Could not initialize 2FA setup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleEnable(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await adminApi.enable2fa(code.trim());
      onUpdated(res.user);
      notify('Two-Factor Authentication enabled!', 'success');
      onClose();
    } catch (err) {
      setError(err.message || 'Invalid 6-digit code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await adminApi.disable2fa(password, code.trim());
      onUpdated(res.user);
      notify('Two-Factor Authentication disabled.', 'info');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not disable 2FA.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="confirm-modal twofa-modal" onClick={(e) => e.stopPropagation()} role="dialog">
        <div className="card-header">
          <div>
            <span className="eyebrow">SUPER ADMIN SECURITY</span>
            <h3>Two-Factor Authentication (TOTP)</h3>
          </div>
          <button type="button" className="btn btn-xs btn-ghost" onClick={onClose}>
            ✕
          </button>
        </div>

        {adminUser.twoFactorEnabled ? (
          <form className="login-form" onSubmit={handleDisable}>
            <div className="chip chip-emerald">✓ 2FA is active on your account</div>
            <p className="muted-note">
              To disable 2FA, confirm your password and current 6-digit authenticator code.
            </p>
            <label className="field">
              <span>CURRENT PASSWORD</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Admin password"
              />
            </label>
            <label className="field">
              <span>6-DIGIT AUTHENTICATOR CODE</span>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
              />
            </label>
            {error && <div className="error-box">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Keep Enabled
              </button>
              <button type="submit" className="btn btn-danger-solid" disabled={busy}>
                {busy ? 'Disabling...' : 'Disable 2FA'}
              </button>
            </div>
          </form>
        ) : !setupData ? (
          <div>
            <p className="muted-note">
              Protect your Super Admin console with Google Authenticator, Authy, 1Password, or Apple
              Passwords.
            </p>
            {error && <div className="error-box">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Later
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleStartSetup}
                disabled={busy}
              >
                {busy ? 'Generating Secret...' : 'Generate QR Code →'}
              </button>
            </div>
          </div>
        ) : (
          <form className="login-form" onSubmit={handleEnable}>
            <div className="qr-box">
              <img src={setupData.qrDataUrl} alt="2FA QR Code" />
            </div>
            <div className="secret-box">
              <span>Manual Key:</span>
              <code>{setupData.manualSecret}</code>
            </div>
            <label className="field">
              <span>ENTER 6-DIGIT CODE TO VERIFY</span>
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
            {error && <div className="error-box">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Verifying...' : 'Enable 2FA →'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
