'use strict';
const crypto = require('crypto');
const Booking = require('../models/Booking');
const Invoice = require('../models/Invoice');
const Notification = require('../models/Notification');
const { notify } = require('./notify');

function getDefaultBillingMonth(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getMonthBounds(billingMonth) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(billingMonth || '').trim());
  if (!match) {
    const err = new Error('billingMonth must be formatted as YYYY-MM');
    err.status = 400;
    throw err;
  }
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) {
    const err = new Error('Invalid month in billingMonth');
    err.status = 400;
    throw err;
  }
  const periodStart = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0));
  const periodEnd = new Date(Date.UTC(year, monthIdx + 1, 0, 23, 59, 59));
  return { billingMonth: `${year}-${String(monthIdx + 1).padStart(2, '0')}`, periodStart, periodEnd };
}

/**
 * Authoritative monthly recurring rent from listing pricing & booking area.
 */
function computeMonthlyRent(listing, booking) {
  if (!listing) return Number(booking?.rentAmount || 0);
  const rent = Number(listing.rent || 0);
  const area = Number(booking?.areaRequested || 0);

  if (listing.pricingUnit === 'per_sqft') {
    return Math.max(0, Math.round(rent * area));
  }
  if (listing.pricingUnit === 'per_day') {
    return Math.max(0, Math.round(rent * 30));
  }
  return Math.max(0, Math.round(rent));
}

