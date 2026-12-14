'use strict';
const mongoose = require('mongoose');

/**
 * SavedSearch schema — stores user search criteria and triggers notifications
 * whenever a newly published listing matches the saved filters.
 */
const savedSearchSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    filters: {
      area: { type: String, trim: true, default: '' },
      minPrice: { type: Number, default: null },
      maxPrice: { type: Number, default: null },
      minSize: { type: Number, default: null },
      goods: { type: String, trim: true, default: '' },
      returnsFriendly: { type: Boolean, default: false },
      pricingUnit: { type: String, trim: true, default: '' },
    },
    alertsEnabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastMatchedAt: {
      type: Date,
    },
    matchCount: {
      type: Number,
      default: 0,
    },
  },
  {
    collection: 'savedSearches',
    timestamps: true,
  }
);

module.exports = mongoose.model('SavedSearch', savedSearchSchema);
