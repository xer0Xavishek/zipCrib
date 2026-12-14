'use strict';
const mongoose = require('mongoose');

/**
 * Incident schema — booking dispute report with photo evidence, Gemini AI
 * severity/summary/next-steps triage, and Admin resolution audit trail.
 */
const incidentSchema = new mongoose.Schema(
  {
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
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    againstUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    category: {
      type: String,
      enum: ['damage', 'missing_inventory', 'access_denied', 'payment_dispute', 'other'],
      default: 'other',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2500,
    },
    photos: [
      {
        url: { type: String, required: true },
        publicId: { type: String, default: '' },
      },
    ],
    preferredLanguage: {
      type: String,
      enum: ['en', 'bn'],
      default: 'en',
    },
    aiTriage: {
      summaryEn: { type: String, default: '' },
      summaryBn: { type: String, default: '' },
      severity: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical'],
        default: 'medium',
        index: true,
      },
      suggestedSteps: { type: [String], default: [] },
      analyzedAt: { type: Date },
    },
    status: {
      type: String,
      enum: ['open', 'under_review', 'resolved', 'dismissed'],
      default: 'open',
      index: true,
    },
    resolutionNote: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    resolvedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Incident', incidentSchema);
