'use strict';
const jwt = require('jsonwebtoken');
const Listing = require('../models/Listing');
const Booking = require('../models/Booking');
const { JWT_SECRET } = require('../config/env');
const { uploadImage, deleteImage } = require('../services/cloudinary');
const { checkSavedSearchAlerts } = require('../services/savedSearchAlerts');

const MANDATORY_PROHIBITED = ['Flammables', 'Perishables', 'Illegal items'];
const MAX_PHOTOS = 8;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_RISK_TYPES = new Set(['dampness', 'waterlogging', 'ventilation', 'security', 'other']);
const ALLOWED_RISK_SEVERITY = new Set(['low', 'medium', 'high']);

function sanitizeRiskFlags(rawFlags = []) {
  if (!Array.isArray(rawFlags)) return [];
  return rawFlags
    .map((item) => {
      if (typeof item === 'string') {
        const note = item.trim();
        return note ? { type: 'other', severity: 'low', note } : null;
      }
      if (!item || typeof item !== 'object') return null;
      const note = String(item.note || '').trim().slice(0, 200);
      if (!note) return null;
      return {
        type: ALLOWED_RISK_TYPES.has(String(item.type).toLowerCase())
          ? String(item.type).toLowerCase()
          : 'other',
        severity: ALLOWED_RISK_SEVERITY.has(String(item.severity).toLowerCase())
          ? String(item.severity).toLowerCase()
          : 'low',
        note,
        acknowledgedByOwner: Boolean(item.acknowledgedByOwner ?? true),
      };
    })
    .filter(Boolean)
    .slice(0, 12);
}

/**
 * Ensures mandatory prohibited goods are always present and cannot be removed.
 */
function mergeProhibitedGoods(input = []) {
  const list = Array.isArray(input) ? input.map((s) => String(s).trim()).filter(Boolean) : [];
  const lower = new Set(list.map((s) => s.toLowerCase()));
  const merged = [...list];
  for (const requiredItem of MANDATORY_PROHIBITED) {
    if (!lower.has(requiredItem.toLowerCase())) {
      merged.unshift(requiredItem);
    }
  }
  return merged;
}

/**
 * Validates a base64 image data URI (jpg/png/webp, <= 5 MB) and uploads its
 * decoded Buffer to Cloudinary.
 */
async function uploadDataUrlToCloudinary(dataUrl) {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(String(dataUrl || ''));
  if (!match) {
    const err = new Error('Only JPG, PNG, and WebP images are allowed');
    err.status = 400;
    throw err;
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) {
    const err = new Error('Each image must be 5 MB or smaller');
    err.status = 400;
    throw err;
  }

  return uploadImage(buffer, { folder: 'zipcrib/listings' });
}

/**
 * Normalizes existing { url, publicId } photos plus any new data URLs,
 * enforcing the 8-photo cap.
 */
async function resolveListingPhotos(existingPhotos = [], newPhotoDataUrls = []) {
  const existing = Array.isArray(existingPhotos)
    ? existingPhotos
        .filter((p) => p && typeof p.url === 'string' && p.url.trim())
        .map((p) => ({ url: p.url.trim(), publicId: String(p.publicId || '') }))
    : [];

  const incoming = Array.isArray(newPhotoDataUrls) ? newPhotoDataUrls.filter(Boolean) : [];

  if (existing.length + incoming.length > MAX_PHOTOS) {
    const err = new Error(`A listing can have at most ${MAX_PHOTOS} photos`);
    err.status = 400;
    throw err;
  }

  const uploaded = [];
  for (const dataUrl of incoming) {
    uploaded.push(await uploadDataUrlToCloudinary(dataUrl));
  }

  return [...existing, ...uploaded];
}

/**
 * POST /api/listings/photos — upload a single photo to Cloudinary (Owner only).
 */
async function uploadListingPhoto(req, res) {
  const { imageDataUrl } = req.body;
  const uploaded = await uploadDataUrlToCloudinary(imageDataUrl);
  return res.status(201).json({
    success: true,
    data: uploaded,
  });
}

/**
 * GET /api/listings/mine — list spaces owned by the logged-in owner.
 */
