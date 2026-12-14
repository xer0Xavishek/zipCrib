'use strict';
const Booking = require('../models/Booking');
const Invoice = require('../models/Invoice');
const {
  generateMonthlyInvoices,
  refreshOverdueInvoices,
  markInvoicePaid,
  getDefaultBillingMonth,
} = require('../services/billing');
const {
  createInvoiceCheckoutSession: createStripeInvoiceSession,
  retrieveCheckoutSession,
} = require('../services/stripe');

function assertParticipant(doc, user) {
  const uid = user._id.toString();
  const brandId = (doc.brand?._id || doc.brand)?.toString();
  const ownerId = (doc.owner?._id || doc.owner)?.toString();
  if (brandId !== uid && ownerId !== uid && user.role !== 'admin') {
    const err = new Error('Access denied');
    err.status = 403;
    throw err;
  }
}

/**
 * GET /api/invoices/booking/:bookingId — list all recurring invoices for a booking.
 */
async function listBookingInvoices(req, res) {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }
  assertParticipant(booking, req.user);

  await refreshOverdueInvoices({ bookingId: booking._id });

  const invoices = await Invoice.find({ booking: booking._id })
    .populate('listing', 'title area address rent pricingUnit')
    .populate('brand', 'name email phone businessName')
    .populate('owner', 'name email phone businessName')
    .sort({ periodStart: -1, createdAt: -1 });

  return res.json({
    success: true,
    data: { invoices },
  });
}

/**
 * GET /api/invoices/mine — list all invoices for current Brand, Owner, or Admin.
 */
