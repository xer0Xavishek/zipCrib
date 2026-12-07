'use strict';
const mongoose = require('mongoose');

/**
 * Payment schema — tracks Stripe Checkout sessions, held refundable security
 * deposits, and post-checkout refund / deduction settlements for a Booking.
 */
const paymentSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      unique: true,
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
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Listing',
      required: true,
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
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'bdt',
      lowercase: true,
      trim: true,
    },
    stripeSessionId: {
      type: String,
      default: '',
      index: true,
    },
    stripePaymentIntentId: {
      type: String,
      default: '',
    },
    stripeRefundId: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded', 'partially_refunded'],
      default: 'pending',
      index: true,
    },
    depositStatus: {
      type: String,
      enum: ['none', 'held', 'refunded', 'partially_refunded', 'forfeited'],
      default: 'none',
    },
    depositRefundedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    deductionAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    inspectionNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    paidAt: {
      type: Date,
    },
    settledAt: {
      type: Date,
    },
    lastWebhookEventId: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Payment', paymentSchema);
