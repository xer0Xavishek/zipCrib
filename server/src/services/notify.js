'use strict';
const Notification = require('../models/Notification');
const User = require('../models/User');
const { RESEND_API_KEY, EMAIL_FROM, CLIENT_URL } = require('../config/env');

async function sendResendEmail({ to, subject, html }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [to],
      subject,
      html,
    }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    throw new Error(`Resend HTTP ${res.status}`);
  }
}

/**
 * Shared notification helper matching contract:
 *   notify({ userId, type, title, body, link, sendEmail })
 *
 * Always writes an in-app Notification record. When sendEmail is true and
 * Resend credentials are configured, attempts delivery with one retry and
 * never throws so email failures never block the primary workflow.
 */
async function notify({ userId, type, title, body, link = '', sendEmail = false }) {
  if (!userId) return null;

  try {
    const doc = await Notification.create({
      user: userId,
      type,
      title,
      body,
      link,
    });

    if (sendEmail && RESEND_API_KEY && RESEND_API_KEY !== 're_' && EMAIL_FROM) {
      const user = await User.findById(userId).select('email name notificationPrefs').lean();
      const pref = user?.notificationPrefs?.[type];
      const wantsEmail = pref ? pref === 'email' || pref === 'both' : true;

      if (user?.email && wantsEmail) {
        const fullLink = link ? `${CLIENT_URL}${link}` : CLIENT_URL;
        const html = `<p>Hi ${user.name || 'there'},</p><p><strong>${title}</strong></p><p>${body}</p><p><a href="${fullLink}">Open ZipCrib</a></p>`;
        try {
          await sendResendEmail({ to: user.email, subject: title, html });
          doc.emailSent = true;
          await doc.save();
        } catch {
          // Retry once, log only on second failure
          try {
            await sendResendEmail({ to: user.email, subject: title, html });
            doc.emailSent = true;
            await doc.save();
          } catch (retryErr) {
            console.warn('Email notification failed after retry:', retryErr.message);
          }
        }
      }
    }

    return doc;
  } catch (err) {
    console.warn('notify() error:', err.message);
    return null;
  }
}

module.exports = { notify };