async function listMyInvoices(req, res) {
  const { status = '' } = req.query;
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '15', 10)));
  const skip = (page - 1) * limit;

  await refreshOverdueInvoices();

  const filter = {};
  if (req.user.role === 'brand') filter.brand = req.user._id;
  else if (req.user.role === 'owner') filter.owner = req.user._id;

  if (status && ['unpaid', 'overdue', 'paid', 'void'].includes(status)) {
    filter.status = status;
  }

  const [invoices, total] = await Promise.all([
    Invoice.find(filter)
      .populate('listing', 'title area')
      .populate('brand', 'name email businessName')
      .populate('owner', 'name email businessName')
      .sort({ dueDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Invoice.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: {
      invoices,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * GET /api/invoices/:id — single invoice detail for printable invoice/receipt view.
 */
async function getInvoiceById(req, res) {
  await refreshOverdueInvoices();

  const invoice = await Invoice.findById(req.params.id)
    .populate('booking', 'startDate endDate areaRequested goodsType status')
    .populate('listing', 'title address area rent pricingUnit')
    .populate('brand', 'name email phone businessName')
    .populate('owner', 'name email phone businessName');

  if (!invoice) {
    return res.status(404).json({ success: false, message: 'Invoice not found' });
  }
  assertParticipant(invoice, req.user);

  return res.json({
    success: true,
    data: { invoice },
  });
}

/**
 * POST /api/invoices/booking/:bookingId/generate — Owner/Admin generates monthly invoice.
 */
async function generateBookingInvoice(req, res) {
  const booking = await Booking.findById(req.params.bookingId).populate('listing', 'title rent pricingUnit');
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const uid = req.user._id.toString();
  if (booking.owner.toString() !== uid && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Only the space owner or admin can issue a recurring invoice.',
    });
  }

  if (booking.status !== 'active') {
    return res.status(400).json({
      success: false,
      message: `Recurring invoices can only be generated for active bookings (current status: ${booking.status}).`,
    });
  }

  const billingMonth = req.body.billingMonth || getDefaultBillingMonth();
  const existing = await Invoice.findOne({ booking: booking._id, billingMonth });
  if (existing) {
    return res.status(409).json({
      success: false,
      message: `Invoice for ${billingMonth} already exists (${existing.invoiceNumber}).`,
    });
  }

  const result = await generateMonthlyInvoices({
    billingMonth,
    bookingId: booking._id,
    graceDays: req.body.graceDays ?? 3,
    feePercent: req.body.feePercent ?? 5,
    dueDayOfMonth: req.body.dueDayOfMonth ?? 5,
  });

  if (result.createdCount === 0) {
    return res.status(400).json({
      success: false,
      message: 'Booking dates do not overlap the requested billing month.',
    });
  }

  const invoice = await Invoice.findById(result.created[0]._id)
    .populate('listing', 'title area address rent pricingUnit')
    .populate('brand', 'name email phone businessName')
    .populate('owner', 'name email phone businessName');

  return res.status(201).json({
    success: true,
    data: { invoice },
    message: `Invoice ${invoice.invoiceNumber} generated`,
  });
}

/**
 * PATCH /api/invoices/:id/late-fee-rule — configure graceDays & feePercent on unpaid/overdue invoice.
 */
async function updateLateFeeRule(req, res) {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) {
    return res.status(404).json({ success: false, message: 'Invoice not found' });
  }

  const uid = req.user._id.toString();
  if (invoice.owner.toString() !== uid && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Only owner or admin can update late-fee rules.' });
  }
  if (invoice.status === 'paid' || invoice.status === 'void') {
    return res.status(400).json({ success: false, message: `Cannot change late-fee rule on a ${invoice.status} invoice.` });
  }

  const graceDays = Math.max(0, Math.min(30, Number(req.body.graceDays ?? invoice.lateFeeRule?.graceDays ?? 3)));
  const feePercent = Math.max(0, Math.min(50, Number(req.body.feePercent ?? invoice.lateFeeRule?.feePercent ?? 5)));

  invoice.lateFeeRule = { graceDays, feePercent };

  const now = new Date();
  const graceDeadline = new Date(invoice.dueDate.getTime() + graceDays * 24 * 60 * 60 * 1000);
  if (now > graceDeadline) {
    invoice.status = 'overdue';
    invoice.lateFeeAmount = Math.round(invoice.baseRentAmount * (feePercent / 100));
    invoice.totalAmount = invoice.baseRentAmount + invoice.lateFeeAmount;
    if (!invoice.overdueMarkedAt) invoice.overdueMarkedAt = now;
  } else {
    invoice.status = 'unpaid';
    invoice.lateFeeAmount = 0;
    invoice.totalAmount = invoice.baseRentAmount;
    invoice.overdueMarkedAt = undefined;
  }

  await invoice.save();

  return res.json({
    success: true,
    data: { invoice },
    message: 'Late-fee rule updated',
  });
}

/**
 * POST /api/invoices/:id/checkout — Brand initiates Stripe Checkout payment for an invoice.
 */
async function createInvoiceCheckoutSession(req, res) {
  const invoice = await Invoice.findById(req.params.id).populate('listing', 'title');
  if (!invoice) {
    return res.status(404).json({ success: false, message: 'Invoice not found' });
  }
  if (invoice.brand.toString() !== req.user._id.toString()) {
    return res.status(403).json({ success: false, message: 'Only the booking brand can pay this invoice.' });
  }
  if (invoice.status === 'paid') {
    return res.status(409).json({ success: false, message: 'Invoice is already paid.' });
  }
  if (invoice.status === 'void') {
    return res.status(400).json({ success: false, message: 'Voided invoices cannot be paid.' });
  }

  const session = await createStripeInvoiceSession({
    invoice,
    customerEmail: req.user.email,
  });

  invoice.stripeSessionId = session.id;
  await invoice.save();

  return res.status(201).json({
    success: true,
    data: {
      checkoutUrl: session.url,
      sessionId: session.id,
      invoice,
    },
  });
}

/**
 * GET /api/invoices/verify-session/:sessionId — verify Stripe Checkout payment for an invoice.
 */
async function verifyInvoiceSession(req, res) {
  const { sessionId } = req.params;
  const session = await retrieveCheckoutSession(sessionId);

  if (!session || !session.metadata?.invoiceId) {
    return res.status(404).json({ success: false, message: 'Invoice checkout session not found' });
  }

  let invoice = await Invoice.findById(session.metadata.invoiceId);
  if (!invoice) {
    return res.status(404).json({ success: false, message: 'Invoice not found' });
  }
  assertParticipant(invoice, req.user);

  if (session.payment_status === 'paid') {
    invoice = await markInvoicePaid({
      invoiceId: invoice._id,
      sessionId: session.id,
      paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : '',
    });
  }

  return res.json({
    success: true,
    data: {
      paymentStatus: session.payment_status,
      invoice,
    },
  });
}

module.exports = {
  listBookingInvoices,
  listMyInvoices,
  getInvoiceById,
  generateBookingInvoice,
  updateLateFeeRule,
  createInvoiceCheckoutSession,
  verifyInvoiceSession,
};
