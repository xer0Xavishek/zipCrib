'use strict';
const mongoose = require('mongoose');

/**
 * User schema — shared contract across all ZipCrib features.
 *
 * Contract fields: name, email, passwordHash, role ('owner'|'brand'|'admin'),
 * phone, avatarUrl, googleId, googleCalendarTokens, trustScore (0-5),
 * notificationPrefs, createdAt.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // Optional so Google OAuth users can sign in before setting a local password.
    passwordHash: {
      type: String,
      select: false,
    },
    role: {
      type: String,
      enum: ['owner', 'brand', 'admin'],
      default: 'brand',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    avatarUrl: {
      type: String,
      default: '',
    },
    avatarPublicId: {
      type: String,
      default: '',
    },
    googleId: {
      type: String,
      sparse: true,
      unique: true,
    },
    googleCalendarTokens: {
      type: mongoose.Schema.Types.Mixed,
      select: false,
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
    notificationPrefs: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    isSuspended: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

userSchema.index({ name: 'text', email: 'text' });

/**
 * Strip sensitive credentials before sending user objects to the client.
 * `hasPassword` lets the Profile page know whether to require currentPassword.
 */
userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone,
    avatarUrl: this.avatarUrl,
    trustScore: this.trustScore,
    trustBreakdown: this.trustBreakdown || {
      cleanliness: 0,
      security: 0,
      communication: 0,
      punctuality: 0,
      reviewCount: 0,
    },
    notificationPrefs: this.notificationPrefs,
    isSuspended: this.isSuspended,
    hasPassword: Boolean(this.passwordHash),
    googleLinked: Boolean(this.googleId),
    calendarConnected: Boolean(this.googleCalendarTokens?.accessToken),
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
