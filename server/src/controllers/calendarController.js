'use strict';
const crypto = require('crypto');
const Booking = require('../models/Booking');
const Listing = require('../models/Listing');
const Slot = require('../models/Slot');
const User = require('../models/User');
const { CLIENT_URL, GOOGLE_CLIENT_ID, JWT_SECRET, NODE_ENV } = require('../config/env');
const {
  CALENDAR_SCOPE,
  exchangeCalendarCode,
  getCalendarRedirectUri,
  isCalendarOAuthConfigured,
  syncBookingCalendarEvents,
} = require('../services/calendar');
const { notify } = require('../services/notify');

const CAL_STATE_COOKIE = 'zipcrib_cal_state';

function signOAuthState(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyOAuthState(rawState) {
  const parts = String(rawState || '').split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(data).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  if (!parsed?.userId || !parsed?.exp || Date.now() > parsed.exp) return null;
  return parsed;
}

/**
 * GET /api/calendar/status — whether Google OAuth is configured & user connected calendar.
 */
async function getCalendarStatus(req, res) {
  return res.json({
    success: true,
    data: {
      oauthConfigured: isCalendarOAuthConfigured(),
      connected: Boolean(req.user.calendarConnected || req.user.googleCalendarTokens?.accessToken),
      connectedEmail: req.user.googleCalendarTokens?.email || '',
    },
  });
}

/**
 * GET /api/calendar/connect — start Google OAuth 2.0 consent screen with calendar.events scope.
 */
function safeReturnPath(raw, role) {
  const val = String(raw || '').trim();
  if (val === 'brand') return '/brand/bookings';
  if (val === 'owner') return '/owner/calendar';
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  return role === 'owner' ? '/owner/calendar' : '/brand/bookings';
}

function connectGoogleCalendar(req, res) {
  const returnPath = safeReturnPath(req.query.returnTo, req.user.role);
  if (!isCalendarOAuthConfigured()) {
    return res.redirect(`${CLIENT_URL}${returnPath}?calendar=not_configured`);
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const encodedState = signOAuthState({
    nonce,
    userId: req.user._id.toString(),
    returnPath,
    exp: Date.now() + 10 * 60 * 1000,
  });

  res.cookie(CAL_STATE_COOKIE, encodedState, {
    httpOnly: true,
    secure: NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });

  const redirectUri = getCalendarRedirectUri(req);
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: `openid email ${CALENDAR_SCOPE}`,
    access_type: 'offline',
    prompt: 'consent',
    state: encodedState,
  });

  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

/**
 * GET /api/calendar/callback — exchange code & persist offline Google Calendar tokens.
 */
async function googleCalendarCallback(req, res) {
  const { code, state, error } = req.query;
  const cookieState = req.cookies?.[CAL_STATE_COOKIE];
  res.clearCookie(CAL_STATE_COOKIE, { path: '/' });

  const parsed = verifyOAuthState(state);
  const backUrl = `${CLIENT_URL}${parsed?.returnPath || '/owner/calendar'}`;

  if (error) {
    return res.redirect(`${backUrl}?calendar=failed&reason=${encodeURIComponent(String(error))}`);
  }
  if (!code || !parsed?.userId) {
    return res.redirect(`${backUrl}?calendar=failed&reason=${encodeURIComponent('Missing or expired OAuth state')}`);
  }
  if (cookieState && cookieState !== state) {
    return res.redirect(`${backUrl}?calendar=failed&reason=${encodeURIComponent('OAuth cookie mismatch')}`);
  }

  try {
    const tokens = await exchangeCalendarCode(code, getCalendarRedirectUri(req));
    await User.findByIdAndUpdate(parsed.userId, { googleCalendarTokens: tokens });

    // If the user connected from a specific approved/active booking page, sync it right away.
    const bookingMatch = /^\/bookings\/([a-f0-9]{24})/i.exec(parsed.returnPath || '');
    if (bookingMatch) {
      try {
        const booking = await Booking.findById(bookingMatch[1])
          .populate('listing', 'title area address')
          .populate('brand', 'name email')
          .populate('owner', 'name email');
        if (booking && ['approved', 'active'].includes(booking.status)) {
          await syncBookingCalendarEvents(booking, booking.listing, {
            owner: booking.owner,
            brand: booking.brand,
          });
          return res.redirect(`${backUrl}?calendar=connected&synced=1`);
        }
      } catch (syncErr) {
        console.warn('Auto-sync after calendar OAuth failed:', syncErr.message);
      }
    }

    return res.redirect(`${backUrl}?calendar=connected`);
  } catch (err) {
    console.warn('Calendar OAuth callback error:', err.message);
    return res.redirect(`${backUrl}?calendar=failed&reason=${encodeURIComponent(err.message)}`);
  }
}

/**
 * POST /api/calendar/disconnect — clear saved Google Calendar tokens for current user.
 */
async function disconnectGoogleCalendar(req, res) {
  await User.findByIdAndUpdate(req.user._id, { $unset: { googleCalendarTokens: 1 } });
  return res.json({ success: true, message: 'Google Calendar disconnected' });
}

/**
 * GET /api/calendar/slots/listing/:listingId — public handover availability slots for a listing.
 */
async function listListingSlots(req, res) {
  const slots = await Slot.find({
    listing: req.params.listingId,
    isBlocked: false,
  }).sort({ dayOfWeek: 1, startTime: 1 });

  return res.json({ success: true, data: { items: slots } });
}

/**
 * GET /api/calendar/slots/mine — Owner's defined slots across their listings.
 */
async function listMySlots(req, res) {
  const slots = await Slot.find({ owner: req.user._id })
    .populate('listing', 'title area')
    .sort({ dayOfWeek: 1, startTime: 1 });

  return res.json({ success: true, data: { items: slots } });
}

/**
 * POST /api/calendar/slots — Owner creates a drop-off/pickup availability window.
 */
async function createSlot(req, res) {
  const { listingId, dayOfWeek, startTime, endTime, slotType = 'both', note = '' } = req.body;

  const listing = await Listing.findById(listingId);
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }
  if (listing.owner.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'You can only manage slots for your own spaces' });
  }
  if (endTime <= startTime) {
    return res.status(400).json({ success: false, message: 'End time must be after start time' });
  }

  const slot = await Slot.create({
    owner: req.user._id,
    listing: listing._id,
    dayOfWeek: Number(dayOfWeek),
    startTime,
    endTime,
    slotType,
    note,
  });

  const populated = await Slot.findById(slot._id).populate('listing', 'title area');
  return res.status(201).json({ success: true, data: { slot: populated }, message: 'Availability slot added' });
}

