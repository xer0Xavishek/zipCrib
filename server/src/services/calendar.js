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
const PLACEHOLDER_EMAIL_RE = /\.(demo|local|example|test|invalid)$/i;

function isCalendarOAuthConfigured() {
  return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
}

function isRealEmail(email) {
  const val = String(email || '').trim().toLowerCase();
  return val.includes('@') && !PLACEHOLDER_EMAIL_RE.test(val);
}

function decodeJwtEmail(idToken) {
  try {
    const parts = String(idToken || '').split('.');
    if (parts.length < 2) return '';
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return payload?.email ? String(payload.email).toLowerCase().trim() : '';
  } catch {
    return '';
  }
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

  let email = decodeJwtEmail(data.id_token);
  if (!email) {
    try {
      const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${data.access_token}` },
        signal: AbortSignal.timeout(5000),
      });
      if (infoRes.ok) {
        const info = await infoRes.json();
        if (info?.email) email = String(info.email).toLowerCase().trim();
      }
    } catch {
      // Non-fatal; email is only for display and de-duplication.
    }
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiryDate: Date.now() + Number(data.expires_in || 3600) * 1000,
    scope: data.scope || CALENDAR_SCOPE,
    email,
    connectedAt: new Date(),
  };
}

async function getValidAccessTokenDetails(userId) {
  const user = await User.findById(userId).select('+googleCalendarTokens name email');
  if (!user || !user.googleCalendarTokens?.accessToken) {
    return { accessToken: null, email: '', connected: false, needsReconnect: false, error: '' };
  }

  const tokens = user.googleCalendarTokens;
  const email = tokens.email || '';
  const needsRefresh =
    !tokens.expiryDate || Date.now() > Number(tokens.expiryDate) - 60 * 1000;

  if (!needsRefresh) {
    return { accessToken: tokens.accessToken, email, connected: true, needsReconnect: false, error: '' };
  }

  if (!tokens.refreshToken || !isCalendarOAuthConfigured()) {
    return {
      accessToken: null,
      email,
      connected: true,
      needsReconnect: true,
      error: 'Google Calendar session expired. Please reconnect Google Calendar.',
    };
  }

  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        refresh_token: tokens.refreshToken,
        grant_type: 'refresh_token',
      }),
      signal: AbortSignal.timeout(8000),
    });
    const refreshed = await res.json();
    if (!res.ok || !refreshed.access_token) {
      return {
        accessToken: null,
        email,
        connected: true,
        needsReconnect: true,
        error: refreshed.error_description || refreshed.error || 'Google Calendar token refresh failed. Please reconnect.',
      };
    }

    user.googleCalendarTokens = {
      ...tokens,
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token || tokens.refreshToken,
      expiryDate: Date.now() + Number(refreshed.expires_in || 3600) * 1000,
    };
    user.markModified('googleCalendarTokens');
    await user.save();
    return {
      accessToken: user.googleCalendarTokens.accessToken,
      email,
      connected: true,
      needsReconnect: false,
      error: '',
    };
  } catch (err) {
    return {
      accessToken: null,
      email,
      connected: true,
      needsReconnect: false,
      error: err.message || 'Could not reach Google OAuth server',
    };
  }
}

async function getValidAccessToken(userId) {
  const details = await getValidAccessTokenDetails(userId);
  return details.accessToken;
}

function formatDhakaDatePart(dateValue) {
  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue.trim())) {
    return dateValue.trim();
  }
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d);
}

function buildIsoRange(dateValue, startTime = '10:00', endTime = '11:00') {
  const datePart = formatDhakaDatePart(dateValue);
  const safeStart = /^\d{2}:\d{2}$/.test(startTime) ? startTime : '10:00';
  const safeEnd = /^\d{2}:\d{2}$/.test(endTime) ? endTime : '11:00';
  // Dhaka standard time is UTC+06:00 (Asia/Dhaka)
  return {
    start: { dateTime: `${datePart}T${safeStart}:00+06:00`, timeZone: 'Asia/Dhaka' },
    end: { dateTime: `${datePart}T${safeEnd}:00+06:00`, timeZone: 'Asia/Dhaka' },
  };
}

async function upsertGoogleEvent({ accessToken, existingEventId, payload, sendUpdates = false }) {
  const hasExisting = Boolean(existingEventId);
  const query = sendUpdates ? '?sendUpdates=all' : '';
  const endpoint = hasExisting
    ? `${CALENDAR_API_BASE}/calendars/primary/events/${encodeURIComponent(existingEventId)}${query}`
    : `${CALENDAR_API_BASE}/calendars/primary/events${query}`;

  const res = await fetch(endpoint, {
    method: hasExisting ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...payload, status: 'confirmed' }),
    signal: AbortSignal.timeout(10000),
  });

  if (hasExisting && (res.status === 404 || res.status === 410)) {
    return upsertGoogleEvent({ accessToken, existingEventId: '', payload, sendUpdates });
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Google Calendar HTTP ${res.status}: ${errBody.slice(0, 180)}`);
  }
  const saved = await res.json();
  return { id: saved.id || '', htmlLink: saved.htmlLink || '' };
}

