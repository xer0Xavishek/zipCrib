'use strict';
const SavedSearch = require('../models/SavedSearch');
const { notify } = require('../services/notify');

function matchesListing(filters = {}, listing) {
  if (!listing || listing.status !== 'published') return false;

  if (filters.area && filters.area.trim()) {
    const fArea = filters.area.trim().toLowerCase();
    const lArea = String(listing.area || '').toLowerCase();
    const lAddr = String(listing.address || '').toLowerCase();
    if (!lArea.includes(fArea) && !lAddr.includes(fArea)) return false;
  }

  if (filters.minPrice !== null && filters.minPrice !== undefined && listing.rent < Number(filters.minPrice)) {
    return false;
  }
  if (filters.maxPrice !== null && filters.maxPrice !== undefined && listing.rent > Number(filters.maxPrice)) {
    return false;
  }
  if (filters.minSize !== null && filters.minSize !== undefined && listing.availableArea < Number(filters.minSize)) {
    return false;
  }
  if (filters.returnsFriendly && !listing.returnsFriendly) {
    return false;
  }
  if (filters.pricingUnit && filters.pricingUnit !== listing.pricingUnit) {
    return false;
  }
  if (filters.goods && filters.goods.trim()) {
    const g = filters.goods.trim().toLowerCase();
    const allowed = (listing.allowedGoods || []).some((item) => item.toLowerCase().includes(g));
    if (!allowed) return false;
  }

  return true;
}

/**
 * Evaluates active saved searches whenever a listing becomes `published` and
 * triggers in-app + email notifications for matching brands.
 */
async function checkSavedSearchAlerts(listing) {
  if (!listing || listing.status !== 'published') return 0;

  const ownerId = listing.owner?._id?.toString() || listing.owner?.toString();
  const activeSearches = await SavedSearch.find({ alertsEnabled: true });

  let alertCount = 0;
  for (const saved of activeSearches) {
    if (ownerId && saved.user.toString() === ownerId) continue;
    if (!matchesListing(saved.filters, listing)) continue;

    saved.lastMatchedAt = new Date();
    saved.matchCount = (saved.matchCount || 0) + 1;
    await saved.save();

    await notify({
      userId: saved.user,
      type: 'saved_search_match',
      title: `New match for "${saved.name}"`,
      body: `${listing.title} in ${listing.area} (৳${Number(listing.rent).toLocaleString()}, ${listing.availableArea} sq ft) matches your saved search.`,
      link: `/listings/${listing._id}`,
      sendEmail: true,
    });
    alertCount += 1;
  }

  return alertCount;
}

module.exports = { checkSavedSearchAlerts, matchesListing };
