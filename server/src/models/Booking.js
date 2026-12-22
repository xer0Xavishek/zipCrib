'use strict';
const mongoose = require('mongoose');

/**
 * Documented Booking state machine:
 *   requested -> approved | rejected | cancelled | expired
 *   approved  -> active (when paid & startDate reached) | cancelled | expired
 *   active    -> completed
 *   completed | cancelled | rejected | expired -> terminal states
 */
const ALLOWED_BOOKING_TRANSITIONS = {
  requested: ['approved', 'rejected', 'cancelled', 'expired'],
  approved: ['active', 'cancelled', 'expired'],
  active: ['completed'],
  completed: [],
  cancelled: [],
  rejected: [],
  expired: [],
};

/**
 * Booking schema — shared contract across booking, search capacity,
 * inventory, payments, agreements, and reviews.
 *
 * Contract fields: listing(ref), brand(ref User), owner(ref User),
 * startDate, endDate, areaRequested (sq ft), status, rentAmount,
 * depositAmount, paymentStatus, createdAt.
 */
const bookingSchema = new mongoose.Schema(
  {
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Listing',
      required: true,
      index: true,
    },
    brand: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    areaRequested: {
      type: Number,
      required: true,
      min: 1,
    },
    goodsType: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['requested', 'approved', 'active', 'completed', 'cancelled', 'rejected', 'expired'],
      default: 'requested',
      index: true,
    },
    rentAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    depositAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    platformFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'paid', 'refunded', 'partially_refunded'],
      default: 'unpaid',
    },
    notes: {
      type: String,
      default: '',
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    handoverSlot: {
      date: { type: Date },
      startTime: { type: String, default: '10:00' },
      endTime: { type: String, default: '11:00' },
    },
    pickupSlot: {
      date: { type: Date },
      startTime: { type: String, default: '15:00' },
      endTime: { type: String, default: '16:00' },
    },
    calendarEvents: {
      ownerHandoverEventId: { type: String, default: '' },
      brandHandoverEventId: { type: String, default: '' },
      ownerPickupEventId: { type: String, default: '' },
      brandPickupEventId: { type: String, default: '' },
      ownerHandoverLink: { type: String, default: '' },
      brandHandoverLink: { type: String, default: '' },
      ownerPickupLink: { type: String, default: '' },
      brandPickupLink: { type: String, default: '' },
      lastSyncedAt: { type: Date },
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: { type: String, default: '' },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

bookingSchema.index({ listing: 1, status: 1, startDate: 1, endDate: 1 });

module.exports = mongoose.model('Booking', bookingSchema);
module.exports.ALLOWED_BOOKING_TRANSITIONS = ALLOWED_BOOKING_TRANSITIONS;