/**
 * PATCH /api/calendar/slots/:id — block/unblock or edit an existing slot.
 */
async function updateSlot(req, res) {
  const slot = await Slot.findById(req.params.id);
  if (!slot) {
    return res.status(404).json({ success: false, message: 'Slot not found' });
  }
  if (slot.owner.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }

  const { isBlocked, startTime, endTime, slotType, note } = req.body;
  if (typeof isBlocked === 'boolean') slot.isBlocked = isBlocked;
  if (startTime) slot.startTime = startTime;
  if (endTime) slot.endTime = endTime;
  if (slotType) slot.slotType = slotType;
  if (note !== undefined) slot.note = String(note).trim();

  if (slot.endTime <= slot.startTime) {
    return res.status(400).json({ success: false, message: 'End time must be after start time' });
  }

  await slot.save();
  const populated = await Slot.findById(slot._id).populate('listing', 'title area');
  return res.json({ success: true, data: { slot: populated }, message: 'Slot updated' });
}

/**
 * DELETE /api/calendar/slots/:id — delete an owner slot.
 */
async function deleteSlot(req, res) {
  const slot = await Slot.findById(req.params.id);
  if (!slot) {
    return res.status(404).json({ success: false, message: 'Slot not found' });
  }
  if (slot.owner.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  await slot.deleteOne();
  return res.json({ success: true, message: 'Slot removed' });
}

/**
 * GET /api/calendar/upcoming — approved & active bookings with scheduled handover/pickup windows.
 */
async function listUpcomingHandovers(req, res) {
  const filter = { status: { $in: ['approved', 'active'] } };
  if (req.user.role === 'owner') filter.owner = req.user._id;
  else if (req.user.role === 'brand') filter.brand = req.user._id;

  const bookings = await Booking.find(filter)
    .populate('listing', 'title area address')
    .populate('brand', 'name email phone')
    .populate('owner', 'name email phone')
    .sort({ startDate: 1 })
    .limit(30);

  return res.json({ success: true, data: { items: bookings } });
}

/**
 * PATCH /api/calendar/bookings/:bookingId/reschedule — update handover/pickup time
 * and sync updated events to both parties' connected Google Calendars.
 */
async function rescheduleBookingHandover(req, res) {
  const { handoverDate, handoverStartTime, handoverEndTime, pickupDate, pickupStartTime, pickupEndTime } = req.body;

  const booking = await Booking.findById(req.params.bookingId)
    .populate('listing', 'title area address')
    .populate('brand', 'name email')
    .populate('owner', 'name email');

  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const uid = req.user._id.toString();
  const isOwner = booking.owner?._id?.toString() === uid;
  const isBrand = booking.brand?._id?.toString() === uid;
  if (!isOwner && !isBrand && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Only booking participants can reschedule handovers' });
  }

  if (!['requested', 'approved', 'active'].includes(booking.status)) {
    return res.status(400).json({ success: false, message: 'Completed or closed bookings cannot be rescheduled' });
  }

  if (handoverDate || handoverStartTime || handoverEndTime) {
    const parsedHandoverDate = handoverDate
      ? (/^\d{4}-\d{2}-\d{2}$/.test(String(handoverDate).trim())
        ? new Date(`${String(handoverDate).trim()}T00:00:00.000Z`)
        : new Date(handoverDate))
      : booking.handoverSlot?.date || booking.startDate;
    const nextHandover = {
      date: parsedHandoverDate,
      startTime: handoverStartTime || booking.handoverSlot?.startTime || '10:00',
      endTime: handoverEndTime || booking.handoverSlot?.endTime || '11:00',
    };
    if (Number.isNaN(new Date(nextHandover.date).getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid drop-off date' });
    }
    if (nextHandover.endTime <= nextHandover.startTime) {
      return res.status(400).json({ success: false, message: 'Drop-off end time must be after start time' });
    }
    booking.handoverSlot = nextHandover;
  }

  if (pickupDate || pickupStartTime || pickupEndTime) {
    const parsedPickupDate = pickupDate
      ? (/^\d{4}-\d{2}-\d{2}$/.test(String(pickupDate).trim())
        ? new Date(`${String(pickupDate).trim()}T00:00:00.000Z`)
        : new Date(pickupDate))
      : booking.pickupSlot?.date || booking.endDate;
    const nextPickup = {
      date: parsedPickupDate,
      startTime: pickupStartTime || booking.pickupSlot?.startTime || '15:00',
      endTime: pickupEndTime || booking.pickupSlot?.endTime || '16:00',
    };
    if (Number.isNaN(new Date(nextPickup.date).getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid pickup date' });
    }
    if (nextPickup.endTime <= nextPickup.startTime) {
      return res.status(400).json({ success: false, message: 'Pickup end time must be after start time' });
    }
    booking.pickupSlot = nextPickup;
  }

  const hDateLabel = booking.handoverSlot?.date
    ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date(booking.handoverSlot.date))
    : '';
  const pDateLabel = booking.pickupSlot?.date
    ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date(booking.pickupSlot.date))
    : '';

  booking.statusHistory.push({
    status: booking.status,
    by: req.user._id,
    note: `Handover rescheduled (Drop-off: ${hDateLabel} ${booking.handoverSlot?.startTime || '10:00'}–${booking.handoverSlot?.endTime || '11:00'}, Pickup: ${pDateLabel} ${booking.pickupSlot?.startTime || '15:00'}–${booking.pickupSlot?.endTime || '16:00'})`,
  });
  await booking.save();

  const calendarSync = await syncBookingCalendarEvents(booking, booking.listing, {
    owner: booking.owner,
    brand: booking.brand,
  });

  const targetUser = isOwner ? booking.brand?._id : booking.owner?._id;
  await notify({
    userId: targetUser,
    type: 'handover_rescheduled',
    title: 'Handover schedule updated',
    body: `${req.user.name} updated the schedule for ${booking.listing?.title || 'your booking'} — Drop-off: ${hDateLabel} (${booking.handoverSlot?.startTime || '10:00'}–${booking.handoverSlot?.endTime || '11:00'}), Pickup: ${pDateLabel} (${booking.pickupSlot?.startTime || '15:00'}–${booking.pickupSlot?.endTime || '16:00'}).`,
    link: `/bookings/${booking._id}`,
    sendEmail: true,
  });

  const syncErrors = [calendarSync.ownerError, calendarSync.brandError, calendarSync.skippedReason].filter(Boolean);
  let message = 'Handover schedule updated and synced to Google Calendar';
  if (calendarSync.ownerSynced && calendarSync.brandSynced) {
    message = 'Handover schedule updated and synced to both Google Calendars';
  } else if (calendarSync.ownerSynced) {
    message = calendarSync.brandConnected
      ? 'Updated and synced to Owner calendar (Brand calendar failed — reconnect needed)'
      : 'Updated and synced to Owner calendar (Brand Google Calendar not connected yet)';
  } else if (calendarSync.brandSynced) {
    message = calendarSync.ownerConnected
      ? 'Updated and synced to Brand calendar (Owner calendar failed — reconnect needed)'
      : 'Updated and synced to Brand calendar (Owner Google Calendar not connected yet)';
  } else if (syncErrors.length > 0) {
    message = `Notification sent, but Google Calendar sync failed: ${syncErrors[0]}`;
  } else {
    message = 'Handover schedule updated & notification sent (connect Google Calendar to sync events)';
  }

  return res.json({
    success: true,
    data: { booking, calendarSync },
    message,
  });
}

/**
 * POST /api/calendar/bookings/:bookingId/sync — manually push or refresh Google Calendar
 * handover & pickup events for an approved or active booking.
 */
async function syncBookingCalendarNow(req, res) {
  const booking = await Booking.findById(req.params.bookingId)
    .populate('listing', 'title area address')
    .populate('brand', 'name email')
    .populate('owner', 'name email');

  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const uid = req.user._id.toString();
  const isParticipant =
    booking.owner?._id?.toString() === uid ||
    booking.brand?._id?.toString() === uid ||
    req.user.role === 'admin';
  if (!isParticipant) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }

  if (!['approved', 'active'].includes(booking.status)) {
    return res.status(400).json({
      success: false,
      message: 'Calendar events can only be synced for approved or active bookings',
    });
  }

  const calendarSync = await syncBookingCalendarEvents(booking, booking.listing, {
    owner: booking.owner,
    brand: booking.brand,
  });

  if (!calendarSync.ownerSynced && !calendarSync.brandSynced) {
    const firstErr = calendarSync.ownerError || calendarSync.brandError || calendarSync.skippedReason;
    if (firstErr) {
      return res.status(502).json({
        success: false,
        data: { booking, calendarSync },
        message: firstErr,
      });
    }
    return res.status(400).json({
      success: false,
      data: { booking, calendarSync },
      message: 'Connect at least one party Google Calendar account first to sync events',
    });
  }

  return res.json({
    success: true,
    data: { booking, calendarSync },
    message: 'Handover and pickup events synced to connected Google Calendar(s)',
  });
}

module.exports = {
  getCalendarStatus,
  connectGoogleCalendar,
  googleCalendarCallback,
  disconnectGoogleCalendar,
  listListingSlots,
  listMySlots,
  createSlot,
  updateSlot,
  deleteSlot,
  listUpcomingHandovers,
  rescheduleBookingHandover,
  syncBookingCalendarNow,
};
