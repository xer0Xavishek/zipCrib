'use strict';
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const { ALLOWED_BOOKING_TRANSITIONS } = require('../models/Booking');
const Listing = require('../models/Listing');
const User = require('../models/User');
const { notify } = require('../services/notify');
const { syncBookingCalendarEvents } = require('../services/calendar');

function sanitizeSlotChoice(raw, fallbackDate, defStart, defEnd) {
  if (!raw || typeof raw !== 'object') {
    return { date: fallbackDate, startTime: defStart, endTime: defEnd };
  }
  const parsedDate = raw.date ? new Date(raw.date) : fallbackDate;
  const date = Number.isNaN(parsedDate.getTime()) ? fallbackDate : parsedDate;
  const startTime = typeof raw.startTime === 'string' && /^\d{2}:\d{2}$/.test(raw.startTime)
    ? raw.startTime
    : defStart;
  const endTime = typeof raw.endTime === 'string' && /^\d{2}:\d{2}$/.test(raw.endTime)
    ? raw.endTime
    : defEnd;
  return { date, startTime, endTime };
}

const PLATFORM_FEE_RATE = 0.05; // 5% platform fee

/**
 * Computes authoritative rent, deposit, and platform fee on the server.
 */
function calculateBookingPricing(listing, startDate, endDate, areaRequested) {
  const msPerDay = 1000 * 60 * 60 * 24;
  const days = Math.max(1, Math.ceil((endDate - startDate) / msPerDay));

  let rentAmount = 0;
  if (listing.pricingUnit === 'per_day') {
    rentAmount = Math.round(listing.rent * days);
  } else if (listing.pricingUnit === 'per_sqft') {
    rentAmount = Math.round(listing.rent * areaRequested * (days / 30));
  } else {
    // per_month or per_shelf
    rentAmount = Math.round((listing.rent / 30) * days);
  }

  const depositAmount = Math.round(listing.deposit || 0);
  const platformFee = Math.round(rentAmount * PLATFORM_FEE_RATE);
  return { days, rentAmount, depositAmount, platformFee };
}

/**
 * Validates state machine transition against ALLOWED_BOOKING_TRANSITIONS.
 */
function assertTransition(currentStatus, nextStatus) {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    const allowedText = allowed.length ? allowed.join(', ') : 'none';
    const err = new Error(
      `Cannot transition booking from '${currentStatus}' to '${nextStatus}'. Allowed transitions: ${allowedText}.`
    );
    err.status = 400;
    throw err;
  }
}

/**
 * Runs work inside a MongoDB transaction when supported (Atlas replica sets),
 * falling back cleanly on standalone local mongod instances.
 */
