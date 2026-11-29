'use strict';
const mongoose = require('mongoose');

const inventoryItemSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    conditionNote: {
      type: String,
      trim: true,
      default: '',
    },
    photos: [
      {
        url: { type: String, required: true },
        publicId: { type: String, default: '' },
      },
    ],
  },
  { _id: false }
);

/**
 * InventoryLog schema — check-in / check-out handover records with QR receipt.
 */
const inventoryLogSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['check_in', 'check_out'],
      required: true,
    },
    items: {
      type: [inventoryItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'],
    },
    confirmedByOwner: {
      type: Boolean,
      default: false,
    },
    confirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    confirmedAt: {
      type: Date,
    },
    mismatchFlagged: {
      type: Boolean,
      default: false,
    },
    mismatchNote: {
      type: String,
      default: '',
    },
    qrToken: {
      type: String,
      sparse: true,
      unique: true,
    },
  },
  {
    collection: 'inventoryLogs',
    timestamps: { createdAt: true, updatedAt: true },
  }
);

module.exports = mongoose.model('InventoryLog', inventoryLogSchema);
