'use strict';
const nodemailer = require('nodemailer');
const Notification = require('../models/Notification');
const User = require('../models/User');
const {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_USER,
  SMTP_PASS,
  EMAIL_FROM,
  CLIENT_URL,
} = require('../config/env');

const PREF_CATEGORIES = [
  { key: 'booking_updates', label: 'Booking requests, approvals & handovers', defaultMode: 'both' },
  { key: 'payments_deposits', label: 'Stripe payments & security deposit settlements', defaultMode: 'both' },
  { key: 'invoices_due', label: 'Monthly recurring invoices (due & overdue)', defaultMode: 'both' },
  { key: 'expiring_stays', label: 'Expiring bookings & calendar reminders', defaultMode: 'both' },
  { key: 'inventory_handover', label: 'Inventory check-in/out & return parcels', defaultMode: 'in_app' },
  { key: 'saved_search_alerts', label: 'Saved-search new listing alerts', defaultMode: 'both' },
  { key: 'disputes_reviews', label: 'Chat messages, disputes & review moderation', defaultMode: 'both' },
];

const TYPE_TO_CATEGORY = {
  booking_requested: 'booking_updates',
  booking_approved: 'booking_updates',
  booking_rejected: 'booking_updates',
  booking_cancelled: 'booking_updates',
  booking_active: 'booking_updates',
  booking_completed: 'booking_updates',
  handover_rescheduled: 'expiring_stays',
  booking_expiring: 'expiring_stays',
  payment_received: 'payments_deposits',
  payment_confirmed: 'payments_deposits',
  deposit_settled: 'payments_deposits',
  payout_requested: 'payments_deposits',
  invoice_due: 'invoices_due',
  invoice_overdue: 'invoices_due',
  invoice_paid: 'invoices_due',
  inventory_checkin: 'inventory_handover',
  inventory_checkout: 'inventory_handover',
  inventory_confirmed: 'inventory_handover',
  return_parcel: 'inventory_handover',
  saved_search_match: 'saved_search_alerts',
  chat_message: 'disputes_reviews',
  dispute_opened: 'disputes_reviews',
  dispute_resolved: 'disputes_reviews',
  review_received: 'disputes_reviews',
  review_flagged: 'disputes_reviews',
  review_approved: 'disputes_reviews',
  review_rejected: 'disputes_reviews',
  agreement_ready: 'booking_updates',
  agreement_signed: 'booking_updates',
  agreement_executed: 'booking_updates',
};

function getPreferenceCategory(type) {
  return TYPE_TO_CATEGORY[type] || 'booking_updates';
}

let cachedTransporter = null;

function isEmailConfigured() {
  return Boolean(SMTP_USER && SMTP_PASS);
}

function getEmailProvider() {
  return isEmailConfigured() ? 'gmail_smtp' : 'none';
}

function getSmtpTransporter() {
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: SMTP_HOST || 'smtp.gmail.com',
      port: SMTP_PORT || 465,
      secure: Number(SMTP_PORT || 465) === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });
  }
  return cachedTransporter;
}

async function sendSmtpEmail({ to, subject, html }) {
  const transporter = getSmtpTransporter();
  const fromAddress = EMAIL_FROM || `ZipCrib <${SMTP_USER}>`;
  await transporter.sendMail({
    from: fromAddress,
    to,
    subject,
    html,
  });
}

async function sendTransactionalEmail({ to, subject, html }) {
  if (!isEmailConfigured()) {
    throw new Error('Gmail SMTP is not configured');
  }
  return sendSmtpEmail({ to, subject, html });
}

/**
 * Shared notification helper matching contract:
 *   notify({ userId, type, title, body, link, sendEmail })
 *
 * Honors User.notificationPrefs per event category ('both' | 'in_app' | 'email' | 'none').
 * When email is enabled and SMTP credentials are configured, attempts delivery via
 * Nodemailer with one retry without failing the primary request if mail delivery fails.
 */
async function notify({ userId, type, title, body, link = '', sendEmail = false }) {
  if (!userId) return null;

  try {
    const user = await User.findById(userId).select('email name notificationPrefs').lean();
    if (!user) return null;

    const category = getPreferenceCategory(type);
    const prefs = user.notificationPrefs || {};
    const catDefault = PREF_CATEGORIES.find((c) => c.key === category)?.defaultMode || 'both';
    const rawPref = prefs[type] || prefs[category] || catDefault;

    if (rawPref === 'none') {
      return null;
    }

    const wantsInApp = rawPref === 'in_app' || rawPref === 'both';
    const wantsEmail = sendEmail && (rawPref === 'email' || rawPref === 'both');

    let doc = null;
    if (wantsInApp) {
      doc = await Notification.create({
        user: userId,
        type,
        title,
        body,
        link,
        read: false,
      });
    }

    if (wantsEmail && isEmailConfigured() && user.email) {
      const fullLink = link ? `${CLIENT_URL.replace(/\/$/, '')}${link}` : CLIENT_URL;
      const html = `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#073642;background:#FDF6E3;padding:20px;border-radius:10px;border:1px solid #EEE8D5;">
          <p style="margin:0 0 8px 0;font-size:13px;color:#586E75;">ZipCrib Notification</p>
          <h2 style="margin:0 0 10px 0;color:#4F6F4B;font-size:18px;">${title}</h2>
          <p style="margin:0 0 16px 0;font-size:14px;line-height:1.5;">Hi ${user.name || 'there'},<br/><br/>${body}</p>
          <a href="${fullLink}" style="display:inline-block;background:#4F6F4B;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-size:13px;font-weight:600;">Open in ZipCrib</a>
        </div>
      `;

      let delivered = false;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          await sendTransactionalEmail({ to: user.email, subject: `[ZipCrib] ${title}`, html });
          delivered = true;
          break;
        } catch (err) {
          if (attempt === 1) {
            console.warn('Email notification failed after retry:', err.message);
          }
        }
      }

      if (delivered && doc) {
        doc.emailSent = true;
        await doc.save();
      }
    }

    return doc;
  } catch (err) {
    console.warn('notify() error:', err.message);
    return null;
  }
}

module.exports = {
  notify,
  PREF_CATEGORIES,
  getPreferenceCategory,
  isEmailConfigured,
  getEmailProvider,
  sendTransactionalEmail,
};