function makeInvoiceNumber(billingMonth) {
  const ym = billingMonth.replace('-', '');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ZC-INV-${ym}-${rand}`;
}

/**
 * Generates monthly recurring invoices for active bookings overlapping `billingMonth`.
 * Idempotent per { booking, billingMonth }.
 */
async function generateMonthlyInvoices({
  billingMonth = getDefaultBillingMonth(),
  bookingId = null,
  graceDays = 3,
  feePercent = 5,
  dueDayOfMonth = 5,
} = {}) {
  const { billingMonth: ym, periodStart, periodEnd } = getMonthBounds(billingMonth);

  const query = {
    status: 'active',
    startDate: { $lte: periodEnd },
    endDate: { $gte: periodStart },
  };
  if (bookingId) query._id = bookingId;

  const bookings = await Booking.find(query).populate('listing', 'title rent pricingUnit');
  const created = [];
  const skipped = [];

  const safeGrace = Math.max(0, Math.min(30, Number(graceDays) || 3));
  const safePercent = Math.max(0, Math.min(50, Number(feePercent) || 5));

  for (const booking of bookings) {
    const existing = await Invoice.findOne({ booking: booking._id, billingMonth: ym });
    if (existing) {
      skipped.push({ bookingId: booking._id, invoiceId: existing._id, reason: 'already_exists' });
      continue;
    }

    const baseRentAmount = computeMonthlyRent(booking.listing, booking);
    const dueDate = new Date(periodStart);
    dueDate.setUTCDate(Math.min(28, Math.max(1, Number(dueDayOfMonth) || 5)));

    const invoice = await Invoice.create({
      invoiceNumber: makeInvoiceNumber(ym),
      booking: booking._id,
      listing: booking.listing?._id || booking.listing,
      brand: booking.brand,
      owner: booking.owner,
      billingMonth: ym,
      periodStart,
      periodEnd,
      baseRentAmount,
      lateFeeAmount: 0,
      totalAmount: baseRentAmount,
      dueDate,
      lateFeeRule: {
        graceDays: safeGrace,
        feePercent: safePercent,
      },
      status: 'unpaid',
    });

    created.push(invoice);

    await notify({
      userId: booking.brand,
      type: 'invoice_due',
      title: `Monthly invoice issued (${ym})`,
      body: `Invoice ${invoice.invoiceNumber} for BDT ${baseRentAmount.toLocaleString()} (${booking.listing?.title || 'Storage Space'}) is due on ${dueDate.toISOString().slice(0, 10)}.`,
      link: `/bookings/${booking._id}?tab=invoices`,
      sendEmail: true,
    });
  }

  return { billingMonth: ym, createdCount: created.length, skippedCount: skipped.length, created, skipped };
}

/**
 * Transitions unpaid invoices past dueDate + graceDays into `overdue`,
 * calculates late fees, and emits overdue & expiring booking alerts.
 */
async function refreshOverdueInvoices({ bookingId = null } = {}) {
  const now = new Date();
  const filter = { status: 'unpaid', dueDate: { $lt: now } };
  if (bookingId) filter.booking = bookingId;

  const candidates = await Invoice.find(filter).populate('listing', 'title');
  const updated = [];

  for (const inv of candidates) {
    const graceDays = Number(inv.lateFeeRule?.graceDays ?? 3);
    const feePercent = Number(inv.lateFeeRule?.feePercent ?? 5);
    const graceDeadline = new Date(inv.dueDate.getTime() + graceDays * 24 * 60 * 60 * 1000);

    if (now > graceDeadline) {
      const lateFeeAmount = Math.round(inv.baseRentAmount * (feePercent / 100));
      inv.lateFeeAmount = lateFeeAmount;
      inv.totalAmount = inv.baseRentAmount + lateFeeAmount;
      inv.status = 'overdue';
      inv.overdueMarkedAt = now;
      await inv.save();
      updated.push(inv);

      await Promise.all([
        notify({
          userId: inv.brand,
          type: 'invoice_overdue',
          title: `Invoice ${inv.invoiceNumber} is overdue`,
          body: `Past due date + ${graceDays}d grace period. Late fee of BDT ${lateFeeAmount.toLocaleString()} applied (Total: BDT ${inv.totalAmount.toLocaleString()}).`,
          link: `/bookings/${inv.booking}?tab=invoices`,
          sendEmail: true,
        }),
        notify({
          userId: inv.owner,
          type: 'invoice_overdue',
          title: `Tenant invoice overdue (${inv.invoiceNumber})`,
          body: `Monthly invoice for ${inv.listing?.title || 'your space'} is now overdue with a late fee of BDT ${lateFeeAmount.toLocaleString()}.`,
          link: `/bookings/${inv.booking}?tab=invoices`,
          sendEmail: false,
        }),
      ]);
    }
  }

  // Also check expiring active bookings within the next 5 days (only when running global check)
  let expiringNotified = 0;
  if (!bookingId) {
    const fiveDaysOut = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
    const expiringBookings = await Booking.find({
      status: 'active',
      endDate: { $gte: now, $lte: fiveDaysOut },
    }).populate('listing', 'title');

    const recentThreshold = new Date(now.getTime() - 72 * 60 * 60 * 1000);
    for (const b of expiringBookings) {
      const link = `/bookings/${b._id}`;
      const alreadySent = await Notification.exists({
        user: b.brand,
        type: 'booking_expiring',
        link,
        createdAt: { $gte: recentThreshold },
      });
      if (alreadySent) continue;

      await Promise.all([
        notify({
          userId: b.brand,
          type: 'booking_expiring',
          title: 'Storage booking ending soon',
          body: `Your booking at ${b.listing?.title || 'Storage Space'} ends on ${b.endDate.toISOString().slice(0, 10)}. Schedule check-out handover or request an extension.`,
          link,
          sendEmail: true,
        }),
        notify({
          userId: b.owner,
          type: 'booking_expiring',
          title: 'Active booking ending soon',
          body: `Booking for ${b.listing?.title || 'your space'} ends on ${b.endDate.toISOString().slice(0, 10)}. Prepare for final check-out inspection.`,
          link,
          sendEmail: true,
        }),
      ]);
      expiringNotified += 1;
    }
  }

  return { overdueUpdated: updated.length, expiringNotified, updated };
}

/**
 * Idempotent payment completion for a recurring invoice via Stripe webhook / verify endpoint.
 */
async function markInvoicePaid({ invoiceId, sessionId = '', paymentIntentId = '' }) {
  const invoice = await Invoice.findById(invoiceId).populate('listing', 'title');
  if (!invoice) return null;

  if (invoice.status !== 'paid') {
    invoice.status = 'paid';
    invoice.paidAt = new Date();
    if (sessionId) invoice.stripeSessionId = sessionId;
    if (paymentIntentId) invoice.stripePaymentIntentId = paymentIntentId;
    await invoice.save();

    await Promise.all([
      notify({
        userId: invoice.brand,
        type: 'invoice_paid',
        title: `Receipt: ${invoice.invoiceNumber} paid`,
        body: `Your payment of BDT ${invoice.totalAmount.toLocaleString()} for ${invoice.listing?.title || 'Storage Space'} (${invoice.billingMonth}) is confirmed.`,
        link: `/invoices/${invoice._id}/print`,
        sendEmail: true,
      }),
      notify({
        userId: invoice.owner,
        type: 'invoice_paid',
        title: `Rent invoice paid (${invoice.invoiceNumber})`,
        body: `Brand paid BDT ${invoice.totalAmount.toLocaleString()} for ${invoice.listing?.title || 'your space'} (${invoice.billingMonth}).`,
        link: `/bookings/${invoice.booking}?tab=invoices`,
        sendEmail: true,
      }),
    ]);
  }

  return invoice;
}

module.exports = {
  getDefaultBillingMonth,
  computeMonthlyRent,
  generateMonthlyInvoices,
  refreshOverdueInvoices,
  markInvoicePaid,
};
