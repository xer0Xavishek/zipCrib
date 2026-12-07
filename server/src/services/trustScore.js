'use strict';
const mongoose = require('mongoose');
const Review = require('../models/Review');
const User = require('../models/User');
const Listing = require('../models/Listing');

/**
 * Recomputes Zip Trust Score (0-5) and 4-axis radar breakdown from all approved
 * reviews received by a user, and (when provided) for a specific listing.
 */
async function recalculateTrustScores({ userId, listingId = null }) {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const [userAgg] = await Review.aggregate([
    { $match: { reviewee: userObjId, moderationStatus: 'approved' } },
    {
      $group: {
        _id: '$reviewee',
        count: { $sum: 1 },
        overall: { $avg: '$overallRating' },
        cleanliness: { $avg: '$categories.cleanliness' },
        security: { $avg: '$categories.security' },
        communication: { $avg: '$categories.communication' },
        punctuality: { $avg: '$categories.punctuality' },
      },
    },
  ]);

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  if (userAgg) {
    await User.findByIdAndUpdate(userId, {
      trustScore: round2(userAgg.overall),
      trustBreakdown: {
        cleanliness: round2(userAgg.cleanliness),
        security: round2(userAgg.security),
        communication: round2(userAgg.communication),
        punctuality: round2(userAgg.punctuality),
        reviewCount: userAgg.count,
      },
    });
  } else {
    await User.findByIdAndUpdate(userId, {
      trustScore: 0,
      trustBreakdown: {
        cleanliness: 0,
        security: 0,
        communication: 0,
        punctuality: 0,
        reviewCount: 0,
      },
    });
  }

  if (listingId) {
    const listingObjId = new mongoose.Types.ObjectId(listingId);
    const [listingAgg] = await Review.aggregate([
      {
        $match: {
          listing: listingObjId,
          direction: 'brand_to_owner',
          moderationStatus: 'approved',
        },
      },
      {
        $group: {
          _id: '$listing',
          count: { $sum: 1 },
          overall: { $avg: '$overallRating' },
          cleanliness: { $avg: '$categories.cleanliness' },
          security: { $avg: '$categories.security' },
          communication: { $avg: '$categories.communication' },
          punctuality: { $avg: '$categories.punctuality' },
        },
      },
    ]);

    if (listingAgg) {
      await Listing.findByIdAndUpdate(listingId, {
        trustScore: round2(listingAgg.overall),
        trustBreakdown: {
          cleanliness: round2(listingAgg.cleanliness),
          security: round2(listingAgg.security),
          communication: round2(listingAgg.communication),
          punctuality: round2(listingAgg.punctuality),
          reviewCount: listingAgg.count,
        },
      });
    } else {
      await Listing.findByIdAndUpdate(listingId, {
        trustScore: 0,
        trustBreakdown: {
          cleanliness: 0,
          security: 0,
          communication: 0,
          punctuality: 0,
          reviewCount: 0,
        },
      });
    }
  }
}

module.exports = { recalculateTrustScores };
