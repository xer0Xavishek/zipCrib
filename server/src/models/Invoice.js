'use strict';
const mongoose = require('mongoose');

/**
 * Invoice schema — monthly recurring rent invoices for active bookings with
 * configurable late-fee rule, overdue tracking, and Stripe Checkout payment.
 */
const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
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
    billingMonth: {
      type: String, // e.g. "2026-12"
      required: true,
    },
    periodStart: {
      type: Date,
      required: true,
    },
    periodEnd: {
      type: Date,
      required: true,
    },
    baseRentAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    lateFeeAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    lateFeeRule: {
      graceDays: { type: Number, default: 3, min: 0 },
      feePercent: { type: Number, default: 5, min: 0, max: 50 },
    },
    status: {
      type: String,
      enum: ['unpaid', 'overdue', 'paid', 'void'],
      default: 'unpaid',
      index: true,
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
    paidAt: {
      type: Date,
    },
    overdueMarkedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

invoiceSchema.index({ booking: 1, billingMonth: 1 }, { unique: true });

module.exports = mongoose.model('Invoice', invoiceSchema);
