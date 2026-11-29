'use strict';
const crypto = require('crypto');
const Booking = require('../models/Booking');
const InventoryLog = require('../models/InventoryLog');
const ReturnParcel = require('../models/ReturnParcel');
const { uploadImage } = require('../services/cloudinary');
const { notify } = require('../services/notify');

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const RETURN_STATUS_ORDER = ['received', 'condition_checked', 'handed_back'];

async function uploadDataUrl(dataUrl, folder) {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(String(dataUrl || ''));
  if (!match) {
    const err = new Error('Only JPG, PNG, and WebP images are allowed');
    err.status = 400;
    throw err;
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_PHOTO_BYTES) {
    const err = new Error('Each image must be 5 MB or smaller');
    err.status = 400;
    throw err;
  }
  return uploadImage(buffer, { folder });
}

async function assertParticipant(bookingId, userId) {
  const booking = await Booking.findById(bookingId).populate('listing', 'title');
  if (!booking) {
    const err = new Error('Booking not found');
    err.status = 404;
    throw err;
  }

  const uid = userId.toString();
  const isBrand = booking.brand.toString() === uid;
  const isOwner = booking.owner.toString() === uid;
  if (!isBrand && !isOwner) {
    const err = new Error('Only the booking brand and owner can access inventory records');
    err.status = 403;
    throw err;
  }

  return { booking, isBrand, isOwner };
}

/**
 * Compares confirmed check-in vs check-out quantities per SKU and builds the
 * running ledger + difference report.
 */
function buildInventoryLedger(logs = []) {
  const bySku = new Map();

  for (const log of logs) {
    if (!log.confirmedByOwner) continue;
    for (const item of log.items || []) {
      const key = item.sku.trim().toUpperCase();
      if (!bySku.has(key)) {
        bySku.set(key, {
          sku: item.sku.trim(),
          name: item.name,
          checkInQty: 0,
          checkOutQty: 0,
        });
      }
      const entry = bySku.get(key);
      if (log.type === 'check_in') entry.checkInQty += item.quantity;
      if (log.type === 'check_out') entry.checkOutQty += item.quantity;
    }
  }

  return Array.from(bySku.values()).map((row) => {
    const remainingQty = row.checkInQty - row.checkOutQty;
    let status = 'balanced';
    if (remainingQty > 0) status = 'in_storage';
    if (remainingQty < 0) status = 'excess_checkout';

    return {
      ...row,
      remainingQty,
      hasDifference: remainingQty !== 0,
      status,
    };
  });
}

/**
 * POST /api/inventory/photos — upload inventory or return condition photo.
 */
async function uploadInventoryPhoto(req, res) {
  const uploaded = await uploadDataUrl(req.body.imageDataUrl, 'zipcrib/inventory');
  return res.status(201).json({ success: true, data: uploaded });
}

/**
 * GET /api/inventory/booking/:bookingId — logs, returns, and SKU difference ledger.
 */
async function getBookingInventory(req, res) {
  await assertParticipant(req.params.bookingId, req.user._id);

  const [logs, returns] = await Promise.all([
    InventoryLog.find({ booking: req.params.bookingId })
      .populate('createdBy', 'name role')
      .populate('confirmedBy', 'name role')
      .sort({ createdAt: -1 }),
    ReturnParcel.find({ booking: req.params.bookingId })
      .populate('loggedBy', 'name role')
      .sort({ receivedAt: -1 }),
  ]);

  const ledger = buildInventoryLedger(logs);

  return res.json({
    success: true,
    data: { logs, returns, ledger },
  });
}

/**
 * POST /api/inventory/booking/:bookingId/logs — Brand logs check-in or check-out items.
 */