async function getMyListings(req, res) {
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '12', 10)));
  const skip = (page - 1) * limit;

  const filter = { owner: req.user._id };
  const [items, total] = await Promise.all([
    Listing.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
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
 * GET /api/listings/:id — public for published listings; owner/admin can also
 * inspect unpublished drafts or paused spaces.
 */
async function getListingById(req, res) {
  const listing = await Listing.findById(req.params.id).populate(
    'owner',
    'name avatarUrl trustScore phone createdAt'
  );

  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  if (listing.status !== 'published') {
    let authorized = false;
    const token = req.cookies?.token;
    if (token) {
      try {
        const payload = jwt.verify(token, JWT_SECRET);
        if (
          payload.role === 'admin' ||
          listing.owner?._id?.toString() === payload.sub
        ) {
          authorized = true;
        }
      } catch {
        authorized = false;
      }
    }
    if (!authorized) {
      return res.status(404).json({ success: false, message: 'Listing not found' });
    }
  }

  return res.json({
    success: true,
    data: { listing },
  });
}

function validatePublishRequirements({ title, consent, photos }) {
  if (String(title || '').trim().length < 8) {
    return 'Please provide a descriptive listing title (at least 8 characters) before publishing';
  }
  if (!consent) {
    return 'You must confirm landlord consent before submitting or publishing';
  }
  if (!Array.isArray(photos) || photos.length < 1) {
    return 'At least one photo is required before submitting or publishing';
  }
  return null;
}

/**
 * POST /api/listings — create a new listing (Owner only).
 */
async function createListing(req, res) {
  const {
    title,
    description = {},
    address,
    area,
    lat,
    lng,
    totalArea,
    availableArea,
    pricingUnit = 'per_month',
    rent,
    deposit = 0,
    photos = [],
    newPhotos = [],
    allowedGoods = [],
    prohibitedGoods = [],
    houseRules = '',
    accessHours = '',
    minDurationDays = 30,
    returnsFriendly = false,
    landlordConsent = false,
    riskFlags = [],
    aiAnalyzedAt,
    status = 'draft',
  } = req.body;

  const totalNum = Number(totalArea);
  const availNum = availableArea !== undefined && availableArea !== '' ? Number(availableArea) : totalNum;
  if (availNum > totalNum) {
    return res.status(400).json({
      success: false,
      message: 'Available area cannot exceed total area',
    });
  }

  const resolvedPhotos = await resolveListingPhotos(photos, newPhotos);
  const targetStatus = ['draft', 'pending', 'published'].includes(status) ? status : 'draft';

  if (targetStatus !== 'draft') {
    const publishError = validatePublishRequirements({
      title,
      consent: landlordConsent,
      photos: resolvedPhotos,
    });
    if (publishError) {
      return res.status(400).json({ success: false, message: publishError });
    }
  }

  const latNum = Number(lat);
  const lngNum = Number(lng);
  const coordinates =
    Number.isFinite(latNum) && Number.isFinite(lngNum)
      ? [lngNum, latNum]
      : [90.4125, 23.8103];

  const listing = await Listing.create({
    owner: req.user._id,
    title: title.trim(),
    description: {
      en: String(description.en || '').trim(),
      bn: String(description.bn || '').trim(),
    },
    address: address.trim(),
    area: area.trim(),
    location: { type: 'Point', coordinates },
    totalArea: totalNum,
    availableArea: availNum,
    pricingUnit,
    rent: Number(rent),
    deposit: Number(deposit) || 0,
    photos: resolvedPhotos,
    allowedGoods: Array.isArray(allowedGoods)
      ? allowedGoods.map((g) => String(g).trim()).filter(Boolean)
      : [],
    prohibitedGoods: mergeProhibitedGoods(prohibitedGoods),
    houseRules: String(houseRules || '').trim(),
    accessHours: String(accessHours || '').trim(),
    minDurationDays: Math.max(1, Number(minDurationDays) || 30),
    returnsFriendly: Boolean(returnsFriendly),
    landlordConsent: Boolean(landlordConsent),
    riskFlags: sanitizeRiskFlags(riskFlags),
    ...(aiAnalyzedAt ? { aiAnalyzedAt: new Date(aiAnalyzedAt) } : {}),
    status: targetStatus,
  });

  if (targetStatus === 'published') {
    checkSavedSearchAlerts(listing).catch((err) =>
      console.warn('SavedSearch alert check failed:', err.message)
    );
  }

  return res.status(201).json({
    success: true,
    data: { listing },
    message:
      targetStatus === 'draft'
        ? 'Listing saved as draft'
        : targetStatus === 'pending'
        ? 'Listing submitted for review'
        : 'Listing published',
  });
}

/**
 * PUT /api/listings/:id — update an owner's own listing.
 */
async function updateListing(req, res) {
  const listing = await Listing.findById(req.params.id);
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  if (listing.owner.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only edit your own listings',
    });
  }

  const {
    title,
    description,
    address,
    area,
    lat,
    lng,
    totalArea,
    availableArea,
    pricingUnit,
    rent,
    deposit,
    photos,
    newPhotos,
    allowedGoods,
    prohibitedGoods,
    houseRules,
    accessHours,
    minDurationDays,
    returnsFriendly,
    landlordConsent,
    riskFlags,
    aiAnalyzedAt,
    status,
  } = req.body;

  const nextTotal = totalArea !== undefined ? Number(totalArea) : listing.totalArea;
  const nextAvail = availableArea !== undefined ? Number(availableArea) : listing.availableArea;
  if (nextAvail > nextTotal) {
    return res.status(400).json({
      success: false,
      message: 'Available area cannot exceed total area',
    });
  }

  let nextPhotos = listing.photos;
  if (photos !== undefined || (Array.isArray(newPhotos) && newPhotos.length > 0)) {
    nextPhotos = await resolveListingPhotos(
      photos !== undefined ? photos : listing.photos,
      newPhotos || []
    );
  }

  const nextConsent =
    landlordConsent !== undefined ? Boolean(landlordConsent) : listing.landlordConsent;
  const nextStatus =
    status && ['draft', 'pending', 'published', 'paused', 'archived'].includes(status)
      ? status
      : listing.status;

  const nextTitle = title !== undefined ? String(title).trim() : listing.title;
  if (nextStatus === 'pending' || nextStatus === 'published') {
    const publishError = validatePublishRequirements({
      title: nextTitle,
      consent: nextConsent,
      photos: nextPhotos,
    });
    if (publishError) {
      return res.status(400).json({ success: false, message: publishError });
    }
  }

  if (title !== undefined) listing.title = nextTitle;
  if (description !== undefined) {
    listing.description = {
      en: String(description.en ?? listing.description?.en ?? '').trim(),
      bn: String(description.bn ?? listing.description?.bn ?? '').trim(),
    };
  }
  if (address !== undefined) listing.address = address.trim();
  if (area !== undefined) listing.area = area.trim();
  if (lat !== undefined && lng !== undefined) {
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (Number.isFinite(latNum) && Number.isFinite(lngNum)) {
      listing.location = { type: 'Point', coordinates: [lngNum, latNum] };
    }
  }

  listing.totalArea = nextTotal;
  listing.availableArea = nextAvail;
  if (pricingUnit !== undefined) listing.pricingUnit = pricingUnit;
  if (rent !== undefined) listing.rent = Number(rent);
  if (deposit !== undefined) listing.deposit = Number(deposit) || 0;
  listing.photos = nextPhotos;

  if (allowedGoods !== undefined) {
    listing.allowedGoods = Array.isArray(allowedGoods)
      ? allowedGoods.map((g) => String(g).trim()).filter(Boolean)
      : [];
  }
  if (prohibitedGoods !== undefined) {
    listing.prohibitedGoods = mergeProhibitedGoods(prohibitedGoods);
  }
  if (houseRules !== undefined) listing.houseRules = String(houseRules || '').trim();
  if (accessHours !== undefined) listing.accessHours = String(accessHours || '').trim();
  if (minDurationDays !== undefined) {
    listing.minDurationDays = Math.max(1, Number(minDurationDays) || 30);
  }
  if (returnsFriendly !== undefined) listing.returnsFriendly = Boolean(returnsFriendly);
  if (riskFlags !== undefined) listing.riskFlags = sanitizeRiskFlags(riskFlags);
  if (aiAnalyzedAt !== undefined && aiAnalyzedAt) {
    listing.aiAnalyzedAt = new Date(aiAnalyzedAt);
  }
  listing.landlordConsent = nextConsent;
  listing.status = nextStatus;

  // Clear previous rejection reason when owner edits & resubmits
  if (nextStatus === 'pending' || nextStatus === 'published') {
    listing.rejectionReason = '';
  }

  await listing.save();

  if (nextStatus === 'published') {
    checkSavedSearchAlerts(listing).catch((err) =>
      console.warn('SavedSearch alert check failed:', err.message)
    );
  }

  return res.json({
    success: true,
    data: { listing },
    message: 'Listing updated',
  });
}