async function runWithOptionalTransaction(workFn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } catch (err) {
    // Code 20 = IllegalOperation on standalone mongod without replica set
    if (err.code === 20 || /replica set|transactions/i.test(err.message)) {
      return workFn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

/**
 * Sums overlapping approved/active bookings for a listing and ensures adding
 * `areaRequested` does not exceed `listing.totalArea`.
 */
async function assertCapacityAvailable({
  listing,
  startDate,
  endDate,
  areaRequested,
  excludeBookingId = null,
  session = null,
}) {
  const match = {
    listing: listing._id,
    status: { $in: ['approved', 'active'] },
    startDate: { $lt: endDate },
    endDate: { $gt: startDate },
  };
  if (excludeBookingId) {
    match._id = { $ne: excludeBookingId };
  }

  const query = Booking.find(match).select('areaRequested');
  if (session) query.session(session);
  const overlapping = await query.lean();

  const bookedArea = overlapping.reduce((sum, b) => sum + (b.areaRequested || 0), 0);
  const remaining = Math.max(0, (listing.totalArea || 0) - bookedArea);

  if (areaRequested > remaining) {
    const err = new Error(
      `Not enough space for those dates. Only ${remaining} sq ft remaining out of ${listing.totalArea} sq ft.`
    );
    err.status = 409;
    throw err;
  }
}

/**
 * POST /api/bookings — Brand submits a booking request.
 */
async function createBooking(req, res) {
  const {
    listingId,
    startDate: startRaw,
    endDate: endRaw,
    areaRequested,
    goodsType = '',
    notes = '',
    handoverSlot,
    pickupSlot,
  } = req.body;

  const startDate = new Date(startRaw);
  const endDate = new Date(endRaw);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
    return res.status(400).json({
      success: false,
      message: 'End date must be after start date',
    });
  }

  const areaNum = Number(areaRequested);
  const listing = await Listing.findById(listingId);
  if (!listing || listing.status !== 'published') {
    return res.status(404).json({
      success: false,
      message: 'Published space listing not found',
    });
  }

  if (listing.owner.toString() === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'You cannot book your own listing',
    });
  }

  const { days, rentAmount, depositAmount, platformFee } = calculateBookingPricing(
    listing,
    startDate,
    endDate,
    areaNum
  );

  if (listing.minDurationDays && days < listing.minDurationDays) {
    return res.status(400).json({
      success: false,
      message: `Minimum booking duration for this space is ${listing.minDurationDays} days`,
    });
  }

  // Validate goods against prohibited/allowed lists
  const cleanedGoods = String(goodsType || '').trim();
  if (cleanedGoods) {
    const isProhibited = (listing.prohibitedGoods || []).some(
      (p) => p.toLowerCase() === cleanedGoods.toLowerCase()
    );
    if (isProhibited) {
      return res.status(400).json({
        success: false,
        message: `"${cleanedGoods}" is listed under prohibited goods for this space`,
      });
    }
    if (
      listing.allowedGoods?.length > 0 &&
      !listing.allowedGoods.some((a) => a.toLowerCase() === cleanedGoods.toLowerCase())
    ) {
      return res.status(400).json({
        success: false,
        message: `"${cleanedGoods}" is not in this listing's allowed goods list (${listing.allowedGoods.join(', ')})`,
      });
    }
  }

  const booking = await runWithOptionalTransaction(async (session) => {
    await assertCapacityAvailable({
      listing,
      startDate,
      endDate,
      areaRequested: areaNum,
      session,
    });

    const doc = new Booking({
      listing: listing._id,
      brand: req.user._id,
      owner: listing.owner,
      startDate,
      endDate,
      areaRequested: areaNum,
      goodsType: cleanedGoods,
      status: 'requested',
      rentAmount,
      depositAmount,
      platformFee,
      paymentStatus: 'unpaid',
      notes: String(notes || '').trim(),
      handoverSlot: sanitizeSlotChoice(handoverSlot, startDate, '10:00', '11:00'),
      pickupSlot: sanitizeSlotChoice(pickupSlot, endDate, '15:00', '16:00'),
      statusHistory: [{ status: 'requested', by: req.user._id, note: 'Booking requested' }],
    });

    if (session) await doc.save({ session });
    else await doc.save();
    return doc;
  });

  await notify({
    userId: listing.owner,
    type: 'booking_requested',
    title: 'New booking request',
    body: `${req.user.name} requested ${areaNum} sq ft at ${listing.title}.`,
    link: `/bookings/${booking._id}`,
    sendEmail: true,
  });

  return res.status(201).json({
    success: true,
    data: { booking },
    message: 'Booking request submitted',
  });
}

/**
 * GET /api/bookings/mine — list bookings for the authenticated brand, owner, or admin.
 */
