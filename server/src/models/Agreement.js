'use strict';
const mongoose = require('mongoose');

const acceptanceSubSchema = new mongoose.Schema(
  {
    accepted: { type: Boolean, default: false },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, default: '' },
    at: { type: Date },
  },
  { _id: false }
);

/**
 * Agreement schema — AI-drafted bilingual (EN/BN) storage rental agreement
 * with dual digital acceptance timestamps and SHA-256 integrity hash.
 */
const agreementSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      unique: true,
      index: true,
    },
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Listing',
      required: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    brand: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    languageMode: {
      type: String,
      enum: ['en', 'bn', 'both'],
      default: 'both',
    },
    titleEn: {
      type: String,
      default: 'ZipCrib Storage Space Rental Agreement',
    },
    titleBn: {
      type: String,
      default: 'জিপক্রিব স্টোরেজ স্পেস ভাড়ার চুক্তিপত্র',
    },
    contentEn: {
      type: String,
      required: true,
    },
    contentBn: {
      type: String,
      default: '',
    },
    liabilityClause: {
      type: String,
      default: '',
    },
    terminationNoticeDays: {
      type: Number,
      default: 15,
    },
    ownerAcceptance: {
      type: acceptanceSubSchema,
      default: () => ({ accepted: false }),
    },
    brandAcceptance: {
      type: acceptanceSubSchema,
      default: () => ({ accepted: false }),
    },
    status: {
      type: String,
      enum: ['draft', 'pending_signatures', 'executed'],
      default: 'pending_signatures',
      index: true,
    },
    documentHash: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Agreement', agreementSchema);
