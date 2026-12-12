const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

async function deliverEmail({ to, toName, subject, text, html }) {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const fromEmail = (process.env.MAIL_FROM_EMAIL || 'naskarindrajit447@gmail.com').trim();
  const fromName = (process.env.MAIL_FROM_NAME || 'EMOTIQ').trim();

  if (!apiKey) {
    console.log(`\n[DEV MAILER] To: ${to} | Subject: ${subject}\n${text}\n`);
    return { delivered: false, mode: 'dev-console' };
  }

  const res = await fetch(BREVO_ENDPOINT, {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: fromName, email: fromEmail },
      to: [{ email: to, name: toName || to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Brevo email API failed (${res.status})`);
  }

  return { delivered: true, mode: 'brevo' };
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
  return deliverEmail({ to, toName: name, subject, text, html });
}
