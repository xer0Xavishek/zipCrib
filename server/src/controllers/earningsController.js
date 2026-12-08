'use strict';
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Invoice = require('../models/Invoice');
const Listing = require('../models/Listing');
const Payment = require('../models/Payment');
const PayoutRequest = require('../models/PayoutRequest');
const SeasonalEvent = require('../models/SeasonalEvent');
const User = require('../models/User');
const { notify } = require('../services/notify');

/**
 * Computes owner net balance from confirmed Payment & paid recurring Invoices
 * minus requested/processing/paid PayoutRequests.
 */
async function computeOwnerBalance(ownerId) {
  const ownerObjId = new mongoose.Types.ObjectId(ownerId);

  const [paymentAgg, invoiceAgg, payoutAgg] = await Promise.all([
    Payment.aggregate([
      {
        $match: {
          owner: ownerObjId,
          status: { $in: ['paid', 'refunded', 'partially_refunded'] },
        },
      },
      {
        $group: {
          _id: null,
          grossRent: { $sum: '$rentAmount' },
          platformFees: { $sum: '$platformFee' },
          heldDeposits: {
            $sum: { $cond: [{ $eq: ['$depositStatus', 'held'] }, '$depositAmount', 0] },
          },
        },
      },
    ]),
    Invoice.aggregate([
      { $match: { owner: ownerObjId, status: 'paid' } },
      {
        $group: {
          _id: null,
          recurringRevenue: { $sum: '$totalAmount' },
        },
      },
    ]),
    PayoutRequest.aggregate([
      { $match: { owner: ownerObjId, status: { $in: ['requested', 'processing', 'paid'] } } },
      {
        $group: {
          _id: '$status',
          total: { $sum: '$amount' },
        },
      },
    ]),
  ]);

  const grossRent = (paymentAgg[0]?.grossRent || 0) + (invoiceAgg[0]?.recurringRevenue || 0);
  const platformFees = paymentAgg[0]?.platformFees || 0;
  const heldDeposits = paymentAgg[0]?.heldDeposits || 0;
  const netEarnings = Math.max(0, grossRent - platformFees);

  let paidOut = 0;
  let pendingPayouts = 0;
  for (const row of payoutAgg) {
    if (row._id === 'paid') paidOut += row.total;
    else pendingPayouts += row.total;
  }

  const availableBalance = Math.max(0, netEarnings - paidOut - pendingPayouts);
  return {
    grossRent,
    platformFees,
    netEarnings,
    heldDeposits,
    paidOut,
    pendingPayouts,
    availableBalance,
  };
}

/**
 * GET /api/earnings/dashboard — Owner analytics, 6-month series, occupancy & payouts.
 */