async function createInventoryLog(req, res) {
  const { booking, isBrand } = await assertParticipant(req.params.bookingId, req.user._id);

  if (!isBrand) {
    return res.status(403).json({
      success: false,
      message: 'Only the brand can submit inventory check-in or check-out logs',
    });
  }

  const { type, items } = req.body;
  const cleanedItems = items.map((it) => ({
    sku: String(it.sku || '').trim(),
    name: String(it.name || '').trim(),
    quantity: Number(it.quantity),
    conditionNote: String(it.conditionNote || '').trim(),
    photos: Array.isArray(it.photos)
      ? it.photos
          .filter((p) => p && typeof p.url === 'string' && p.url.trim())
          .map((p) => ({ url: p.url.trim(), publicId: String(p.publicId || '') }))
      : [],
  }));

  const log = await InventoryLog.create({
    booking: booking._id,
    createdBy: req.user._id,
    type,
    items: cleanedItems,
  });

  await notify({
    userId: booking.owner,
    type: 'inventory_logged',
    title: `Inventory ${type === 'check_in' ? 'check-in' : 'check-out'} submitted`,
    body: `${req.user.name} logged ${cleanedItems.length} SKU line(s) for ${booking.listing?.title || 'your space'}. Please confirm handover.`,
    link: `/bookings/${booking._id}`,
    sendEmail: false,
  });

  return res.status(201).json({
    success: true,
    data: { log },
    message: 'Inventory log submitted for owner confirmation',
  });
}

/**
 * PATCH /api/inventory/logs/:logId/confirm — Owner confirms handover (generates QR) or flags mismatch.
 */
async function confirmInventoryLog(req, res) {
  const log = await InventoryLog.findById(req.params.logId);
  if (!log) {
    return res.status(404).json({ success: false, message: 'Inventory log not found' });
  }

  const { booking, isOwner } = await assertParticipant(log.booking, req.user._id);
  if (!isOwner) {
    return res.status(403).json({
      success: false,
      message: 'Only the space owner can confirm or flag inventory handovers',
    });
  }

  const { mismatchFlagged = false, mismatchNote = '' } = req.body;

  if (mismatchFlagged) {
    log.mismatchFlagged = true;
    log.mismatchNote = String(mismatchNote || '').trim();
    log.confirmedByOwner = false;
    await log.save();

    await notify({
      userId: booking.brand,
      type: 'inventory_mismatch',
      title: 'Inventory mismatch flagged',
      body: `The owner flagged a mismatch on your ${log.type.replace('_', '-')} log${log.mismatchNote ? `: ${log.mismatchNote}` : '.'}`,
      link: `/bookings/${booking._id}`,
      sendEmail: true,
    });

    return res.json({
      success: true,
      data: { log },
      message: 'Mismatch flagged and brand notified',
    });
  }

  log.confirmedByOwner = true;
  log.confirmedBy = req.user._id;
  log.confirmedAt = new Date();
  log.mismatchFlagged = false;
  log.mismatchNote = '';
  if (!log.qrToken) {
    log.qrToken = crypto.randomBytes(10).toString('hex');
  }

  await log.save();

  await notify({
    userId: booking.brand,
    type: 'inventory_confirmed',
    title: 'Inventory handover confirmed (QR receipt ready)',
    body: `Owner confirmed your ${log.type.replace('_', '-')} log for ${booking.listing?.title || 'the space'}.`,
    link: `/verify/inventory/${log.qrToken}`,
    sendEmail: false,
  });

  return res.json({
    success: true,
    data: { log },
    message: 'Handover confirmed and QR receipt generated',
  });
}

/**
 * GET /api/inventory/verify/:qrToken — public QR receipt verification endpoint.
 */
async function verifyQrReceipt(req, res) {
  const log = await InventoryLog.findOne({
    qrToken: req.params.qrToken,
    confirmedByOwner: true,
  })
    .populate('createdBy', 'name')
    .populate('confirmedBy', 'name')
    .populate({
      path: 'booking',
      select: 'startDate endDate areaRequested status listing',
      populate: { path: 'listing', select: 'title area address' },
    });

  if (!log) {
    return res.status(404).json({
      success: false,
      message: 'QR receipt not found or not confirmed',
    });
  }

  return res.json({
    success: true,
    data: { receipt: log },
  });
}

