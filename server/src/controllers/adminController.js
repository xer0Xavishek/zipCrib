'use strict';
const User = require('../models/User');
const Listing = require('../models/Listing');
const Review = require('../models/Review');
const { recalculateTrustScores } = require('../services/trustScore');
const { notify } = require('../services/notify');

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

module.exports = {
  listUsers,
  updateUserStatus,
  listListings,
  updateListingStatus,
  listReviews,
  moderateReview,
};