async function getEarningsDashboard(req, res) {
  const ownerObjId = new mongoose.Types.ObjectId(req.user._id);

  const [summary, listings, activeBookings, monthlyPayments, payouts] = await Promise.all([
    computeOwnerBalance(req.user._id),
    Listing.find({ owner: req.user._id }).select('title area totalArea availableArea rent pricingUnit status'),
    Booking.find({
      owner: req.user._id,
      status: { $in: ['approved', 'active'] },
    }).select('listing areaRequested startDate endDate status'),
    Payment.aggregate([
      {
        $match: {
          owner: ownerObjId,
          status: { $in: ['paid', 'refunded', 'partially_refunded'] },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: { $ifNull: ['$paidAt', '$createdAt'] } },
            month: { $month: { $ifNull: ['$paidAt', '$createdAt'] } },
          },
          rent: { $sum: '$rentAmount' },
          fees: { $sum: '$platformFee' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    PayoutRequest.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(20),
  ]);

  const publishedListings = listings.filter((l) => l.status === 'published');
  const totalCapacitySqFt = publishedListings.reduce((sum, l) => sum + (l.totalArea || 0), 0);
  const occupiedSqFt = activeBookings.reduce((sum, b) => sum + (b.areaRequested || 0), 0);
  const occupancyRate =
    totalCapacitySqFt > 0
      ? Math.min(100, Math.round((occupiedSqFt / totalCapacitySqFt) * 100))
      : 0;

  // Build continuous 6-month chart buckets
  const now = new Date();
  const monthlySeries = [];
  const byYm = new Map(
    monthlyPayments.map((m) => [`${m._id.year}-${String(m._id.month).padStart(2, '0')}`, m])
  );

  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    const row = byYm.get(key);
    monthlySeries.push({
      monthKey: key,
      label,
      earnings: row ? Math.max(0, row.rent - row.fees) : 0,
      bookingsCount: row?.count || 0,
    });
  }

  return res.json({
    success: true,
    data: {
      summary: {
        ...summary,
        occupancyRate,
        totalCapacitySqFt,
        occupiedSqFt,
        publishedCount: publishedListings.length,
        activeBookingsCount: activeBookings.length,
      },
      monthlySeries,
      payouts,
    },
  });
}

/**
 * GET /api/earnings/seasonal-suggestions — combines SeasonalEvent uplift rules
 * with each listing's historical occupancy rate to suggest seasonal pricing updates.
 */
async function getSeasonalSuggestions(req, res) {
  const [events, listings, allBookings] = await Promise.all([
    SeasonalEvent.find({ isActive: true }).sort({ startDate: 1 }).lean(),
    Listing.find({ owner: req.user._id, status: { $in: ['published', 'paused', 'draft'] } })
      .select('title area totalArea rent pricingUnit status')
      .lean(),
    Booking.find({
      owner: req.user._id,
      status: { $in: ['approved', 'active', 'completed'] },
    })
      .select('listing areaRequested status')
      .lean(),
  ]);

  const now = new Date();
  const upcomingEvents = events.filter((ev) => new Date(ev.endDate) >= now);
  const referenceEvents = upcomingEvents.length > 0 ? upcomingEvents : events;

  const primaryEvent = referenceEvents[0] || null;
  const bookedByListing = new Map();
  for (const b of allBookings) {
    const k = b.listing.toString();
    bookedByListing.set(k, (bookedByListing.get(k) || 0) + (b.areaRequested || 0));
  }

  const suggestions = listings.map((listing) => {
    const historicalBooked = bookedByListing.get(listing._id.toString()) || 0;
    const pastOccupancyPct =
      listing.totalArea > 0
        ? Math.min(100, Math.round((historicalBooked / listing.totalArea) * 100))
        : 0;

    if (!primaryEvent) {
      return {
        listingId: listing._id,
        title: listing.title,
        area: listing.area,
        pricingUnit: listing.pricingUnit,
        currentRent: listing.rent,
        pastOccupancyPct,
        eventName: null,
        recommendedUpliftPercent: 0,
        suggestedRent: listing.rent,
        rationale: 'No active seasonal events configured in the seasonal calendar yet.',
      };
    }

    // Scale event uplift based on demonstrated past occupancy demand
    const demandFactor = pastOccupancyPct >= 60 ? 1 : pastOccupancyPct >= 25 ? 0.7 : 0.4;
    const recommendedUpliftPercent = Math.max(
      1,
      Math.round(primaryEvent.upliftPercent * demandFactor)
    );
    const suggestedRent = Math.round(listing.rent * (1 + recommendedUpliftPercent / 100));

    return {
      listingId: listing._id,
      title: listing.title,
      area: listing.area,
      pricingUnit: listing.pricingUnit,
      currentRent: listing.rent,
      pastOccupancyPct,
      eventName: primaryEvent.name,
      eventStartDate: primaryEvent.startDate,
      eventEndDate: primaryEvent.endDate,
      recommendedUpliftPercent,
      suggestedRent,
      rationale: `${primaryEvent.name} brings +${primaryEvent.upliftPercent}% market uplift; with ${pastOccupancyPct}% past occupancy on this space, a +${recommendedUpliftPercent}% adjustment keeps conversion competitive.`,
    };
  });

  return res.json({
    success: true,
    data: {
      events: referenceEvents,
      suggestions,
    },
  });
}

/**
 * POST /api/earnings/payouts — submit a payout withdrawal request.
 */
async function createPayoutRequest(req, res) {
  const { amount, method, accountNumber, accountName, note = '' } = req.body;
  const reqAmount = Math.round(Number(amount) || 0);

  const balance = await computeOwnerBalance(req.user._id);
  if (reqAmount < 100) {
    return res.status(400).json({ success: false, message: 'Minimum payout request is ৳100' });
  }
  if (reqAmount > balance.availableBalance) {
    return res.status(400).json({
      success: false,
      message: `Requested amount exceeds available balance (৳${balance.availableBalance.toLocaleString()})`,
    });
  }

  const payout = await PayoutRequest.create({
    owner: req.user._id,
    amount: reqAmount,
    method,
    accountNumber: String(accountNumber).trim(),
    accountName: String(accountName).trim(),
    note: String(note || '').trim(),
  });

  await notify({
    userId: req.user._id,
    type: 'payout_requested',
    title: 'Payout request submitted',
    body: `Your payout request of ৳${reqAmount.toLocaleString()} via ${method.toUpperCase()} has been queued.`,
    link: '/owner/earnings',
    sendEmail: true,
  });

  const admins = await User.find({ role: 'admin', isSuspended: false }).select('_id');
  await Promise.all(
    admins.map((a) =>
      notify({
        userId: a._id,
        type: 'payout_requested',
        title: 'Owner payout requested',
        body: `${req.user.name} requested a ৳${reqAmount.toLocaleString()} payout (${method}).`,
        link: '/admin/users',
      })
    )
  );

  return res.status(201).json({
    success: true,
    data: { payout },
    message: `Payout request for ৳${reqAmount.toLocaleString()} submitted`,
  });
}

module.exports = {
  getEarningsDashboard,
  getSeasonalSuggestions,
  createPayoutRequest,
};
