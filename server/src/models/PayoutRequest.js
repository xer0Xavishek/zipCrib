'use strict';
const mongoose = require('mongoose');

/**
 * PayoutRequest schema — owner withdrawal requests from net earned rental balance.
 */
const payoutRequestSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 100,
    },
    method: {
      type: String,
      enum: ['bkash', 'nagad', 'bank'],
      required: true,
    },
    accountNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    accountName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    status: {
      type: String,
      enum: ['requested', 'processing', 'paid', 'rejected'],
      default: 'requested',
      index: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    processedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PayoutRequest', payoutRequestSchema);
