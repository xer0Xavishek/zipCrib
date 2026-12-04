'use strict';
const mongoose = require('mongoose');

/**
 * Listing schema — shared contract across search, booking, inventory, and admin.
 *
 * Contract fields: owner, title, description{en,bn}, address, area,
 * location{type:'Point',coordinates:[lng,lat]}, totalArea, availableArea,
 * pricingUnit, rent, deposit, photos[{url,publicId}], allowedGoods[],
 * prohibitedGoods[], houseRules, riskFlags[], returnsFriendly, status,
 * trustScore, createdAt.
 */
const listingSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      en: { type: String, default: '' },
      bn: { type: String, default: '' },
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    area: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [lng, lat]
        default: [90.4125, 23.8103], // Dhaka center fallback until pin is placed
      },
    },
    totalArea: {
      type: Number,
      required: true,
      min: 1,
    },
    availableArea: {
      type: Number,
      required: true,
      min: 0,
    },
    pricingUnit: {
      type: String,
      enum: ['per_shelf', 'per_sqft', 'per_day', 'per_month'],
      default: 'per_month',
    },
    rent: {
      type: Number,
      required: true,
      min: 0,
    },
    deposit: {
      type: Number,
      default: 0,
      min: 0,
    },
    photos: [
      {
        url: { type: String, required: true },
        publicId: { type: String, default: '' },
      },
    ],
    allowedGoods: {
      type: [String],
      default: [],
    },
    prohibitedGoods: {
      type: [String],
      default: ['Flammables', 'Perishables', 'Illegal items'],
    },
    houseRules: {
      type: String,
      default: '',
    },
    accessHours: {
      type: String,
      default: '',
    },
    minDurationDays: {
      type: Number,
      default: 30,
      min: 1,
    },
    landlordConsent: {
      type: Boolean,
      default: false,
    },
    riskFlags: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    returnsFriendly: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['draft', 'pending', 'published', 'paused', 'rejected', 'archived'],
      default: 'draft',
      index: true,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    trustScore: {
      type: Number,
      min: 0,
      max: 5,
      default: 0,
    },
    trustBreakdown: {
      cleanliness: { type: Number, min: 0, max: 5, default: 0 },
      security: { type: Number, min: 0, max: 5, default: 0 },
      communication: { type: Number, min: 0, max: 5, default: 0 },
      punctuality: { type: Number, min: 0, max: 5, default: 0 },
      reviewCount: { type: Number, min: 0, default: 0 },
    },
    aiAnalyzedAt: {
      type: Date,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

listingSchema.index({ location: '2dsphere' });
listingSchema.index({ title: 'text', address: 'text', area: 'text' });

module.exports = mongoose.model('Listing', listingSchema);
