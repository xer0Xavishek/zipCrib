'use strict';
const mongoose = require('mongoose');

/**
 * SeasonalEvent schema — drives seasonal demand strip and owner pricing suggestions.
 * Stored in the `seasonalEvents` collection.
 */
const seasonalEventSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    upliftPercent: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    description: {
      type: String,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'seasonalEvents',
    timestamps: true,
  }
);

module.exports = mongoose.model('SeasonalEvent', seasonalEventSchema);
