'use strict';
const Listing = require('../models/Listing');
const Booking = require('../models/Booking');

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * GET /api/listings/search
 * Supports geospatial ($geoNear), text/area, price, size, goods, returnsFriendly,
 * pricingUnit, category chips, optional date-window capacity check, sort, and pagination.
 */
async function searchListings(req, res) {
  const {
    q = '',
    area = '',
    lat,
    lng,
    radiusKm = '10',
    minPrice,
    maxPrice,
    minSize,
    maxSize,
    minSqFt,
    goods = '',
    returnsFriendly,
    pricingUnit = '',
    category = '',
    startDate,
    endDate,
    sort = 'newest',
  } = req.query;

  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(30, Math.max(1, parseInt(req.query.limit || '12', 10)));
  const skip = (page - 1) * limit;

  const match = { status: 'published' };
  const andConditions = [];

  if (area.trim()) {
    andConditions.push({ area: new RegExp(escapeRegex(area.trim()), 'i') });
  }

  if (q.trim()) {
    const qRegex = new RegExp(escapeRegex(q.trim()), 'i');
    andConditions.push({
      $or: [
        { title: qRegex },
        { address: qRegex },
        { area: qRegex },
        { 'description.en': qRegex },
        { allowedGoods: qRegex },
      ],
    });
  }

  // Price filter (BDT)
  const rentFilter = {};
  if (minPrice !== undefined && minPrice !== '') rentFilter.$gte = Number(minPrice);
  if (maxPrice !== undefined && maxPrice !== '') rentFilter.$lte = Number(maxPrice);
  if (Object.keys(rentFilter).length > 0) match.rent = rentFilter;

  // Size filter (sq ft on availableArea)
  const minAreaVal = minSize !== undefined && minSize !== '' ? minSize : minSqFt;
  const sizeFilter = {};
  if (minAreaVal !== undefined && minAreaVal !== '') sizeFilter.$gte = Number(minAreaVal);
  if (maxSize !== undefined && maxSize !== '') sizeFilter.$lte = Number(maxSize);
  if (Object.keys(sizeFilter).length > 0) match.availableArea = sizeFilter;

  if (pricingUnit && ['per_shelf', 'per_sqft', 'per_day', 'per_month'].includes(pricingUnit)) {
    match.pricingUnit = pricingUnit;
  }

  if (returnsFriendly === 'true' || category === 'returns-friendly') {
    match.returnsFriendly = true;
  }

  if (goods.trim()) {
    match.allowedGoods = new RegExp(escapeRegex(goods.trim()), 'i');
  }

  // Category chip mapping from landing page
  if (category === 'apparel-friendly') {
    andConditions.push({
      $or: [
        { allowedGoods: /apparel|cloth|fashion|garment/i },
        { title: /apparel|cloth|garment/i },
      ],
    });
  } else if (category === 'garage') {
    andConditions.push({
      $or: [{ title: /garage/i }, { 'description.en': /garage/i }],
    });
  } else if (category === 'near-courier-hub') {
    andConditions.push({
      $or: [{ title: /courier|hub/i }, { 'description.en': /courier|hub|steadfast|redx|pathao/i }],
    });
  } else if (category === 'dry-flood-safe') {
    andConditions.push({
      $or: [{ title: /dry|flood/i }, { 'description.en': /dry|flood|elevated/i }],
    });
  }

  if (andConditions.length > 0) {
    match.$and = andConditions;
  }

  const latNum = Number(lat);
  const lngNum = Number(lng);
  const useGeo =
    lat !== undefined &&
    lng !== undefined &&
    lat !== '' &&
    lng !== '' &&
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum);

  const sortMap = {
    newest: { createdAt: -1 },
    price_asc: { rent: 1, createdAt: -1 },
    price_desc: { rent: -1, createdAt: -1 },
    rating: { trustScore: -1, createdAt: -1 },
    distance: useGeo ? { distanceMeters: 1 } : { createdAt: -1 },
  };
  const sortStage = sortMap[sort] || sortMap.newest;

  let items = [];
  let total = 0;

  if (useGeo) {
    const radiusMeters = Math.min(100, Math.max(0.5, Number(radiusKm) || 10)) * 1000;
    const pipeline = [
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [lngNum, latNum] },
          distanceField: 'distanceMeters',
          maxDistance: radiusMeters,
          spherical: true,
          query: match,
        },
      },
      { $sort: sortStage },
      {
        $facet: {
          metadata: [{ $count: 'total' }],
          data: [
            { $skip: skip },
            { $limit: limit },
            {
              $lookup: {
                from: 'users',
                localField: 'owner',
                foreignField: '_id',
                as: 'ownerDoc',
              },
            },
            {
              $addFields: {
                owner: {
                  $let: {
                    vars: { o: { $arrayElemAt: ['$ownerDoc', 0] } },
                    in: {
                      _id: '$$o._id',
                      name: '$$o.name',
                      trustScore: '$$o.trustScore',
                    },
                  },
                },
                distanceKm: { $round: [{ $divide: ['$distanceMeters', 1000] }, 2] },
              },
            },
            { $project: { ownerDoc: 0 } },
          ],
        },
      },
    ];

    const [facet] = await Listing.aggregate(pipeline);
    items = facet?.data || [];
    total = facet?.metadata?.[0]?.total || 0;
  } else {
    const [docs, count] = await Promise.all([
      Listing.find(match)
        .populate('owner', 'name trustScore')
        .sort(sortStage)
        .skip(skip)
        .limit(limit)
        .lean(),
      Listing.countDocuments(match),
    ]);
    items = docs;
    total = count;
  }

  // Optional date-window capacity filter when startDate & endDate are given
  if (startDate && endDate && items.length > 0) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end > start) {
      const listingIds = items.map((i) => i._id);
      const overlapping = await Booking.aggregate([
        {
          $match: {
            listing: { $in: listingIds },
            status: { $in: ['approved', 'active'] },
            startDate: { $lt: end },
            endDate: { $gt: start },
          },
        },
        {
          $group: {
            _id: '$listing',
            bookedArea: { $sum: '$areaRequested' },
          },
        },
      ]);

      const bookedByListing = new Map(
        overlapping.map((o) => [o._id.toString(), o.bookedArea])
      );
      const needed = Math.max(1, Number(minAreaVal) || 1);

      items = items.filter((item) => {
        const booked = bookedByListing.get(item._id.toString()) || 0;
        const freeForDates = Math.max(0, (item.totalArea || 0) - booked);
        return freeForDates >= needed;
      });
    }
  }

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

module.exports = { searchListings };
