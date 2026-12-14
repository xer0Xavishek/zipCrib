'use strict';
const Listing = require('../models/Listing');
const Wishlist = require('../models/Wishlist');
const { haversineKm } = require('../services/geo');

/**
 * GET /api/wishlist — list authenticated user's saved listings.
 */
async function listWishlist(req, res) {
  const rows = await Wishlist.find({ user: req.user._id })
    .populate({
      path: 'listing',
      populate: { path: 'owner', select: 'name trustScore' },
    })
    .sort({ createdAt: -1 });

  const items = rows.filter((r) => r.listing && r.listing.status === 'published');
  return res.json({
    success: true,
    data: {
      items,
      listingIds: items.map((r) => r.listing._id.toString()),
    },
  });
}

/**
 * POST /api/wishlist/:listingId — add or toggle a listing in user's wishlist.
 */
async function toggleWishlist(req, res) {
  const { listingId } = req.params;
  const listing = await Listing.findById(listingId).select('status title');
  if (!listing || listing.status !== 'published') {
    return res.status(404).json({ success: false, message: 'Published listing not found' });
  }

  const existing = await Wishlist.findOne({ user: req.user._id, listing: listing._id });
  if (existing) {
    await existing.deleteOne();
    return res.json({ success: true, data: { saved: false }, message: 'Removed from wishlist' });
  }

  await Wishlist.create({ user: req.user._id, listing: listing._id });
  return res.status(201).json({ success: true, data: { saved: true }, message: 'Saved to wishlist' });
}

/**
 * DELETE /api/wishlist/:listingId — remove listing from wishlist.
 */
async function removeWishlist(req, res) {
  await Wishlist.deleteOne({ user: req.user._id, listing: req.params.listingId });
  return res.json({ success: true, data: { saved: false }, message: 'Removed from wishlist' });
}

/**
 * GET /api/wishlist/compare?ids=id1,id2,id3&lat=...&lng=...
 * Side-by-side comparison of up to 3 listings (price, size, distance, Trust Score, features).
 */
async function compareListings(req, res) {
  const rawIds = String(req.query.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);

  if (rawIds.length === 0) {
    return res.status(400).json({ success: false, message: 'Select 1 to 3 listings to compare' });
  }

  const listings = await Listing.find({ _id: { $in: rawIds }, status: 'published' })
    .populate('owner', 'name trustScore')
    .lean();

  const refLat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
  const refLng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
  const hasRef = Number.isFinite(refLat) && Number.isFinite(refLng);

  const items = listings.map((l) => {
    const [lng, lat] = l.location?.coordinates || [90.4125, 23.8103];
    const distanceKm = hasRef ? haversineKm(refLat, refLng, lat, lng) : null;
    return {
      ...l,
      distanceKm,
    };
  });

  return res.json({ success: true, data: { items } });
}

module.exports = {
  listWishlist,
  toggleWishlist,
  removeWishlist,
  compareListings,
};
