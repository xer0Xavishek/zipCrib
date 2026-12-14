'use strict';
const User = require('../models/User');
const Listing = require('../models/Listing');
const Review = require('../models/Review');
const Courier = require('../models/Courier');
const Incident = require('../models/Incident');
const { recalculateTrustScores } = require('../services/trustScore');
const { notify } = require('../services/notify');
const { checkSavedSearchAlerts } = require('../services/savedSearchAlerts');

function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const limit = Math.min(50, Math.max(1, parseInt(query.limit || '12', 10)));
  return { page, limit, skip: (page - 1) * limit };
}

/**
 * GET /api/admin/users — paginated list with search, role, and status filters.
 */
async function listUsers(req, res) {
  const { search = '', role = '', status = '' } = req.query;
  const { page, limit, skip } = parsePagination(req.query);

  const filter = {};
  if (role && ['owner', 'brand', 'admin'].includes(role)) {
    filter.role = role;
  }
  if (status === 'suspended') filter.isSuspended = true;
  if (status === 'active') filter.isSuspended = false;

  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: {
      items: users.map((u) => u.toSafeObject()),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * PATCH /api/admin/users/:id/status — suspend or reactivate a user account.
 */
async function updateUserStatus(req, res) {
  const { id } = req.params;
  const { isSuspended } = req.body;

  if (id === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'You cannot suspend your own admin account',
    });
  }

  const user = await User.findById(id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  user.isSuspended = Boolean(isSuspended);
  await user.save();

  return res.json({
    success: true,
    data: { user: user.toSafeObject() },
    message: user.isSuspended ? 'User suspended' : 'User reactivated',
  });
}

/**
 * GET /api/admin/listings — paginated listing moderation queue.
 */
async function listListings(req, res) {
  const { search = '', status = '', area = '' } = req.query;
  const { page, limit, skip } = parsePagination(req.query);

  const filter = {};
  if (status && ['draft', 'pending', 'published', 'paused', 'rejected', 'archived'].includes(status)) {
    filter.status = status;
  }
  if (area.trim()) {
    filter.area = new RegExp(area.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { address: regex }, { area: regex }];
  }

  const [items, total] = await Promise.all([
    Listing.find(filter)
      .populate('owner', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Listing.countDocuments(filter),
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
 * PATCH /api/admin/listings/:id/status — approve (published), reject, or pause listing.
 */
async function updateListingStatus(req, res) {
  const { id } = req.params;
  const { status, rejectionReason = '' } = req.body;

  const listing = await Listing.findById(id).populate('owner', 'name email phone');
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  listing.status = status;
  listing.rejectionReason = status === 'rejected' ? rejectionReason.trim() : '';
  await listing.save();

  if (status === 'published') {
    checkSavedSearchAlerts(listing).catch((err) =>
      console.warn('SavedSearch alert check failed:', err.message)
    );
  }

  return res.json({
    success: true,
    data: { listing },
    message: `Listing marked as ${status}`,
  });
}

/**
 * GET /api/admin/reviews — paginated review moderation queue (defaults to flagged).
 */
async function listReviews(req, res) {
  const { status = 'flagged' } = req.query;
  const { page, limit, skip } = parsePagination(req.query);

  const filter = {};
  if (status && ['flagged', 'approved', 'rejected'].includes(status)) {
    filter.moderationStatus = status;
  }

  const [items, total, flaggedCount] = await Promise.all([
    Review.find(filter)
      .populate('reviewer', 'name email role')
      .populate('reviewee', 'name email role')
      .populate('listing', 'title area')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Review.countDocuments(filter),
    Review.countDocuments({ moderationStatus: 'flagged' }),
  ]);

  return res.json({
    success: true,
    data: {
      items,
      flaggedCount,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * PATCH /api/admin/reviews/:id/moderate — Admin approves or rejects a review
 * and recomputes the Zip Trust Score when approved or removed.
 */
async function moderateReview(req, res) {
  const { action, note = '' } = req.body;
  const review = await Review.findById(req.params.id).populate('listing', 'title');
  if (!review) {
    return res.status(404).json({ success: false, message: 'Review not found' });
  }

  const nextStatus = action === 'approve' ? 'approved' : 'rejected';
  review.moderationStatus = nextStatus;
  review.moderatedBy = req.user._id;
  review.moderatedAt = new Date();
  review.moderationNote = String(note || '').trim();
  await review.save();

  await recalculateTrustScores({
    userId: review.reviewee,
    listingId: review.direction === 'brand_to_owner' ? review.listing?._id || review.listing : null,
  });

  await notify({
    userId: review.reviewer,
    type: nextStatus === 'approved' ? 'review_approved' : 'review_rejected',
    title: nextStatus === 'approved' ? 'Your review was approved' : 'Your review was removed',
    body:
      nextStatus === 'approved'
        ? `Your review for ${review.listing?.title || 'a booking'} has been published.`
        : `Your review for ${review.listing?.title || 'a booking'} did not pass moderation.${review.moderationNote ? ` Reason: ${review.moderationNote}` : ''}`,
    link: `/bookings/${review.booking}`,
  });

  return res.json({
    success: true,
    data: { review },
    message: `Review ${nextStatus}`,
  });
}

/**
 * GET /api/admin/couriers — list all couriers (including inactive) for Admin management.
 */
async function listAdminCouriers(req, res) {
  const couriers = await Courier.find({}).sort({ name: 1 });
  return res.json({ success: true, data: { couriers } });
}

/**
 * POST /api/admin/couriers — create a courier coverage & rate table row.
 */
async function createCourier(req, res) {
  const name = String(req.body.name || '').trim();
  const exists = await Courier.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  if (exists) {
    return res.status(409).json({ success: false, message: `Courier "${name}" already exists.` });
  }

  const areasServed = Array.isArray(req.body.areasServed)
    ? req.body.areasServed.map((a) => String(a).trim()).filter(Boolean)
    : String(req.body.areasServed || '')
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);

  const courier = await Courier.create({
    name,
    areasServed,
    baseFee: Number(req.body.baseFee),
    perKgRate: Number(req.body.perKgRate),
    perZoneRate: Number(req.body.perZoneRate) || 0,
    isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
  });

  return res.status(201).json({
    success: true,
    data: { courier },
    message: 'Courier added to coverage & rate table',
  });
}

/**
 * PATCH /api/admin/couriers/:id — update courier coverage areas or tariff rates.
 */
async function updateCourier(req, res) {
  const courier = await Courier.findById(req.params.id);
  if (!courier) {
    return res.status(404).json({ success: false, message: 'Courier not found' });
  }

  if (req.body.name !== undefined) courier.name = String(req.body.name).trim() || courier.name;
  if (req.body.areasServed !== undefined) {
    courier.areasServed = Array.isArray(req.body.areasServed)
      ? req.body.areasServed.map((a) => String(a).trim()).filter(Boolean)
      : String(req.body.areasServed)
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean);
  }
  if (req.body.baseFee !== undefined) courier.baseFee = Number(req.body.baseFee);
  if (req.body.perKgRate !== undefined) courier.perKgRate = Number(req.body.perKgRate);
  if (req.body.perZoneRate !== undefined) courier.perZoneRate = Number(req.body.perZoneRate);
  if (req.body.isActive !== undefined) courier.isActive = Boolean(req.body.isActive);

  await courier.save();

  return res.json({
    success: true,
    data: { courier },
    message: 'Courier rate updated',
  });
}

/**
 * DELETE /api/admin/couriers/:id — remove a courier entry.
 */
async function deleteCourier(req, res) {
  const deleted = await Courier.findByIdAndDelete(req.params.id);
  if (!deleted) {
    return res.status(404).json({ success: false, message: 'Courier not found' });
  }
  return res.json({ success: true, message: 'Courier deleted' });
}

/**
 * GET /api/admin/disputes — list AI-triaged incidents/disputes across bookings.
 */
async function listDisputes(req, res) {
  const { status = '', severity = '' } = req.query;
  const { page, limit, skip } = parsePagination(req.query);

  const filter = {};
  if (status && ['open', 'under_review', 'resolved', 'dismissed'].includes(status)) {
    filter.status = status;
  }
  if (severity && ['low', 'medium', 'high', 'critical'].includes(severity)) {
    filter['aiTriage.severity'] = severity;
  }

  const [items, total, openCount] = await Promise.all([
    Incident.find(filter)
      .populate('booking', 'startDate endDate status areaRequested')
      .populate('listing', 'title area')
      .populate('reportedBy', 'name email role')
      .populate('againstUser', 'name email role')
      .populate('resolvedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Incident.countDocuments(filter),
    Incident.countDocuments({ status: { $in: ['open', 'under_review'] } }),
  ]);

  return res.json({
    success: true,
    data: {
      items,
      openCount,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * PATCH /api/admin/disputes/:id/resolve — Admin resolves or updates dispute status.
 */
async function resolveDispute(req, res) {
  const incident = await Incident.findById(req.params.id).populate('listing', 'title');
  if (!incident) {
    return res.status(404).json({ success: false, message: 'Dispute incident not found' });
  }

  const nextStatus = req.body.status || 'resolved';
  incident.status = nextStatus;
  incident.resolutionNote = String(req.body.resolutionNote || '').trim();
  if (nextStatus === 'resolved' || nextStatus === 'dismissed') {
    incident.resolvedBy = req.user._id;
    incident.resolvedAt = new Date();
  }

  await incident.save();
  await incident.populate([
    { path: 'reportedBy', select: 'name email role' },
    { path: 'againstUser', select: 'name email role' },
    { path: 'resolvedBy', select: 'name email' },
  ]);

  await Promise.all([
    notify({
      userId: incident.reportedBy?._id || incident.reportedBy,
      type: 'dispute_resolved',
      title: `Dispute ${nextStatus}: ${incident.title}`,
      body: `Admin updated dispute status to ${nextStatus}.${incident.resolutionNote ? ` Note: ${incident.resolutionNote}` : ''}`,
      link: `/bookings/${incident.booking}?tab=chat`,
      sendEmail: true,
    }),
    notify({
      userId: incident.againstUser?._id || incident.againstUser,
      type: 'dispute_resolved',
      title: `Dispute ${nextStatus}: ${incident.title}`,
      body: `Admin updated dispute status to ${nextStatus}.${incident.resolutionNote ? ` Note: ${incident.resolutionNote}` : ''}`,
      link: `/bookings/${incident.booking}?tab=chat`,
      sendEmail: true,
    }),
  ]);

  return res.json({
    success: true,
    data: { incident },
    message: `Dispute marked as ${nextStatus}`,
  });
}

module.exports = {
  listUsers,
  updateUserStatus,
  listListings,
  updateListingStatus,
  listReviews,
  moderateReview,
  listAdminCouriers,
  createCourier,
  updateCourier,
  deleteCourier,
  listDisputes,
  resolveDispute,
};