/**
 * PATCH /api/listings/:id/archive — archive (or pause) an owner's listing.
 */
async function archiveListing(req, res) {
  const listing = await Listing.findById(req.params.id);
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }
  if (listing.owner.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only archive your own listings',
    });
  }

  listing.status = 'archived';
  await listing.save();

  return res.json({
    success: true,
    data: { listing },
    message: 'Listing archived',
  });
}

/**
 * DELETE /api/listings/:id — delete owner's listing if no approved/active bookings exist.
 */
async function deleteListing(req, res) {
  const listing = await Listing.findById(req.params.id);
  if (!listing) {
    return res.status(404).json({ success: false, message: 'Listing not found' });
  }

  if (listing.owner.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'You can only delete your own listings',
    });
  }

  const hasActiveBookings = await Booking.exists({
    listing: listing._id,
    status: { $in: ['approved', 'active'] },
  });

  if (hasActiveBookings) {
    return res.status(409).json({
      success: false,
      message: 'Cannot delete a space with active or approved bookings. Archive it instead.',
    });
  }

  const photosToDelete = listing.photos || [];
  await listing.deleteOne();

  // Best-effort Cloudinary cleanup
  for (const photo of photosToDelete) {
    if (photo.publicId) {
      deleteImage(photo.publicId).catch(() => {});
    }
  }

  return res.json({
    success: true,
    message: 'Listing deleted',
  });
}

module.exports = {
  MANDATORY_PROHIBITED,
  uploadListingPhoto,
  getMyListings,
  getListingById,
  createListing,
  updateListing,
  archiveListing,
  deleteListing,
};
