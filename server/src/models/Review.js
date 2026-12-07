'use strict';
const mongoose = require('mongoose');

/**
 * Review schema — post-booking two-way ratings with Gemini sentiment, theme,
 * and abuse/suspicion analysis feeding the Zip Trust Score radar.
 */
const reviewSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Listing',
      required: true,
      index: true,
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reviewee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    direction: {
      type: String,
      enum: ['brand_to_owner', 'owner_to_brand'],
      required: true,
    },
    overallRating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    categories: {
      cleanliness: { type: Number, required: true, min: 1, max: 5 },
      security: { type: Number, required: true, min: 1, max: 5 },
      communication: { type: Number, required: true, min: 1, max: 5 },
      punctuality: { type: Number, required: true, min: 1, max: 5 },
    },
    comment: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1500,
    },
    aiAnalysis: {
      sentiment: {
        type: String,
        enum: ['positive', 'neutral', 'negative'],
        default: 'neutral',
      },
      themes: {
        type: [String],
        default: [],
      },
      isAbusive: {
        type: Boolean,
        default: false,
      },
      isSuspicious: {
        type: Boolean,
        default: false,
      },
      abuseReason: {
        type: String,
        default: '',
      },
      analyzedAt: {
        type: Date,
      },
    },
    moderationStatus: {
      type: String,
      enum: ['approved', 'flagged', 'rejected'],
      default: 'approved',
      index: true,
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    moderatedAt: {
      type: Date,
    },
    moderationNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
  },
  {
    timestamps: true,
  }
);

reviewSchema.index({ booking: 1, reviewer: 1 }, { unique: true });

module.exports = mongoose.model('Review', reviewSchema);
