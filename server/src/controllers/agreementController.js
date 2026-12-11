'use strict';
const crypto = require('crypto');
const Agreement = require('../models/Agreement');
const Booking = require('../models/Booking');
const { generateBilingualAgreement } = require('../services/gemini');
const { notify } = require('../services/notify');

function computeAgreementHash({ bookingId, titleEn, titleBn, contentEn, contentBn, liabilityClause, terminationNoticeDays }) {
  const payload = JSON.stringify({
    bookingId: String(bookingId),
    titleEn: String(titleEn || ''),
    titleBn: String(titleBn || ''),
    contentEn: String(contentEn || ''),
    contentBn: String(contentBn || ''),
    liabilityClause: String(liabilityClause || ''),
    terminationNoticeDays: Number(terminationNoticeDays) || 15,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

async function loadAuthorizedBooking(bookingId, user) {
  const booking = await Booking.findById(bookingId)
    .populate('listing', 'title address area totalArea rent pricingUnit deposit allowedGoods prohibitedGoods accessHours houseRules')
    .populate('owner', 'name email phone businessName')
    .populate('brand', 'name email phone businessName');

  if (!booking) {
    const err = new Error('Booking not found');
    err.status = 404;
    throw err;
  }

  const uid = user._id.toString();
  const isParticipant =
    booking.owner?._id?.toString() === uid ||
    booking.brand?._id?.toString() === uid ||
    user.role === 'admin';

  if (!isParticipant) {
    const err = new Error('Access denied');
    err.status = 403;
    throw err;
  }

  return booking;
}

/**
 * GET /api/agreements/booking/:bookingId — fetch the rental agreement for a booking.
 */
async function getBookingAgreement(req, res) {
  const booking = await loadAuthorizedBooking(req.params.bookingId, req.user);
  const agreement = await Agreement.findOne({ booking: booking._id })
    .populate('listing', 'title address area totalArea rent pricingUnit deposit')
    .populate('owner', 'name email phone businessName')
    .populate('brand', 'name email phone businessName');

  return res.json({
    success: true,
    data: { agreement },
  });
}

/**
 * POST /api/agreements/booking/:bookingId/generate — draft or regenerate bilingual
 * (English / Bangla) rental agreement from live booking terms using Gemini API.
 */
async function generateAgreement(req, res) {
  const booking = await loadAuthorizedBooking(req.params.bookingId, req.user);
  if (['cancelled', 'rejected', 'expired'].includes(booking.status)) {
    return res.status(400).json({
      success: false,
      message: `Cannot generate an agreement for a ${booking.status} booking.`,
    });
  }

  const existing = await Agreement.findOne({ booking: booking._id });
  if (existing?.status === 'executed') {
    return res.status(400).json({
      success: false,
      message: 'This agreement has already been digitally accepted by both parties and is locked.',
    });
  }

  const languageMode = ['en', 'bn', 'both'].includes(req.body?.languageMode)
    ? req.body.languageMode
    : 'both';

  const draft = await generateBilingualAgreement({
    booking,
    listing: booking.listing,
    owner: booking.owner,
    brand: booking.brand,
    languageMode,
    rateKey: `user:${req.user._id}`,
  });

  const documentHash = computeAgreementHash({
    bookingId: booking._id,
    titleEn: draft.titleEn,
    titleBn: draft.titleBn,
    contentEn: draft.contentEn,
    contentBn: draft.contentBn,
    liabilityClause: draft.liabilityClause,
    terminationNoticeDays: draft.terminationNoticeDays,
  });

  const agreement = await Agreement.findOneAndUpdate(
    { booking: booking._id },
    {
      $set: {
        listing: booking.listing._id,
        owner: booking.owner._id,
        brand: booking.brand._id,
        languageMode,
        titleEn: draft.titleEn,
        titleBn: draft.titleBn,
        contentEn: draft.contentEn,
        contentBn: draft.contentBn,
        liabilityClause: draft.liabilityClause,
        terminationNoticeDays: draft.terminationNoticeDays,
        ownerAcceptance: { accepted: false },
        brandAcceptance: { accepted: false },
        status: 'pending_signatures',
        documentHash,
      },
    },
    { upsert: true, new: true }
  )
    .populate('listing', 'title address area totalArea rent pricingUnit deposit')
    .populate('owner', 'name email phone businessName')
    .populate('brand', 'name email phone businessName');

  const uid = req.user._id.toString();
  const recipientId = uid === booking.owner._id.toString() ? booking.brand._id : booking.owner._id;
  await notify({
    userId: recipientId,
    type: 'agreement_ready',
    title: 'Rental agreement ready for review',
    body: `A bilingual rental agreement for ${booking.listing?.title || 'your booking'} was drafted. Review and accept it digitally.`,
    link: `/bookings/${booking._id}?tab=agreement`,
    sendEmail: true,
  });

  return res.status(201).json({
    success: true,
    data: { agreement },
    message: 'Bilingual agreement drafted',
  });
}

/**
 * PATCH /api/agreements/booking/:bookingId — edit agreement clauses before execution.
 * Editing clears previous acceptances so neither party is bound to unreviewed text.
 */
async function updateAgreementDraft(req, res) {
  const booking = await loadAuthorizedBooking(req.params.bookingId, req.user);
  const agreement = await Agreement.findOne({ booking: booking._id });
  if (!agreement) {
    return res.status(404).json({ success: false, message: 'Agreement has not been generated yet.' });
  }
  if (agreement.status === 'executed') {
    return res.status(400).json({
      success: false,
      message: 'Executed agreements cannot be modified after both parties accept.',
    });
  }

  const { titleEn, titleBn, contentEn, contentBn, liabilityClause, terminationNoticeDays } = req.body;
  if (titleEn !== undefined) agreement.titleEn = String(titleEn).trim() || agreement.titleEn;
  if (titleBn !== undefined) agreement.titleBn = String(titleBn).trim() || agreement.titleBn;
  if (contentEn !== undefined) agreement.contentEn = String(contentEn).trim() || agreement.contentEn;
  if (contentBn !== undefined) agreement.contentBn = String(contentBn).trim();
  if (liabilityClause !== undefined) agreement.liabilityClause = String(liabilityClause).trim();
  if (terminationNoticeDays !== undefined) {
    agreement.terminationNoticeDays = Math.max(1, Math.min(180, Number(terminationNoticeDays) || 15));
  }

  agreement.ownerAcceptance = { accepted: false };
  agreement.brandAcceptance = { accepted: false };
  agreement.status = 'pending_signatures';
  agreement.documentHash = computeAgreementHash({
    bookingId: booking._id,
    titleEn: agreement.titleEn,
    titleBn: agreement.titleBn,
    contentEn: agreement.contentEn,
    contentBn: agreement.contentBn,
    liabilityClause: agreement.liabilityClause,
    terminationNoticeDays: agreement.terminationNoticeDays,
  });

  await agreement.save();
  await agreement.populate([
    { path: 'listing', select: 'title address area totalArea rent pricingUnit deposit' },
    { path: 'owner', select: 'name email phone businessName' },
    { path: 'brand', select: 'name email phone businessName' },
  ]);

  return res.json({
    success: true,
    data: { agreement },
    message: 'Agreement updated and signatures reset for re-acceptance',
  });
}

/**
 * PATCH /api/agreements/booking/:bookingId/accept — party digitally signs/accepts.
 */
async function acceptAgreement(req, res) {
  const booking = await loadAuthorizedBooking(req.params.bookingId, req.user);
  const agreement = await Agreement.findOne({ booking: booking._id });
  if (!agreement) {
    return res.status(404).json({ success: false, message: 'Generate the agreement before accepting.' });
  }

  const uid = req.user._id.toString();
  const isOwner = booking.owner._id.toString() === uid;
  const isBrand = booking.brand._id.toString() === uid;
  if (!isOwner && !isBrand) {
    return res.status(403).json({
      success: false,
      message: 'Only the booking owner or brand can digitally accept this agreement.',
    });
  }

  const stamp = {
    accepted: true,
    by: req.user._id,
    name: req.user.name,
    at: new Date(),
  };

  if (isOwner) {
    agreement.ownerAcceptance = stamp;
  } else {
    agreement.brandAcceptance = stamp;
  }

  const bothAccepted = Boolean(agreement.ownerAcceptance?.accepted && agreement.brandAcceptance?.accepted);
  agreement.status = bothAccepted ? 'executed' : 'pending_signatures';
  await agreement.save();

  await agreement.populate([
    { path: 'listing', select: 'title address area totalArea rent pricingUnit deposit' },
    { path: 'owner', select: 'name email phone businessName' },
    { path: 'brand', select: 'name email phone businessName' },
  ]);

  const counterpartyId = isOwner ? booking.brand._id : booking.owner._id;
  await notify({
    userId: counterpartyId,
    type: 'agreement_signed',
    title: bothAccepted ? 'Rental agreement fully executed' : 'Counterparty signed the agreement',
    body: bothAccepted
      ? `Both parties have digitally accepted the rental agreement for ${booking.listing?.title || 'your booking'}. You can now print/export the PDF.`
      : `${req.user.name} accepted the rental agreement for ${booking.listing?.title || 'your booking'}. Please review and accept to finalize.`,
    link: `/bookings/${booking._id}?tab=agreement`,
    sendEmail: true,
  });

  if (bothAccepted) {
    await notify({
      userId: req.user._id,
      type: 'agreement_signed',
      title: 'Rental agreement executed',
      body: `Both signatures are recorded for ${booking.listing?.title || 'your booking'}. Printable PDF is ready.`,
      link: `/bookings/${booking._id}/agreement/print`,
      sendEmail: false,
    });
  }

  return res.json({
    success: true,
    data: { agreement },
    message: bothAccepted ? 'Agreement digitally executed by both parties' : 'Your acceptance was recorded',
  });
}

module.exports = {
  getBookingAgreement,
  generateAgreement,
  updateAgreementDraft,
  acceptAgreement,
};
