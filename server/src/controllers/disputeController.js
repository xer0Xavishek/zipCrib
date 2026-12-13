'use strict';
const Booking = require('../models/Booking');
const Message = require('../models/Message');
const Incident = require('../models/Incident');
const User = require('../models/User');
const { uploadImage } = require('../services/cloudinary');
const { triageDispute } = require('../services/gemini');
const { notify } = require('../services/notify');

async function loadBookingParticipant(bookingId, user) {
  const booking = await Booking.findById(bookingId)
    .populate('listing', 'title area address')
    .populate('owner', 'name email role')
    .populate('brand', 'name email role');

  if (!booking) {
    const err = new Error('Booking not found');
    err.status = 404;
    throw err;
  }

  const uid = user._id.toString();
  const ownerId = booking.owner?._id?.toString();
  const brandId = booking.brand?._id?.toString();
  if (ownerId !== uid && brandId !== uid && user.role !== 'admin') {
    const err = new Error('Access denied');
    err.status = 403;
    throw err;
  }

  return booking;
}

async function resolvePhotoInputs(rawPhotos = [], folder = 'zipcrib/disputes') {
  if (!Array.isArray(rawPhotos)) return [];
  const results = [];
  for (const item of rawPhotos.slice(0, 5)) {
    if (!item) continue;
    if (typeof item === 'string' && item.startsWith('data:image/')) {
      const uploaded = await uploadImage(item, { folder });
      results.push({ url: uploaded.url, publicId: uploaded.publicId });
    } else if (typeof item === 'string' && /^https?:\/\//i.test(item)) {
      results.push({ url: item, publicId: '' });
    } else if (typeof item === 'object' && item.url) {
      if (String(item.url).startsWith('data:image/')) {
        const uploaded = await uploadImage(item.url, { folder });
        results.push({ url: uploaded.url, publicId: uploaded.publicId });
      } else if (/^https?:\/\//i.test(item.url)) {
        results.push({ url: item.url, publicId: String(item.publicId || '') });
      }
    }
  }
  return results;
}

/**
 * GET /api/disputes/booking/:bookingId/messages — fetch persisted booking chat thread.
 */
async function listBookingMessages(req, res) {
  const booking = await loadBookingParticipant(req.params.bookingId, req.user);
  const filter = { booking: booking._id };
  if (req.query.after) {
    const afterDate = new Date(req.query.after);
    if (!Number.isNaN(afterDate.getTime())) {
      filter.createdAt = { $gt: afterDate };
    }
  }

  const messages = await Message.find(filter)
    .populate('sender', 'name email role avatarUrl')
    .sort({ createdAt: 1 })
    .limit(200);

  return res.json({
    success: true,
    data: { messages },
  });
}

/**
 * POST /api/disputes/booking/:bookingId/messages — send & persist booking chat message.
 */
async function postBookingMessage(req, res) {
  const booking = await loadBookingParticipant(req.params.bookingId, req.user);
  const text = String(req.body.text || '').trim();
  const attachments = await resolvePhotoInputs(req.body.attachments || [], 'zipcrib/chat');

  if (!text && attachments.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Message text or an image attachment is required.',
    });
  }

  const message = await Message.create({
    booking: booking._id,
    sender: req.user._id,
    text,
    attachments,
  });

  await message.populate('sender', 'name email role avatarUrl');

  const uid = req.user._id.toString();
  const recipientId =
    uid === booking.owner?._id?.toString() ? booking.brand?._id : booking.owner?._id;
  if (recipientId && recipientId.toString() !== uid) {
    await notify({
      userId: recipientId,
      type: 'chat_message',
      title: `New message from ${req.user.name}`,
      body: text
        ? `${text.slice(0, 110)}${text.length > 110 ? '...' : ''}`
        : 'Sent an image attachment in booking chat.',
      link: `/bookings/${booking._id}?tab=chat`,
      sendEmail: false,
    });
  }

  return res.status(201).json({
    success: true,
    data: { message },
  });
}

/**
 * GET /api/disputes/booking/:bookingId/incidents — list incidents/disputes for a booking.
 */
async function listBookingIncidents(req, res) {
  const booking = await loadBookingParticipant(req.params.bookingId, req.user);
  const incidents = await Incident.find({ booking: booking._id })
    .populate('reportedBy', 'name email role')
    .populate('againstUser', 'name email role')
    .populate('resolvedBy', 'name email role')
    .sort({ createdAt: -1 });

  return res.json({
    success: true,
    data: { incidents },
  });
}

/**
 * POST /api/disputes/booking/:bookingId/incidents — file incident with evidence & Gemini AI triage.
 */
async function createIncident(req, res) {
  const booking = await loadBookingParticipant(req.params.bookingId, req.user);
  const uid = req.user._id.toString();
  const isOwner = booking.owner?._id?.toString() === uid;
  const againstUserId = isOwner ? booking.brand._id : booking.owner._id;

  const photos = await resolvePhotoInputs(req.body.photos || [], 'zipcrib/disputes');
  const preferredLanguage = req.body.preferredLanguage === 'bn' ? 'bn' : 'en';
  const category = ['damage', 'missing_inventory', 'access_denied', 'payment_dispute', 'other'].includes(
    req.body.category
  )
    ? req.body.category
    : 'other';

  const incident = await Incident.create({
    booking: booking._id,
    listing: booking.listing?._id || booking.listing,
    reportedBy: req.user._id,
    againstUser: againstUserId,
    category,
    title: String(req.body.title || '').trim(),
    description: String(req.body.description || '').trim(),
    photos,
    preferredLanguage,
    status: 'open',
  });

  // Run Gemini AI triage (summarizes bilingual EN/BN, classifies severity, recommends steps)
  try {
    const triage = await triageDispute({
      incident,
      booking,
      preferredLanguage,
      rateKey: `user:${req.user._id}`,
    });
    incident.aiTriage = {
      summaryEn: triage.summaryEn,
      summaryBn: triage.summaryBn,
      severity: triage.severity,
      suggestedSteps: triage.suggestedSteps,
      analyzedAt: new Date(),
    };
    await incident.save();
  } catch (err) {
    console.warn('Dispute AI triage skipped:', err.message);
  }

  await incident.populate([
    { path: 'reportedBy', select: 'name email role' },
    { path: 'againstUser', select: 'name email role' },
  ]);

  const admins = await User.find({ role: 'admin', isSuspended: false }).select('_id');
  await Promise.all([
    notify({
      userId: againstUserId,
      type: 'dispute_opened',
      title: `Incident reported: ${incident.title}`,
      body: `${req.user.name} raised a ${incident.category.replace('_', ' ')} report (${incident.aiTriage?.severity || 'medium'} severity) on ${booking.listing?.title || 'your booking'}.`,
      link: `/bookings/${booking._id}?tab=chat`,
      sendEmail: true,
    }),
    ...admins.map((admin) =>
      notify({
        userId: admin._id,
        type: 'dispute_opened',
        title: `[${(incident.aiTriage?.severity || 'medium').toUpperCase()}] New Dispute: ${incident.title}`,
        body: `Reported by ${req.user.name} on ${booking.listing?.title || 'booking'}. AI triage complete and awaiting Admin resolution.`,
        link: '/admin/disputes',
        sendEmail: true,
      })
    ),
  ]);

  return res.status(201).json({
    success: true,
    data: { incident },
    message: 'Incident submitted and triaged for admin review',
  });
}

module.exports = {
  listBookingMessages,
  postBookingMessage,
  listBookingIncidents,
  createIncident,
};
