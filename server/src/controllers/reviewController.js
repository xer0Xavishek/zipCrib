'use strict';
const Booking = require('../models/Booking');
const Listing = require('../models/Listing');
const Review = require('../models/Review');
const User = require('../models/User');
const { analyzeReview } = require('../services/gemini');
const { recalculateTrustScores } = require('../services/trustScore');
const { notify } = require('../services/notify');

/**
 * POST /api/reviews — Brand or Owner reviews their counterparty after booking completion.
 * Runs Gemini sentiment/theme/abuse analysis; flags suspicious/abusive content for Admin.
 */
async function createReview(req, res) {
  const { bookingId, overallRating, categories = {}, comment } = req.body;

  const booking = await Booking.findById(bookingId).populate('listing', 'title');
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const uid = req.user._id.toString();
  const isBrand = booking.brand.toString() === uid;
  const isOwner = booking.owner.toString() === uid;
  if (!isBrand && !isOwner) {
    return res.status(403).json({
      success: false,
      message: 'Only booking participants can submit a review',
    });
  }

  if (booking.status !== 'completed') {
    return res.status(400).json({
      success: false,
      message: 'Reviews can only be submitted once a booking is completed',
    });
  }

  const existing = await Review.findOne({ booking: booking._id, reviewer: req.user._id });
  if (existing) {
    return res.status(409).json({
      success: false,
      message: 'You have already submitted a review for this booking',
    });
  }

  const catScores = {
    cleanliness: Number(categories.cleanliness),
    security: Number(categories.security),
    communication: Number(categories.communication),
    punctuality: Number(categories.punctuality),
  };

  const aiResult = await analyzeReview({
    comment,
    overallRating: Number(overallRating),
    categories: catScores,
    rateKey: `ai:review:${req.user._id}`,
  });

  const isFlagged = aiResult.isAbusive || aiResult.isSuspicious;
  const moderationStatus = isFlagged ? 'flagged' : 'approved';
  const direction = isBrand ? 'brand_to_owner' : 'owner_to_brand';
  const reviewee = isBrand ? booking.owner : booking.brand;

  const review = await Review.create({
    booking: booking._id,
    listing: booking.listing._id,
    reviewer: req.user._id,
    reviewee,
    direction,
    overallRating: Number(overallRating),
    categories: catScores,
    comment: String(comment || '').trim(),
    aiAnalysis: {
      sentiment: aiResult.sentiment,
      themes: aiResult.themes,
      isAbusive: aiResult.isAbusive,
      isSuspicious: aiResult.isSuspicious,
      abuseReason: aiResult.abuseReason,
      analyzedAt: new Date(),
    },
    moderationStatus,
  });

  if (!isFlagged) {
    await recalculateTrustScores({
      userId: reviewee,
      listingId: direction === 'brand_to_owner' ? booking.listing._id : null,
    });
    await notify({
      userId: reviewee,
      type: 'review_received',
      title: 'New verified review',
      body: `${req.user.name} left a ${overallRating}/5 review for ${booking.listing?.title || 'your booking'}.`,
      link: `/bookings/${booking._id}`,
      sendEmail: true,
    });
  } else {
    const admins = await User.find({ role: 'admin', isSuspended: false }).select('_id');
    await Promise.all(
      admins.map((admin) =>
        notify({
          userId: admin._id,
          type: 'review_flagged',
          title: 'Flagged review requires moderation',
          body: `Gemini flagged a review on "${booking.listing?.title || 'listing'}": ${aiResult.abuseReason || 'Suspicious content'}`,
          link: '/admin/reviews',
        })
      )
    );
  }

  const populated = await Review.findById(review._id)
    .populate('reviewer', 'name role avatarUrl')
    .populate('reviewee', 'name role');

  return res.status(201).json({
    success: true,
    data: { review: populated },
    message: isFlagged
      ? 'Review submitted and held for admin moderation due to automated safety checks.'
      : 'Review published and Zip Trust Score updated.',
  });
}

/**
 * GET /api/reviews/listing/:listingId — public approved reviews + Trust Score breakdown.
 */
async function getListingReviews(req, res) {
  const listing = await Listing.findById(req.params.listingId).select('trustScore trustBreakdown');
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  const reviews = await Review.find({
    listing: listing._id,
    direction: 'brand_to_owner',
    moderationStatus: 'approved',
  })
    .populate('reviewer', 'name avatarUrl trustScore')
    .sort({ createdAt: -1 })
    .limit(30);

  return res.json({
    success: true,
    data: {
      trustScore: listing.trustScore || 0,
      trustBreakdown: listing.trustBreakdown || {
        cleanliness: 0,
        security: 0,
        communication: 0,
        punctuality: 0,
        reviewCount: 0,
      },
      reviews,
    },
  });
}

/**
 * GET /api/reviews/booking/:bookingId — participant reviews for a booking.
 */
async function getBookingReviews(req, res) {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const uid = req.user._id.toString();
  const isParticipant =
    booking.brand.toString() === uid ||
    booking.owner.toString() === uid ||
    req.user.role === 'admin';
  if (!isParticipant) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }

  const all = await Review.find({ booking: booking._id })
    .populate('reviewer', 'name role avatarUrl')
    .populate('reviewee', 'name role')
    .sort({ createdAt: -1 });

  // Only expose counterparty's review once approved (or to admins); reviewer always sees their own
  const visible = all.filter(
    (r) =>
      req.user.role === 'admin' ||
      r.reviewer?._id?.toString() === uid ||
      r.moderationStatus === 'approved'
  );

  const hasReviewed = all.some((r) => r.reviewer?._id?.toString() === uid);

  return res.json({
    success: true,
    data: {
      reviews: visible,
      hasReviewed,
      canReview: booking.status === 'completed' && !hasReviewed && req.user.role !== 'admin',
    },
  });
}

/**
 * GET /api/reviews/user/:userId — Zip Trust Score breakdown + approved reviews for a user profile.
 */
async function getUserReviews(req, res) {
  const user = await User.findById(req.params.userId).select('name role trustScore trustBreakdown');
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const reviews = await Review.find({
    reviewee: user._id,
    moderationStatus: 'approved',
  })
    .populate('reviewer', 'name role avatarUrl')
    .populate('listing', 'title area')
    .sort({ createdAt: -1 })
    .limit(20);

  return res.json({
    success: true,
    data: {
      trustScore: user.trustScore || 0,
      trustBreakdown: user.trustBreakdown || {
        cleanliness: 0,
        security: 0,
        communication: 0,
        punctuality: 0,
        reviewCount: 0,
      },
      reviews,
    },
  });
}

module.exports = {
  createReview,
  getListingReviews,
  getBookingReviews,
  getUserReviews,
};
