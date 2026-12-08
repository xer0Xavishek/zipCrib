'use strict';
const mongoose = require('mongoose');

/**
 * Slot schema — owner-defined weekly drop-off & pickup handover availability windows.
 */
const slotSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Listing',
      required: true,
      index: true,
    },
    dayOfWeek: {
      type: Number, // 0 (Sunday) .. 6 (Saturday)
      required: true,
      min: 0,
      max: 6,
    },
    startTime: {
      type: String, // HH:mm (24h, e.g. "10:00")
      required: true,
      match: /^\d{2}:\d{2}$/,
    },
    endTime: {
      type: String, // HH:mm (24h, e.g. "13:00")
      required: true,
      match: /^\d{2}:\d{2}$/,
    },
    slotType: {
      type: String,
      enum: ['drop_off', 'pickup', 'both'],
      default: 'both',
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
  },
  { timestamps: true }
);

slotSchema.index({ listing: 1, dayOfWeek: 1, startTime: 1 });

module.exports = mongoose.model('Slot', slotSchema);