async function listMyBookings(req, res) {
  const { status = '' } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '12', 10)));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.user.role === 'brand') filter.brand = req.user._id;
  else if (req.user.role === 'owner') filter.owner = req.user._id;

  if (status && ['requested', 'approved', 'active', 'completed', 'cancelled', 'rejected', 'expired'].includes(status)) {
    filter.status = status;
  }

  const [items, total] = await Promise.all([
    Booking.find(filter)
      .populate('listing', 'title area address pricingUnit rent photos')
      .populate('brand', 'name email phone trustScore')
      .populate('owner', 'name email phone trustScore')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * GET /api/bookings/:id — booking detail (participants or admin only).
 */
async function getBookingById(req, res) {
  const booking = await Booking.findById(req.params.id)
    .populate('listing', 'title area address totalArea availableArea pricingUnit rent deposit photos allowedGoods prohibitedGoods houseRules')
    .populate('brand', 'name email phone avatarUrl trustScore')
    .populate('owner', 'name email phone avatarUrl trustScore');

  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const userId = req.user._id.toString();
  const isParticipant =
    booking.brand?._id?.toString() === userId ||
    booking.owner?._id?.toString() === userId ||
    req.user.role === 'admin';

  if (!isParticipant) {
    return res.status(403).json({
      success: false,
      message: 'You do not have access to this booking',
    });
  }

  return res.json({
    success: true,
    data: { booking },
  });
}

/**
 * PATCH /api/bookings/:id/approve — Owner approves a requested booking atomically.
 */
async function approveBooking(req, res) {
  const updated = await runWithOptionalTransaction(async (session) => {
    const q = Booking.findById(req.params.id);
    if (session) q.session(session);
    const booking = await q;

    if (!booking) {
      const err = new Error('Booking not found');
      err.status = 404;
      throw err;
    }

    if (booking.owner.toString() !== req.user._id.toString()) {
      const err = new Error('Only the space owner can approve this booking');
      err.status = 403;
      throw err;
    }

    assertTransition(booking.status, 'approved');

    const lq = Listing.findById(booking.listing);
    if (session) lq.session(session);
    const listing = await lq;
    if (!listing) {
      const err = new Error('Associated listing not found');
      err.status = 404;
      throw err;
    }

    await assertCapacityAvailable({
      listing,
      startDate: booking.startDate,
      endDate: booking.endDate,
      areaRequested: booking.areaRequested,
      excludeBookingId: booking._id,
      session,
    });

    booking.status = 'approved';
    booking.statusHistory.push({
      status: 'approved',
      by: req.user._id,
      note: 'Approved by owner',
    });

    if (session) await booking.save({ session });
    else await booking.save();

    return { booking, listing };
  });

  const [ownerDoc, brandDoc] = await Promise.all([
    User.findById(updated.booking.owner).select('name email'),
    User.findById(updated.booking.brand).select('name email'),
  ]);

  const calendarResult = await syncBookingCalendarEvents(updated.booking, updated.listing, {
    owner: ownerDoc,
    brand: brandDoc,
  }).catch((err) => {
    console.warn('Calendar sync on approve failed:', err.message);
    return { ownerSynced: false, brandSynced: false };
  });

  await notify({
    userId: updated.booking.brand,
    type: 'booking_approved',
    title: 'Booking request approved',
    body: `Your request for ${updated.listing.title} was approved. Complete payment and agreement to activate.`,
    link: `/bookings/${updated.booking._id}`,
    sendEmail: true,
  });

  return res.json({
    success: true,
    data: { booking: updated.booking, calendarSync: calendarResult },
    message: 'Booking approved',
  });
}

/**
 * PATCH /api/bookings/:id/reject — Owner rejects a requested booking with reason.
 */
async function rejectBooking(req, res) {
  const { reason = '' } = req.body;
  const booking = await Booking.findById(req.params.id).populate('listing', 'title');

  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }
  if (booking.owner.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Only the space owner can reject this booking',
    });
  }

  assertTransition(booking.status, 'rejected');

  booking.status = 'rejected';
  booking.rejectionReason = String(reason || '').trim();
  booking.statusHistory.push({
    status: 'rejected',
    by: req.user._id,
    note: booking.rejectionReason || 'Rejected by owner',
  });
  await booking.save();

  await notify({
    userId: booking.brand,
    type: 'booking_rejected',
    title: 'Booking request declined',
    body: `Your request for ${booking.listing?.title || 'the space'} was declined.${booking.rejectionReason ? ` Reason: ${booking.rejectionReason}` : ''}`,
    link: `/bookings/${booking._id}`,
    sendEmail: true,
  });

  return res.json({
    success: true,
    data: { booking },
    message: 'Booking rejected',
  });
}

/**
 * PATCH /api/bookings/:id/cancel — Brand or Owner cancels a requested/approved booking.
 */
