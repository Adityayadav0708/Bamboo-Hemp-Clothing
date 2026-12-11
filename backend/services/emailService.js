const nodemailer = require('nodemailer');

function getSmtpConfig() {
  return {
    host: (process.env.SMTP_HOST || '').trim(),
    port: parseInt(process.env.SMTP_PORT || '587', 10) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim(),
    from: (process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@bamboohemp.in').trim()
  };
}

function getResendConfig() {
  return {
    apiKey: (process.env.RESEND_API_KEY || '').trim(),
    from: (process.env.EMAIL_FROM || process.env.SMTP_FROM || 'Bamboo & Hemp <onboarding@resend.dev>').trim()
  };
}

function isEmailConfigured() {
  const resend = getResendConfig();
  if (resend.apiKey) return true;
  const smtp = getSmtpConfig();
  return Boolean(smtp.host && smtp.user && smtp.pass);
}

/**
 * Send a transactional email via Resend HTTP API or SMTP (nodemailer).
 * Never throws when no provider is configured; returns { sent, configured, provider }.
 */
async function sendEmail({ to, subject, html, text }) {
  const resend = getResendConfig();
  if (resend.apiKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resend.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: resend.from,
        to: [to],
        subject,
        html,
        text
      })
    });
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      throw new Error(`Resend API error (${resp.status}): ${errBody}`);
    }
    return { sent: true, configured: true, provider: 'resend' };
  }

  const smtp = getSmtpConfig();
  if (smtp.host && smtp.user && smtp.pass) {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure || smtp.port === 465,
      auth: {
        user: smtp.user,
        pass: smtp.pass
      }
    });

    await transporter.sendMail({
      from: smtp.from,
      to,
      subject,
      text,
      html
    });
    return { sent: true, configured: true, provider: 'smtp' };
  }

  return { sent: false, configured: false, provider: null };
}

/**
 * Send password reset link email to a customer/admin account.
 */
async function sendPasswordResetEmail({ to, fullName = 'Customer', resetUrl, expiresMinutes = 15 }) {
  const safeName = String(fullName || 'Customer').replace(/[<>]/g, '');
  const subject = 'Reset your Bamboo & Hemp password';
  const text = [
    `Hi ${safeName},`,
    '',
    'We received a request to reset the password for your Bamboo & Hemp account.',
    `Open this link within ${expiresMinutes} minutes to set a new password:`,
    resetUrl,
    '',
    'If you did not request this, you can safely ignore this email.'
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #FAF8F3; color: #1B211D; border: 1px solid #E4DFD4; border-radius: 10px;">
      <h2 style="margin: 0 0 12px; color: #234232;">Reset your password</h2>
      <p style="margin: 0 0 14px; line-height: 1.6; color: #3A3F3B;">
        Hi ${safeName}, we received a request to reset the password for your <strong>Bamboo &amp; Hemp</strong> account.
      </p>
      <p style="margin: 0 0 20px; line-height: 1.6; color: #3A3F3B;">
        This link expires in <strong>${expiresMinutes} minutes</strong>:
      </p>
      <p style="margin: 0 0 22px;">
        <a href="${resetUrl}" style="display: inline-block; padding: 12px 22px; background: #234232; color: #FAF8F3; text-decoration: none; border-radius: 6px; font-weight: 600;">
          Set New Password
        </a>
      </p>
      <p style="margin: 0 0 8px; font-size: 12px; color: #6C706A;">
        Or copy and paste this link into your browser:<br />
        <a href="${resetUrl}" style="color: #234232; word-break: break-all;">${resetUrl}</a>
      </p>
      <p style="margin: 16px 0 0; font-size: 12px; color: #6C706A;">
        If you didn&apos;t request a password reset, you can safely ignore this email.
      </p>
    </div>
  `;

  try {
    return await sendEmail({ to, subject, text, html });
  } catch (err) {
    console.warn('[Email] Password reset email failed:', err.message);
    return { sent: false, configured: true, error: err.message };
  }
}

module.exports = {
  isEmailConfigured,
  sendEmail,
  sendPasswordResetEmail
};
