import nodemailer from 'nodemailer';

function createTransport() {
  const host = (process.env.SMTP_HOST || '').trim();
  if (!host) return null;

  const port = Number(process.env.SMTP_PORT || 587);
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user ? { user, pass } : undefined,
  });
}

async function deliverEmail({ to, subject, text, html }) {
  const transporter = createTransport();
  const from = (process.env.SMTP_FROM || 'EMOTIQ <no-reply@emotiq.local>').trim();

  if (!transporter) {
    console.log(`\n[DEV MAILER] To: ${to} | Subject: ${subject}\n${text}\n`);
    return { delivered: false, mode: 'dev-console' };
  }

  await transporter.sendMail({ from, to, subject, text, html });
  return { delivered: true, mode: 'smtp' };
}

export async function sendVerificationEmail({ to, name, code, verifyUrl }) {
  const subject = 'Verify your EMOTIQ account';
  const text = `Hi ${name},\n\nYour EMOTIQ verification code is: ${code}\nOr open: ${verifyUrl}\n\nThis code expires in 24 hours.`;
  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="color:#102a46;margin-top:0;">Verify your EMOTIQ email</h2>
      <p>Hi ${name},</p>
      <p>Enter this 6-digit verification code in EMOTIQ:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:6px;background:#f1f5f9;padding:12px 16px;border-radius:8px;text-align:center;color:#1e40af;">
        ${code}
      </div>
      <p style="margin-top:16px;">Or click the button below:</p>
      <a href="${verifyUrl}" style="display:inline-block;background:#327bc2;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">
        Verify Email
      </a>
      <p style="font-size:12px;color:#64748b;margin-top:20px;">Expires in 24 hours.</p>
    </div>
  `;
  return deliverEmail({ to, subject, text, html });
}

export async function sendPasswordResetEmail({ to, name, code, resetUrl }) {
  const subject = 'Reset your EMOTIQ password';
  const text = `Hi ${name},\n\nYour EMOTIQ password reset code is: ${code}\nOr open: ${resetUrl}\n\nThis code expires in 15 minutes. If you didn't request this, ignore this email.`;
  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="color:#102a46;margin-top:0;">Password Reset Request</h2>
      <p>Hi ${name},</p>
      <p>Use this reset code (valid for 15 minutes):</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:6px;background:#fef2f2;padding:12px 16px;border-radius:8px;text-align:center;color:#b91c1c;">
        ${code}
      </div>
      <p style="margin-top:16px;">Or click below:</p>
      <a href="${resetUrl}" style="display:inline-block;background:#327bc2;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">
        Reset Password
      </a>
      <p style="font-size:12px;color:#64748b;margin-top:20px;">If you did not request a password reset, you can safely ignore this message.</p>
    </div>
  `;
  return deliverEmail({ to, subject, text, html });
}