async function cancelBooking(req, res) {
  const { reason = '' } = req.body;
  const booking = await Booking.findById(req.params.id).populate('listing', 'title');

  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const userId = req.user._id.toString();
  const isBrand = booking.brand.toString() === userId;
  const isOwner = booking.owner.toString() === userId;
  if (!isBrand && !isOwner) {
    return res.status(403).json({
      success: false,
      message: 'Only booking participants can cancel',
    });
  }

  assertTransition(booking.status, 'cancelled');

  if (booking.status === 'approved' && new Date() >= new Date(booking.startDate)) {
    return res.status(400).json({
      success: false,
      message: 'Approved bookings cannot be cancelled on or after the start date',
    });
  }

  booking.status = 'cancelled';
  booking.cancellationReason = String(reason || '').trim();
  booking.statusHistory.push({
    status: 'cancelled',
    by: req.user._id,
    note: booking.cancellationReason || 'Cancelled',
  });
  await booking.save();

  const recipientId = isBrand ? booking.owner : booking.brand;
  await notify({
    userId: recipientId,
    type: 'booking_cancelled',
    title: 'Booking cancelled',
    body: `Booking for ${booking.listing?.title || 'space'} was cancelled.`,
    link: `/bookings/${booking._id}`,
    sendEmail: true,
  });

  return res.json({
    success: true,
    data: { booking },
    message: 'Booking cancelled',
  });
}

/**
 * PATCH /api/bookings/:id/activate — moves approved -> active when paid & startDate arrived.
 */
async function activateBooking(req, res) {
  const booking = await Booking.findById(req.params.id).populate('listing', 'title');
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const userId = req.user._id.toString();
  if (booking.owner.toString() !== userId && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Only the space owner or admin can activate this booking',
    });
  }

  assertTransition(booking.status, 'active');

  if (booking.paymentStatus !== 'paid') {
    return res.status(400).json({
      success: false,
      message: 'Booking cannot become active until paymentStatus is paid',
    });
  }

  // Compare YYYY-MM-DD in Asia/Dhaka (+06:00) so same-day bookings can activate right after midnight local time
  const dhakaNowStr = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const startDateStr = new Date(booking.startDate).toISOString().slice(0, 10);
  if (dhakaNowStr < startDateStr) {
    return res.status(400).json({
      success: false,
      message: `Booking cannot become active before its start date arrives (${startDateStr})`,
    });
  }

  booking.status = 'active';
  booking.statusHistory.push({
    status: 'active',
    by: req.user._id,
    note: 'Booking activated',
  });
  await booking.save();

  await notify({
    userId: booking.brand,
    type: 'booking_active',
    title: 'Booking is now active',
    body: `Your stay at ${booking.listing?.title || 'the space'} is now active. You can log inventory check-in.`,
    link: `/bookings/${booking._id}`,
    sendEmail: true,
  });

  return res.json({
    success: true,
    data: { booking },
    message: 'Booking activated',
  });
}

/**
 * PATCH /api/bookings/:id/complete — moves active -> completed (Owner only).
 */
async function completeBooking(req, res) {
  const booking = await Booking.findById(req.params.id).populate('listing', 'title');
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  if (booking.owner.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Only the space owner can mark a booking completed',
    });
  }

  assertTransition(booking.status, 'completed');

  booking.status = 'completed';
  booking.statusHistory.push({
    status: 'completed',
    by: req.user._id,
    note: 'Completed by owner',
  });
  await booking.save();

  await notify({
    userId: booking.brand,
    type: 'booking_completed',
    title: 'Booking completed',
    body: `Your booking for ${booking.listing?.title || 'the space'} has been marked completed.`,
    link: `/bookings/${booking._id}`,
    sendEmail: true,
  });

  return res.json({
    success: true,
    data: { booking },
    message: 'Booking completed',
  });
}

module.exports = {
  createBooking,
  listMyBookings,
  getBookingById,
  approveBooking,
  rejectBooking,
  cancelBooking,
  activateBooking,
  completeBooking,
};
