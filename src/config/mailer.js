// Nodemailer setup.
// If SMTP details are missing, emails are printed to the console (jsonTransport),
// so the app still works on your laptop without a real mail server.
const nodemailer = require('nodemailer');
const { smtp } = require('./env');

const transporter = smtp.host
  ? nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: { user: smtp.user, pass: smtp.pass },
    })
  : nodemailer.createTransport({ jsonTransport: true });

async function sendMail({ to, subject, text, html }) {
  try {
    const info = await transporter.sendMail({ from: smtp.from, to, subject, text, html });
    if (!smtp.host) console.log(`[email preview] to=${to} subject="${subject}"`);
    return info;
  } catch (err) {
    // An email failure should never break the main request (e.g. signup).
    console.error('Email failed:', err.message);
    return null;
  }
}

module.exports = { sendMail };
