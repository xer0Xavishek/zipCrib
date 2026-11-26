'use strict';
const mongoose = require('mongoose');

/**
 * Courier schema — stores admin-maintained courier coverage and rate tables.
 * Stored in the `couriers` collection.
 */
const courierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    areasServed: {
      type: [String],
      default: [],
    },
    baseFee: {
      type: Number,
      default: 60,
      min: 0,
    },
    perKgRate: {
      type: Number,
      default: 15,
      min: 0,
    },
    perZoneRate: {
      type: Number,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'couriers',
    timestamps: true,
  }
);

module.exports = mongoose.model('Courier', courierSchema);
