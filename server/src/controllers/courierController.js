'use strict';
const Courier = require('../models/Courier');
const Listing = require('../models/Listing');
const { geocode, routeMatrix } = require('../services/geo');

/**
 * POST /api/couriers/estimate — computes road distance & travel time via OSRM
 * (cached in MongoDB GeoCache, Haversine fallback) and calculates pickup cost per
 * parcel across admin-maintained courier rate tables.
 */
async function estimateCourierCosts(req, res) {
  const {
    listingId,
    destinationArea = '',
    destinationQuery = '',
    destinationLat,
    destinationLng,
    parcelWeightKg = 1,
    parcelCount = 1,
  } = req.body;

  const listing = await Listing.findById(listingId).select('title area address location status');
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  const [originLng, originLat] = listing.location?.coordinates || [90.4125, 23.8103];
  const origin = { lat: Number(originLat), lng: Number(originLng) };

  let dest = null;
  let resolvedDestinationLabel = destinationArea || destinationQuery || 'Dhaka Destination';

  const dLat = Number(destinationLat);
  const dLng = Number(destinationLng);
  if (
    destinationLat !== undefined &&
    destinationLng !== undefined &&
    destinationLat !== '' &&
    destinationLng !== '' &&
    Number.isFinite(dLat) &&
    Number.isFinite(dLng)
  ) {
    dest = { lat: dLat, lng: dLng };
  } else {
    const searchText = String(destinationQuery || destinationArea || '').trim();
    if (!searchText) {
      return res.status(400).json({
        success: false,
        message: 'Provide a destination area, hub address, or coordinates',
      });
    }
    const geoMatches = await geocode(searchText.includes('Dhaka') ? searchText : `${searchText}, Dhaka`);
    if (geoMatches.length > 0) {
      dest = { lat: geoMatches[0].lat, lng: geoMatches[0].lng };
      resolvedDestinationLabel = geoMatches[0].displayName || searchText;
    } else {
      return res.status(404).json({
        success: false,
        message: `Could not locate "${searchText}" in Bangladesh. Try a neighborhood like Mirpur, Banani, Uttara, or Motijheel.`,
      });
    }
  }

  const [matrixEntry] = await routeMatrix(origin, [dest]);
  const distanceKm = matrixEntry?.distanceKm ?? 0;
  const durationMin = matrixEntry?.durationMin ?? 0;

  const weight = Math.max(0.2, Number(parcelWeightKg) || 1);
  const count = Math.max(1, Math.round(Number(parcelCount) || 1));
  const extraKg = Math.max(0, Math.ceil(weight) - 1);

  const couriers = await Courier.find({ isActive: true }).sort({ baseFee: 1, name: 1 }).lean();

  const areaLower = String(listing.area || '').toLowerCase();
  const destLower = String(destinationArea || destinationQuery || '').toLowerCase();

  const quotes = couriers.map((courier) => {
    const served = (courier.areasServed || []).map((a) => a.toLowerCase());
    const coversOrigin = served.some((a) => areaLower.includes(a) || a.includes(areaLower));
    const coversDest =
      !destLower || served.some((a) => destLower.includes(a) || a.includes(destLower));
    const isCovered = coversOrigin && (coversDest || served.length > 0);

    const distanceSurcharge = distanceKm > 8 ? Math.round((distanceKm - 8) * 3) : 0;
    const perParcelCost = Math.round(
      (courier.baseFee || 60) +
        extraKg * (courier.perKgRate || 15) +
        (courier.perZoneRate || 0) +
        distanceSurcharge
    );

    return {
      _id: courier._id,
      name: courier.name,
      areasServed: courier.areasServed,
      coversOrigin,
      coversDest,
      isCovered,
      baseFee: courier.baseFee,
      perKgRate: courier.perKgRate,
      perZoneRate: courier.perZoneRate || 0,
      distanceSurcharge,
      perParcelCost,
      batchTotalCost: perParcelCost * count,
    };
  });

  return res.json({
    success: true,
    data: {
      listing: {
        _id: listing._id,
        title: listing.title,
        area: listing.area,
        lat: origin.lat,
        lng: origin.lng,
      },
      destination: {
        label: resolvedDestinationLabel,
        lat: dest.lat,
        lng: dest.lng,
      },
      route: {
        distanceKm,
        durationMin,
        provider: matrixEntry?.fallback ? 'haversine-fallback' : 'osrm',
      },
      parcelWeightKg: weight,
      parcelCount: count,
      quotes,
    },
  });
}

module.exports = { estimateCourierCosts };