/**
 * POST /api/inventory/booking/:bookingId/returns — log a failed-delivery return parcel.
 */
async function createReturnParcel(req, res) {
  const { booking, isBrand } = await assertParticipant(req.params.bookingId, req.user._id);
  const { courier, trackingNumber, orderReference = '', notes = '', conditionPhotos = [] } = req.body;

  const parcel = await ReturnParcel.create({
    booking: booking._id,
    loggedBy: req.user._id,
    courier: courier.trim(),
    trackingNumber: trackingNumber.trim(),
    orderReference: String(orderReference || '').trim(),
    notes: String(notes || '').trim(),
    conditionPhotos: Array.isArray(conditionPhotos)
      ? conditionPhotos
          .filter((p) => p && typeof p.url === 'string' && p.url.trim())
          .map((p) => ({ url: p.url.trim(), publicId: String(p.publicId || '') }))
      : [],
    status: 'received',
    receivedAt: new Date(),
  });

  const targetUser = isBrand ? booking.owner : booking.brand;
  await notify({
    userId: targetUser,
    type: 'return_logged',
    title: 'Return parcel received',
    body: `${courier.trim()} parcel (${trackingNumber.trim()}) logged for ${booking.listing?.title || 'your booking'}.`,
    link: `/bookings/${booking._id}`,
    sendEmail: false,
  });

  return res.status(201).json({
    success: true,
    data: { parcel },
    message: 'Return parcel logged',
  });
}

/**
 * PATCH /api/inventory/returns/:parcelId/status — advance parcel status stepper.
 */
async function updateReturnStatus(req, res) {
  const parcel = await ReturnParcel.findById(req.params.parcelId);
  if (!parcel) {
    return res.status(404).json({ success: false, message: 'Return parcel not found' });
  }

  const { booking, isBrand } = await assertParticipant(parcel.booking, req.user._id);
  const { status, notes, brandConfirmedHandover } = req.body;

  const currentIdx = RETURN_STATUS_ORDER.indexOf(parcel.status);
  const nextIdx = RETURN_STATUS_ORDER.indexOf(status);

  if (nextIdx === -1 || nextIdx < currentIdx) {
    return res.status(400).json({
      success: false,
      message: `Cannot move return parcel from '${parcel.status}' to '${status}'`,
    });
  }

  parcel.status = status;
  if (notes !== undefined) parcel.notes = String(notes).trim();
  if (status === 'condition_checked' && !parcel.conditionCheckedAt) {
    parcel.conditionCheckedAt = new Date();
  }
  if (status === 'handed_back') {
    if (!parcel.handedBackAt) parcel.handedBackAt = new Date();
    if (brandConfirmedHandover !== undefined) {
      parcel.brandConfirmedHandover = Boolean(brandConfirmedHandover);
    } else if (isBrand) {
      parcel.brandConfirmedHandover = true;
    }
  }

  await parcel.save();

  const targetUser = isBrand ? booking.owner : booking.brand;
  await notify({
    userId: targetUser,
    type: 'return_updated',
    title: `Return parcel ${status.replace('_', ' ')}`,
    body: `Parcel ${parcel.trackingNumber} (${parcel.courier}) is now ${status.replace('_', ' ')}.`,
    link: `/bookings/${booking._id}`,
    sendEmail: false,
  });

  return res.json({
    success: true,
    data: { parcel },
    message: `Return parcel marked as ${status.replace('_', ' ')}`,
  });
}

module.exports = {
  uploadInventoryPhoto,
  getBookingInventory,
  createInventoryLog,
  confirmInventoryLog,
  verifyQrReceipt,
  createReturnParcel,
  updateReturnStatus,
};
