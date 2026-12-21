'use strict';
const User = require('../models/User');
const {
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_CALENDAR_REDIRECT_URI,
  GOOGLE_REDIRECT_URI,
} = require('../config/env');

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

function isCalendarOAuthConfigured() {
  return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
}

function getCalendarRedirectUri(req) {
  if (GOOGLE_CALENDAR_REDIRECT_URI) return GOOGLE_CALENDAR_REDIRECT_URI;
  if (GOOGLE_REDIRECT_URI) {
    return GOOGLE_REDIRECT_URI.replace('/api/auth/google/callback', '/api/calendar/callback');
  }
  const proto = req?.headers?.['x-forwarded-proto'] || req?.protocol || 'http';
  const host = req?.get?.('host') || 'localhost:5000';
  return `${proto}://${host}/api/calendar/callback`;
}

async function exchangeCalendarCode(code, redirectUri) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: String(code),
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Failed to exchange Google Calendar OAuth code');
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiryDate: Date.now() + Number(data.expires_in || 3600) * 1000,
    scope: data.scope || CALENDAR_SCOPE,
    connectedAt: new Date(),
  };
}

async function getValidAccessToken(userId) {
  const user = await User.findById(userId).select('+googleCalendarTokens name email');
  if (!user || !user.googleCalendarTokens?.accessToken) {
    return null;
  }

  const tokens = user.googleCalendarTokens;
  const needsRefresh =
    !tokens.expiryDate || Date.now() > Number(tokens.expiryDate) - 60 * 1000;

  if (!needsRefresh) {
    return tokens.accessToken;
  }

  if (!tokens.refreshToken || !isCalendarOAuthConfigured()) {
    return tokens.accessToken;
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      refresh_token: tokens.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const refreshed = await res.json();
  if (!res.ok || !refreshed.access_token) {
    return null;
  }

  user.googleCalendarTokens = {
    ...tokens,
    accessToken: refreshed.access_token,
    expiryDate: Date.now() + Number(refreshed.expires_in || 3600) * 1000,
  };
  await user.save();
  return user.googleCalendarTokens.accessToken;
}

function buildIsoRange(dateValue, startTime = '10:00', endTime = '11:00') {
  const datePart = new Date(dateValue).toISOString().slice(0, 10);
  const safeStart = /^\d{2}:\d{2}$/.test(startTime) ? startTime : '10:00';
  const safeEnd = /^\d{2}:\d{2}$/.test(endTime) ? endTime : '11:00';
  // Dhaka standard time is UTC+06:00 (Asia/Dhaka)
  return {
    start: { dateTime: `${datePart}T${safeStart}:00+06:00`, timeZone: 'Asia/Dhaka' },
    end: { dateTime: `${datePart}T${safeEnd}:00+06:00`, timeZone: 'Asia/Dhaka' },
  };
}

async function upsertGoogleEvent({ accessToken, existingEventId, payload }) {
  const hasExisting = Boolean(existingEventId);
  const endpoint = hasExisting
    ? `${CALENDAR_API_BASE}/calendars/primary/events/${encodeURIComponent(existingEventId)}`
    : `${CALENDAR_API_BASE}/calendars/primary/events`;

  const res = await fetch(endpoint, {
    method: hasExisting ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });

  if (hasExisting && (res.status === 404 || res.status === 410)) {
    return upsertGoogleEvent({ accessToken, existingEventId: '', payload });
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Google Calendar HTTP ${res.status}: ${errBody.slice(0, 180)}`);
  }
  const created = await res.json();
  return created.id;
}

/**
 * Creates or updates Drop-off Handover and Final Pickup events with email/popup
 * reminders on both the Owner's and Brand's Google Calendars (when connected).
 * Never throws so booking approval/rescheduling always persists in MongoDB.
 */
async function syncBookingCalendarEvents(booking, listing, parties = {}) {
  const result = {
    ownerSynced: false,
    brandSynced: false,
    ownerError: '',
    brandError: '',
    skippedReason: '',
  };

  if (!isCalendarOAuthConfigured()) {
    result.skippedReason = 'Google OAuth credentials not configured in server/.env';
    return result;
  }

  const handoverDate = booking.handoverSlot?.date || booking.startDate;
  const handoverStart = booking.handoverSlot?.startTime || '10:00';
  const handoverEnd = booking.handoverSlot?.endTime || '11:00';

  const pickupDate = booking.pickupSlot?.date || booking.endDate;
  const pickupStart = booking.pickupSlot?.startTime || '15:00';
  const pickupEnd = booking.pickupSlot?.endTime || '16:00';

  const handoverTime = buildIsoRange(handoverDate, handoverStart, handoverEnd);
  const pickupTime = buildIsoRange(pickupDate, pickupStart, pickupEnd);

  const attendees = [];
  if (parties.owner?.email) attendees.push({ email: parties.owner.email });
  if (parties.brand?.email) attendees.push({ email: parties.brand.email });

  const reminders = {
    useDefault: false,
    overrides: [
      { method: 'email', minutes: 1440 },
      { method: 'popup', minutes: 60 },
    ],
  };

  const handoverPayload = {
    summary: `ZipCrib Inventory Drop-off — ${listing?.title || 'Storage Space'}`,
    location: listing?.address || listing?.area || 'Dhaka',
    description: `ZipCrib Booking #${booking._id} (${booking.areaRequested} sq ft, ${booking.goodsType || 'General goods'}). Complete QR check-in upon arrival.`,
    ...handoverTime,
    attendees,
    reminders,
  };

  const pickupPayload = {
    summary: `ZipCrib Check-out & Final Pickup — ${listing?.title || 'Storage Space'}`,
    location: listing?.address || listing?.area || 'Dhaka',
    description: `ZipCrib Booking #${booking._id} check-out handover & deposit inspection.`,
    ...pickupTime,
    attendees,
    reminders,
  };

  const events = booking.calendarEvents || {};

  // Sync Owner Calendar
  try {
    const ownerToken = await getValidAccessToken(booking.owner);
    if (ownerToken) {
      events.ownerHandoverEventId = await upsertGoogleEvent({
        accessToken: ownerToken,
        existingEventId: events.ownerHandoverEventId,
        payload: handoverPayload,
      });
      events.ownerPickupEventId = await upsertGoogleEvent({
        accessToken: ownerToken,
        existingEventId: events.ownerPickupEventId,
        payload: pickupPayload,
      });
      result.ownerSynced = true;
    }
  } catch (err) {
    result.ownerError = err.message;
    console.warn('Owner Google Calendar sync skipped:', err.message);
  }

  // Sync Brand Calendar
  try {
    const brandToken = await getValidAccessToken(booking.brand);
    if (brandToken) {
      events.brandHandoverEventId = await upsertGoogleEvent({
        accessToken: brandToken,
        existingEventId: events.brandHandoverEventId,
        payload: handoverPayload,
      });
      events.brandPickupEventId = await upsertGoogleEvent({
        accessToken: brandToken,
        existingEventId: events.brandPickupEventId,
        payload: pickupPayload,
      });
      result.brandSynced = true;
    }
  } catch (err) {
    result.brandError = err.message;
    console.warn('Brand Google Calendar sync skipped:', err.message);
  }

  booking.calendarEvents = events;
  booking.markModified('calendarEvents');
  await booking.save();
  return result;
}

module.exports = {
  CALENDAR_SCOPE,
  isCalendarOAuthConfigured,
  getCalendarRedirectUri,
  exchangeCalendarCode,
  getValidAccessToken,
  syncBookingCalendarEvents,
};
