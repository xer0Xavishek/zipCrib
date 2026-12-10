'use strict';
const SavedSearch = require('../models/SavedSearch');

/**
 * GET /api/saved-searches — list user's saved searches.
 */
async function listSavedSearches(req, res) {
  const items = await SavedSearch.find({ user: req.user._id }).sort({ createdAt: -1 });
  return res.json({ success: true, data: { items } });
}

/**
 * POST /api/saved-searches — create a new saved search alert.
 */
async function createSavedSearch(req, res) {
  const { name, filters = {}, alertsEnabled = true } = req.body;

  const numOrNull = (val) =>
    val === '' || val === null || val === undefined ? null : Number(val);

  const doc = await SavedSearch.create({
    user: req.user._id,
    name: String(name).trim(),
    filters: {
      area: String(filters.area || '').trim(),
      minPrice: numOrNull(filters.minPrice),
      maxPrice: numOrNull(filters.maxPrice),
      minSize: numOrNull(filters.minSize),
      goods: String(filters.goods || '').trim(),
      returnsFriendly: Boolean(filters.returnsFriendly),
      pricingUnit: String(filters.pricingUnit || '').trim(),
    },
    alertsEnabled: Boolean(alertsEnabled),
  });

  return res.status(201).json({
    success: true,
    data: { savedSearch: doc },
    message: 'Search saved — alerts active when matching spaces publish',
  });
}

/**
 * PATCH /api/saved-searches/:id — toggle alerts or rename saved search.
 */
async function updateSavedSearch(req, res) {
  const doc = await SavedSearch.findById(req.params.id);
  if (!doc) {
    return res.status(404).json({ success: false, message: 'Saved search not found' });
  }
  if (doc.user.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }

  if (typeof req.body.alertsEnabled === 'boolean') {
    doc.alertsEnabled = req.body.alertsEnabled;
  }
  if (typeof req.body.name === 'string' && req.body.name.trim()) {
    doc.name = req.body.name.trim();
  }
  await doc.save();

  return res.json({ success: true, data: { savedSearch: doc }, message: 'Saved search updated' });
}

/**
 * DELETE /api/saved-searches/:id
 */
async function deleteSavedSearch(req, res) {
  const doc = await SavedSearch.findById(req.params.id);
  if (!doc) {
    return res.status(404).json({ success: false, message: 'Saved search not found' });
  }
  if (doc.user.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  await doc.deleteOne();
  return res.json({ success: true, message: 'Saved search removed' });
}

module.exports = {
  listSavedSearches,
  createSavedSearch,
  updateSavedSearch,
  deleteSavedSearch,
};
