'use strict';
const mongoose = require('mongoose');

/**
 * Message schema — persisted booking chat messages (polled by client UI).
 */
const messageSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    attachments: [
      {
        url: { type: String, required: true },
        publicId: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true }
);

messageSchema.index({ booking: 1, createdAt: 1 });

module.exports = mongoose.model('Message', messageSchema);
