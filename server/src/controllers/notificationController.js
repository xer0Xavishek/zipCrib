'use strict';
const Notification = require('../models/Notification');
const User = require('../models/User');
const { PREF_CATEGORIES, isEmailConfigured, getEmailProvider } = require('../services/notify');

const ALLOWED_MODES = new Set(['both', 'in_app', 'email', 'none']);

function buildMergedPreferences(rawPrefs = {}) {
  const result = {};
  for (const cat of PREF_CATEGORIES) {
    const val = rawPrefs?.[cat.key];
    result[cat.key] = ALLOWED_MODES.has(val) ? val : cat.defaultMode;
  }
  return result;
}

/**
 * GET /api/notifications — list current user's notifications with unread badge count.
 */
async function listNotifications(req, res) {
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '20', 10)));
  const skip = (page - 1) * limit;
  const unreadOnly = req.query.unreadOnly === 'true';

  const filter = { user: req.user._id };
  if (unreadOnly) filter.read = false;

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);

  return res.json({
    success: true,
    data: {
      items,
      unreadCount,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * PATCH /api/notifications/:id/read — mark single notification as read.
 */
async function markRead(req, res) {
  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: { read: true } },
    { new: true }
  );

  if (!item) {
    return res.status(404).json({ success: false, message: 'Notification not found' });
  }

  const unreadCount = await Notification.countDocuments({ user: req.user._id, read: false });

  return res.json({
    success: true,
    data: { notification: item, unreadCount },
  });
}

/**
 * PATCH /api/notifications/read-all — mark all notifications as read for current user.
 */
async function markAllRead(req, res) {
  const result = await Notification.updateMany(
    { user: req.user._id, read: false },
    { $set: { read: true } }
  );

  return res.json({
    success: true,
    data: { modifiedCount: result.modifiedCount || 0, unreadCount: 0 },
    message: 'All notifications marked as read',
  });
}

/**
 * GET /api/notifications/preferences — fetch notification category preferences & email transport status.
 */
async function getPreferences(req, res) {
  const user = await User.findById(req.user._id).select('notificationPrefs email');
  return res.json({
    success: true,
    data: {
      emailConfigured: isEmailConfigured(),
      emailProvider: getEmailProvider(),
      emailAddress: user?.email || req.user.email,
      categories: PREF_CATEGORIES,
      preferences: buildMergedPreferences(user?.notificationPrefs || {}),
    },
  });
}

/**
 * PATCH /api/notifications/preferences — save per-category in-app / email alert modes.
 */
async function updatePreferences(req, res) {
  const incoming = req.body?.preferences || req.body || {};
  const user = await User.findById(req.user._id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const nextPrefs = buildMergedPreferences(user.notificationPrefs || {});
  for (const cat of PREF_CATEGORIES) {
    if (incoming[cat.key] && ALLOWED_MODES.has(incoming[cat.key])) {
      nextPrefs[cat.key] = incoming[cat.key];
    }
  }

  user.notificationPrefs = nextPrefs;
  await user.save();

  return res.json({
    success: true,
    data: {
      categories: PREF_CATEGORIES,
      preferences: nextPrefs,
    },
    message: 'Notification preferences saved',
  });
}

module.exports = {
  listNotifications,
  markRead,
  markAllRead,
  getPreferences,
  updatePreferences,
};