function buildAttendeesForCalendar(parties, ownerTokenEmail, brandTokenEmail, organizerEmail) {
  const seen = new Set();
  const list = [];
  const candidates = [
    parties.owner?.email,
    parties.brand?.email,
    ownerTokenEmail,
    brandTokenEmail,
  ];
  for (const raw of candidates) {
    const email = String(raw || '').trim().toLowerCase();
    if (!isRealEmail(email) || seen.has(email)) continue;
    seen.add(email);
    list.push({ email });
  }
  const hasExternalAttendee = list.some(
    (a) => !organizerEmail || a.email !== organizerEmail.toLowerCase()
  );
  return { attendees: list, sendUpdates: hasExternalAttendee };
}

/**
 * Creates or updates Drop-off Handover and Final Pickup events with email/popup
 * reminders on both the Owner's and Brand's Google Calendars (when connected).
 * Never throws so booking approval/rescheduling always persists in MongoDB.
 */
async function syncBookingCalendarEvents(booking, listing, parties = {}) {
  const result = {
    ownerConnected: false,
    brandConnected: false,
    ownerSynced: false,
    brandSynced: false,
    ownerNeedsReconnect: false,
    brandNeedsReconnect: false,
    ownerError: '',
    brandError: '',
    ownerHandoverLink: '',
    brandHandoverLink: '',
    ownerPickupLink: '',
    brandPickupLink: '',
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

  if (handoverEnd <= handoverStart) {
    result.skippedReason = 'Drop-off end time must be after start time';
    return result;
  }
  if (pickupEnd <= pickupStart) {
    result.skippedReason = 'Pickup end time must be after start time';
    return result;
  }

  const handoverTime = buildIsoRange(handoverDate, handoverStart, handoverEnd);
  const pickupTime = buildIsoRange(pickupDate, pickupStart, pickupEnd);

  const reminders = {
    useDefault: false,
    overrides: [
      { method: 'email', minutes: 1440 },
      { method: 'popup', minutes: 60 },
    ],
  };

  const baseHandover = {
    summary: `ZipCrib Inventory Drop-off — ${listing?.title || 'Storage Space'}`,
    location: listing?.address || listing?.area || 'Dhaka',
    description: `ZipCrib Booking #${booking._id} (${booking.areaRequested} sq ft, ${booking.goodsType || 'General goods'}). Complete QR check-in upon arrival.`,
    ...handoverTime,
    reminders,
  };

  const basePickup = {
    summary: `ZipCrib Check-out & Final Pickup — ${listing?.title || 'Storage Space'}`,
    location: listing?.address || listing?.area || 'Dhaka',
    description: `ZipCrib Booking #${booking._id} check-out handover & deposit inspection.`,
    ...pickupTime,
    reminders,
  };

  const existing = booking.calendarEvents || {};
  const events = {
    ownerHandoverEventId: existing.ownerHandoverEventId || '',
    brandHandoverEventId: existing.brandHandoverEventId || '',
    ownerPickupEventId: existing.ownerPickupEventId || '',
    brandPickupEventId: existing.brandPickupEventId || '',
    ownerHandoverLink: existing.ownerHandoverLink || '',
    brandHandoverLink: existing.brandHandoverLink || '',
    ownerPickupLink: existing.ownerPickupLink || '',
    brandPickupLink: existing.brandPickupLink || '',
    lastSyncedAt: existing.lastSyncedAt || null,
  };

  const [ownerAuth, brandAuth] = await Promise.all([
    getValidAccessTokenDetails(booking.owner),
    getValidAccessTokenDetails(booking.brand),
  ]);

  result.ownerConnected = ownerAuth.connected;
  result.brandConnected = brandAuth.connected;
  result.ownerNeedsReconnect = ownerAuth.needsReconnect;
  result.brandNeedsReconnect = brandAuth.needsReconnect;
  if (ownerAuth.error) result.ownerError = ownerAuth.error;
  if (brandAuth.error) result.brandError = brandAuth.error;

  const sameGoogleAccount =
    Boolean(ownerAuth.accessToken) &&
    Boolean(brandAuth.accessToken) &&
    Boolean(ownerAuth.email) &&
    ownerAuth.email === brandAuth.email;

  // Sync Owner Calendar
  if (ownerAuth.accessToken) {
    try {
      const { attendees, sendUpdates } = buildAttendeesForCalendar(
        parties,
        ownerAuth.email,
        brandAuth.email,
        ownerAuth.email
      );
      const handoverRes = await upsertGoogleEvent({
        accessToken: ownerAuth.accessToken,
        existingEventId: events.ownerHandoverEventId,
        payload: { ...baseHandover, attendees },
        sendUpdates,
      });
      const pickupRes = await upsertGoogleEvent({
        accessToken: ownerAuth.accessToken,
        existingEventId: events.ownerPickupEventId,
        payload: { ...basePickup, attendees },
        sendUpdates,
      });
      events.ownerHandoverEventId = handoverRes.id;
      events.ownerHandoverLink = handoverRes.htmlLink;
      events.ownerPickupEventId = pickupRes.id;
      events.ownerPickupLink = pickupRes.htmlLink;
      result.ownerHandoverLink = handoverRes.htmlLink;
      result.ownerPickupLink = pickupRes.htmlLink;
      result.ownerSynced = true;
    } catch (err) {
      result.ownerError = err.message;
      console.warn('Owner Google Calendar sync failed:', err.message);
    }
  }

  // Sync Brand Calendar (avoid duplicate events if both parties connected the exact same Gmail account)
  if (brandAuth.accessToken) {
    const canReuseOwnerEvent =
      sameGoogleAccount &&
      result.ownerSynced &&
      (!events.brandHandoverEventId || events.brandHandoverEventId === events.ownerHandoverEventId) &&
      (!events.brandPickupEventId || events.brandPickupEventId === events.ownerPickupEventId);

    if (canReuseOwnerEvent) {
      events.brandHandoverEventId = events.ownerHandoverEventId;
      events.brandHandoverLink = events.ownerHandoverLink;
      events.brandPickupEventId = events.ownerPickupEventId;
      events.brandPickupLink = events.ownerPickupLink;
      result.brandHandoverLink = events.brandHandoverLink;
      result.brandPickupLink = events.brandPickupLink;
      result.brandSynced = true;
    } else {
      try {
        const { attendees, sendUpdates } = buildAttendeesForCalendar(
          parties,
          ownerAuth.email,
          brandAuth.email,
          brandAuth.email
        );
        const handoverRes = await upsertGoogleEvent({
          accessToken: brandAuth.accessToken,
          existingEventId: events.brandHandoverEventId,
          payload: { ...baseHandover, attendees },
          sendUpdates,
        });
        const pickupRes = await upsertGoogleEvent({
          accessToken: brandAuth.accessToken,
          existingEventId: events.brandPickupEventId,
          payload: { ...basePickup, attendees },
          sendUpdates,
        });
        events.brandHandoverEventId = handoverRes.id;
        events.brandHandoverLink = handoverRes.htmlLink;
        events.brandPickupEventId = pickupRes.id;
        events.brandPickupLink = pickupRes.htmlLink;
        result.brandHandoverLink = handoverRes.htmlLink;
        result.brandPickupLink = pickupRes.htmlLink;
        result.brandSynced = true;
      } catch (err) {
        result.brandError = err.message;
        console.warn('Brand Google Calendar sync failed:', err.message);
      }
    }
  }

  if (result.ownerSynced || result.brandSynced) {
    events.lastSyncedAt = new Date();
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
  getValidAccessTokenDetails,
  syncBookingCalendarEvents,
};
