'use strict';
const Listing = require('../models/Listing');
const SeasonalEvent = require('../models/SeasonalEvent');
const Courier = require('../models/Courier');

/**
 * GET /api/listings
 * Supports ?featured=true&area=...&page=1&limit=12 for the landing page
 * and public listing browsing. Always queries published listings in MongoDB.
 */
async function listPublicListings(req, res) {
  const { featured, area = '' } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(24, Math.max(1, parseInt(req.query.limit || '12', 10)));
  const skip = (page - 1) * limit;

  const filter = { status: 'published' };
  if (area.trim()) {
    filter.area = new RegExp(area.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }

  const sort =
    featured === 'true'
      ? { trustScore: -1, createdAt: -1 }
      : { createdAt: -1 };

  const [items, total] = await Promise.all([
    Listing.find(filter)
      .select('title area address totalArea availableArea pricingUnit rent deposit photos returnsFriendly trustScore createdAt')
      .sort(sort)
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
 * GET /api/listings/estimate-earnings?area=Mirpur&pricingUnit=per_month&sqFt=150
 * Aggregates real published listings in MongoDB for that area and pricing unit.
 * Never returns a fake fallback number when there are zero matching listings.
 */
async function estimateEarnings(req, res) {
  const area = (req.query.area || '').trim();
  const pricingUnit = (req.query.pricingUnit || 'per_month').trim();
  const sqFt = Math.max(1, Number(req.query.sqFt) || 100);

  if (!area) {
    return res.status(400).json({
      success: false,
      message: 'Area is required to estimate earnings',
    });
  }

  const allowedUnits = ['per_shelf', 'per_sqft', 'per_day', 'per_month'];
  if (!allowedUnits.includes(pricingUnit)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid pricingUnit',
    });
  }

  const areaRegex = new RegExp(`^${area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

  const [agg] = await Listing.aggregate([
    {
      $match: {
        status: 'published',
        area: areaRegex,
        pricingUnit,
      },
    },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        avgRent: { $avg: '$rent' },
        avgTotalArea: { $avg: '$totalArea' },
      },
    },
  ]);

  if (!agg || agg.count === 0) {
    return res.json({
      success: true,
      data: {
        count: 0,
        area,
        pricingUnit,
        sqFt,
        avgRent: null,
        estimatedMonthly: null,
      },
      message: `No published listings in ${area} with unit "${pricingUnit}" yet.`,
    });
  }

  const avgRent = Math.round(agg.avgRent);
  let estimatedMonthly = avgRent;

  if (pricingUnit === 'per_sqft') {
    estimatedMonthly = Math.round(agg.avgRent * sqFt);
  } else if (pricingUnit === 'per_day') {
    estimatedMonthly = Math.round(agg.avgRent * 30);
  } else if (pricingUnit === 'per_month' && agg.avgTotalArea > 0) {
    // Scale the area's average monthly rate proportionally to the owner's entered sq ft
    estimatedMonthly = Math.round((agg.avgRent / agg.avgTotalArea) * sqFt);
  }

  return res.json({
    success: true,
    data: {
      count: agg.count,
      area,
      pricingUnit,
      sqFt,
      avgRent,
      estimatedMonthly,
    },
  });
}

/**
 * GET /api/seasonal-events — active events from the seasonalEvents collection.
 */
async function listSeasonalEvents(req, res) {
  const events = await SeasonalEvent.find({ isActive: true }).sort({ startDate: 1 });
  return res.json({
    success: true,
    data: { items: events },
  });
}

/**
 * GET /api/couriers — active courier names from the couriers collection.
 */
async function listCouriers(req, res) {
  const couriers = await Courier.find({ isActive: true })
    .select('name areasServed')
    .sort({ name: 1 });
  return res.json({
    success: true,
    data: { items: couriers },
  });
}

module.exports = {
  listPublicListings,
  estimateEarnings,
  listSeasonalEvents,
  listCouriers,
};
