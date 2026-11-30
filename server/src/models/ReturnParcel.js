'use strict';
const mongoose = require('mongoose');

/**
 * ReturnParcel schema — tracks failed-delivery returns through
 * received -> condition_checked -> handed_back.
 */
const returnParcelSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    loggedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    courier: {
      type: String,
      required: true,
      trim: true,
    },
    trackingNumber: {
      type: String,
      required: true,
      trim: true,
    },
    orderReference: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['received', 'condition_checked', 'handed_back'],
      default: 'received',
    },
    conditionPhotos: [
      {
        url: { type: String, required: true },
        publicId: { type: String, default: '' },
      },
    ],
    notes: {
      type: String,
      default: '',
    },
    receivedAt: {
      type: Date,
      default: Date.now,
    },
    conditionCheckedAt: {
      type: Date,
    },
    handedBackAt: {
      type: Date,
    },
    brandConfirmedHandover: {
      type: Boolean,
      default: false,
    },
  },
  {
    collection: 'returnParcels',
    timestamps: true,
  }
);

module.exports = mongoose.model('ReturnParcel', returnParcelSchema);
