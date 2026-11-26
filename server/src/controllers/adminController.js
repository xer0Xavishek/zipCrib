'use strict';
const User = require('../models/User');
const Listing = require('../models/Listing');

function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const limit = Math.min(50, Math.max(1, parseInt(query.limit || '12', 10)));
  return { page, limit, skip: (page - 1) * limit };
}

/**
 * GET /api/admin/users — paginated list with search, role, and status filters.
 */
async function listUsers(req, res) {
  const { search = '', role = '', status = '' } = req.query;
  const { page, limit, skip } = parsePagination(req.query);

  const filter = {};
  if (role && ['owner', 'brand', 'admin'].includes(role)) {
    filter.role = role;
  }
  if (status === 'suspended') filter.isSuspended = true;
  if (status === 'active') filter.isSuspended = false;

  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: {
      items: users.map((u) => u.toSafeObject()),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * PATCH /api/admin/users/:id/status — suspend or reactivate a user account.
 */
async function updateUserStatus(req, res) {
  const { id } = req.params;
  const { isSuspended } = req.body;

  if (id === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'You cannot suspend your own admin account',
    });
  }

  const user = await User.findById(id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  user.isSuspended = Boolean(isSuspended);
  await user.save();

  return res.json({
    success: true,
    data: { user: user.toSafeObject() },
    message: user.isSuspended ? 'User suspended' : 'User reactivated',
  });
}

/**
 * GET /api/admin/listings — paginated listing moderation queue.
 */
async function listListings(req, res) {
  const { search = '', status = '', area = '' } = req.query;
  const { page, limit, skip } = parsePagination(req.query);

  const filter = {};
  if (status && ['draft', 'pending', 'published', 'paused', 'rejected', 'archived'].includes(status)) {
    filter.status = status;
  }
  if (area.trim()) {
    filter.area = new RegExp(area.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { address: regex }, { area: regex }];
  }

  const [items, total] = await Promise.all([
    Listing.find(filter)
      .populate('owner', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Listing.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * PATCH /api/admin/listings/:id/status — approve (published), reject, or pause listing.
 */
async function updateListingStatus(req, res) {
  const { id } = req.params;
  const { status, rejectionReason = '' } = req.body;

  const listing = await Listing.findById(id).populate('owner', 'name email phone');
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  listing.status = status;
  listing.rejectionReason = status === 'rejected' ? rejectionReason.trim() : '';
  await listing.save();

  return res.json({
    success: true,
    data: { listing },
    message: `Listing marked as ${status}`,
  });
}

module.exports = {
  listUsers,
  updateUserStatus,
  listListings,
  updateListingStatus,
};
