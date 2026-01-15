async function sendResetEmail(to, resetLink) {
  // Try to require nodemailer lazily so tests/dev env without it don't crash
  let nodemailer = null;
  try {
    nodemailer = require('nodemailer');
  } catch (e) {
    nodemailer = null;
  }

  // If SMTP credentials are configured and nodemailer is available, send real email
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    if (!nodemailer) {
      console.warn('SMTP configured but `nodemailer` is not installed. Reset link:', resetLink);
      return;
    }

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: 'Password reset',
      text: `You requested a password reset. Click the link to reset your password: ${resetLink}`,
      html: `<p>You requested a password reset. Click the link to reset your password:</p><p><a href="${resetLink}">${resetLink}</a></p>`
    });
    return;
  }

  // Fallback: log to console so devs can copy the link during development
  console.log(`Password reset link for ${to}: ${resetLink}`);
}

module.exports = { sendResetEmail };