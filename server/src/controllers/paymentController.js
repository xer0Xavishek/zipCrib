'use strict';
const Stripe = require('stripe');
const { CLIENT_URL, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = require('../config/env');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const InventoryLog = require('../models/InventoryLog');
const { notify } = require('../services/notify');

function getStripe() {
  if (!STRIPE_SECRET_KEY || STRIPE_SECRET_KEY === 'sk_test_') {
    const err = new Error('Stripe is not configured on the server (missing STRIPE_SECRET_KEY).');
    err.status = 503;
    throw err;
  }
  return Stripe(STRIPE_SECRET_KEY);
}

/**
 * Idempotent transition: marks Payment and Booking as paid once Stripe confirms payment.
 */
async function markPaymentPaid({ bookingId, sessionId = '', paymentIntentId = '', eventId = '' }) {
  const booking = await Booking.findById(bookingId).populate('listing', 'title');
  if (!booking) return null;

  const payment =
    (await Payment.findOne({ booking: booking._id })) ||
    (sessionId ? await Payment.findOne({ stripeSessionId: sessionId }) : null);

  if (!payment) return null;

  if (payment.status === 'paid' || payment.status === 'refunded' || payment.status === 'partially_refunded') {
    if (booking.paymentStatus === 'unpaid') {
      booking.paymentStatus = 'paid';
      await booking.save();
    }
    return payment;
  }

  payment.status = 'paid';
  payment.depositStatus = payment.depositAmount > 0 ? 'held' : 'none';
  if (sessionId) payment.stripeSessionId = sessionId;
  if (paymentIntentId) payment.stripePaymentIntentId = paymentIntentId;
  if (eventId) payment.lastWebhookEventId = eventId;
  payment.paidAt = new Date();
  await payment.save();

  booking.paymentStatus = 'paid';
  booking.statusHistory.push({
    status: booking.status,
    by: booking.brand,
    note: `Stripe payment confirmed (৳${Number(payment.totalAmount).toLocaleString()})`,
  });
  await booking.save();

  await Promise.all([
    notify({
      userId: booking.owner,
      type: 'payment_received',
      title: 'Booking payment received',
      body: `Brand paid ৳${Number(payment.totalAmount).toLocaleString()} (incl. ৳${Number(payment.depositAmount).toLocaleString()} held deposit) for ${booking.listing?.title || 'your space'}.`,
      link: `/bookings/${booking._id}?tab=invoices`,
      sendEmail: true,
    }),
    notify({
      userId: booking.brand,
      type: 'payment_confirmed',
      title: 'Payment confirmed',
      body: `Your payment for ${booking.listing?.title || 'storage space'} is confirmed. Your refundable deposit is safely held.`,
      link: `/bookings/${booking._id}?tab=invoices`,
      sendEmail: true,
    }),
  ]);

  return payment;
}

/**
 * POST /api/payments/checkout — Brand initiates Stripe Checkout for an approved booking.
 */
async function createCheckoutSession(req, res) {
  const { bookingId } = req.body;
  const booking = await Booking.findById(bookingId).populate('listing', 'title area');

  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }
  if (booking.brand.toString() !== req.user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Only the booking brand can pay for this booking',
    });
  }
  if (booking.status !== 'approved') {
    return res.status(400).json({
      success: false,
      message: `Booking must be approved before payment (current status: ${booking.status})`,
    });
  }
  if (booking.paymentStatus === 'paid') {
    return res.status(400).json({
      success: false,
      message: 'This booking has already been paid',
    });
  }

  const rentAmount = Math.round(Number(booking.rentAmount) || 0);
  const depositAmount = Math.round(Number(booking.depositAmount) || 0);
  const platformFee = Math.round(Number(booking.platformFee) || 0);
  const totalAmount = rentAmount + depositAmount + platformFee;

  if (totalAmount <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Booking total must be greater than zero',
    });
  }

  const stripe = getStripe();
  const lineItems = [];

  if (rentAmount > 0) {
    lineItems.push({
      price_data: {
        currency: 'bdt',
        product_data: {
          name: `Storage Rent — ${booking.listing?.title || 'ZipCrib Space'}`,
          description: `${booking.areaRequested} sq ft`,
        },
        unit_amount: rentAmount * 100,
      },
      quantity: 1,
    });
  }

  if (depositAmount > 0) {
    lineItems.push({
      price_data: {
        currency: 'bdt',
        product_data: {
          name: 'Refundable Security Deposit',
          description: 'Held securely and refunded or adjusted after check-out inspection',
        },
        unit_amount: depositAmount * 100,
      },
      quantity: 1,
    });
  }

  if (platformFee > 0) {
    lineItems.push({
      price_data: {
        currency: 'bdt',
        product_data: {
          name: 'ZipCrib Platform Fee (5%)',
        },
        unit_amount: platformFee * 100,
      },
      quantity: 1,
    });
  }

  const baseUrl = CLIENT_URL.replace(/\/+$/, '');
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: lineItems,
    customer_email: req.user.email || undefined,
    metadata: {
      bookingId: booking._id.toString(),
      brandId: booking.brand.toString(),
      ownerId: booking.owner.toString(),
    },
    success_url: `${baseUrl}/bookings/${booking._id}?tab=invoices&payment=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/bookings/${booking._id}?tab=invoices&payment=cancelled`,
  });

  const payment = await Payment.findOneAndUpdate(
    { booking: booking._id },
    {
      $set: {
        brand: booking.brand,
        owner: booking.owner,
        listing: booking.listing._id,
        rentAmount,
        depositAmount,
        platformFee,
        totalAmount,
        currency: 'bdt',
        stripeSessionId: session.id,
        status: 'pending',
        depositStatus: 'none',
      },
    },
    { upsert: true, new: true }
  );

  return res.status(201).json({
    success: true,
    data: {
      checkoutUrl: session.url,
      sessionId: session.id,
      payment,
    },
  });
}

/**
 * POST /api/payments/webhook — Stripe raw-body webhook handler.
 */
async function handleStripeWebhook(req, res) {
  const sig = req.headers['stripe-signature'];
  const stripe = getStripe();

  let event;
  if (STRIPE_WEBHOOK_SECRET && STRIPE_WEBHOOK_SECRET !== 'whsec_') {
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, STRIPE_WEBHOOK_SECRET);
    } catch (err) {
      return res.status(400).send(`Webhook signature error: ${err.message}`);
    }
  } else if (process.env.NODE_ENV !== 'production') {
    // Allow unsigned local Stripe CLI/dev forwarding when webhook secret isn't set yet
    try {
      event = JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body);
    } catch {
      return res.status(400).send('Invalid webhook payload');
    }
  } else {
    return res.status(503).send('STRIPE_WEBHOOK_SECRET is not configured');
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const bookingId = session.metadata?.bookingId;
    if (bookingId && session.payment_status === 'paid') {
      await markPaymentPaid({
        bookingId,
        sessionId: session.id,
        paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : '',
        eventId: event.id,
      });
    }
  } else if (event.type === 'checkout.session.expired') {
    const session = event.data.object;
    await Payment.findOneAndUpdate(
      { stripeSessionId: session.id, status: 'pending' },
      { status: 'failed' }
    );
  }

  return res.json({ received: true });
}

/**
 * GET /api/payments/verify-session/:sessionId — verifies Stripe session status
 * directly when returning to the client so local testing works with or without webhook CLI.
 */
async function verifyCheckoutSession(req, res) {
  const { sessionId } = req.params;
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (!session || !session.metadata?.bookingId) {
    return res.status(404).json({ success: false, message: 'Checkout session not found' });
  }

  const booking = await Booking.findById(session.metadata.bookingId);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Associated booking not found' });
  }

  const uid = req.user._id.toString();
  const allowed =
    booking.brand.toString() === uid ||
    booking.owner.toString() === uid ||
    req.user.role === 'admin';
  if (!allowed) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }

  let payment = await Payment.findOne({ booking: booking._id });
  if (session.payment_status === 'paid') {
    payment = await markPaymentPaid({
      bookingId: booking._id,
      sessionId: session.id,
      paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : '',
    });
  }

  return res.json({
    success: true,
    data: {
      paymentStatus: session.payment_status,
      payment,
    },
  });
}

/**
 * GET /api/payments/booking/:bookingId — fetch payment & deposit settlement status.
 */
async function getBookingPayment(req, res) {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const uid = req.user._id.toString();
  const isParticipant =
    booking.brand.toString() === uid ||
    booking.owner.toString() === uid ||
    req.user.role === 'admin';
  if (!isParticipant) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }

  const [payment, confirmedCheckout] = await Promise.all([
    Payment.findOne({ booking: booking._id }),
    InventoryLog.exists({
      booking: booking._id,
      type: 'check_out',
      confirmedByOwner: true,
    }),
  ]);

  const checkoutEligible = booking.status === 'completed' || Boolean(confirmedCheckout);
  const canSettleDeposit =
    Boolean(payment) &&
    payment.status === 'paid' &&
    payment.depositAmount > 0 &&
    payment.depositStatus === 'held' &&
    checkoutEligible;

  return res.json({
    success: true,
    data: {
      payment,
      checkoutEligible,
      canSettleDeposit,
    },
  });
}

/**
 * POST /api/payments/booking/:bookingId/settle-deposit
 * Owner executes full or partial security deposit refund via Stripe Refunds API
 * after check-out inspection.
 */
async function settleDeposit(req, res) {
  const { deductionAmount = 0, inspectionNote = '' } = req.body;
  const booking = await Booking.findById(req.params.bookingId).populate('listing', 'title');
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  const uid = req.user._id.toString();
  if (booking.owner.toString() !== uid && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Only the space owner or admin can settle the security deposit',
    });
  }

  const payment = await Payment.findOne({ booking: booking._id });
  if (!payment || payment.status !== 'paid') {
    return res.status(400).json({
      success: false,
      message: 'Booking must have a confirmed Stripe payment before settling deposit',
    });
  }
  if (payment.depositAmount <= 0) {
    return res.status(400).json({
      success: false,
      message: 'No security deposit was collected on this booking',
    });
  }
  if (payment.depositStatus !== 'held') {
    return res.status(400).json({
      success: false,
      message: `Security deposit has already been settled (${payment.depositStatus})`,
    });
  }

  const confirmedCheckout = await InventoryLog.exists({
    booking: booking._id,
    type: 'check_out',
    confirmedByOwner: true,
  });
  if (booking.status !== 'completed' && !confirmedCheckout) {
    return res.status(400).json({
      success: false,
      message: 'Deposit inspection settlement unlocks after check-out is confirmed or booking is completed',
    });
  }

  const deduction = Math.round(Number(deductionAmount) || 0);
  if (deduction < 0 || deduction > payment.depositAmount) {
    return res.status(400).json({
      success: false,
      message: `Deduction must be between ৳0 and ৳${payment.depositAmount}`,
    });
  }

  if (deduction > 0 && !String(inspectionNote || '').trim()) {
    return res.status(400).json({
      success: false,
      message: 'Please provide an inspection note when deducting from the security deposit',
    });
  }

  const refundAmount = payment.depositAmount - deduction;
  let refundId = '';

  if (refundAmount > 0 && payment.stripePaymentIntentId) {
    const stripe = getStripe();
    const refund = await stripe.refunds.create({
      payment_intent: payment.stripePaymentIntentId,
      amount: refundAmount * 100,
      reason: 'requested_by_customer',
      metadata: {
        bookingId: booking._id.toString(),
        deductionAmount: String(deduction),
      },
    });
    refundId = refund.id;
  }

  const isFullRefund = deduction === 0;
  const isFullForfeit = refundAmount === 0;

  payment.deductionAmount = deduction;
  payment.depositRefundedAmount = refundAmount;
  payment.inspectionNote = String(inspectionNote || '').trim();
  payment.stripeRefundId = refundId;
  payment.depositStatus = isFullRefund
    ? 'refunded'
    : isFullForfeit
    ? 'forfeited'
    : 'partially_refunded';
  payment.status = isFullRefund ? 'refunded' : 'partially_refunded';
  payment.settledAt = new Date();
  await payment.save();

  booking.paymentStatus = isFullRefund ? 'refunded' : 'partially_refunded';
  booking.statusHistory.push({
    status: booking.status,
    by: req.user._id,
    note: isFullRefund
      ? `Full security deposit (৳${refundAmount}) refunded after inspection`
      : `Deposit settled: ৳${refundAmount} refunded, ৳${deduction} deducted (${payment.inspectionNote})`,
  });
  await booking.save();

  await notify({
    userId: booking.brand,
    type: 'deposit_settled',
    title: isFullRefund ? 'Security deposit refunded in full' : 'Security deposit settled',
    body: isFullRefund
      ? `৳${refundAmount.toLocaleString()} deposit for ${booking.listing?.title || 'your booking'} was refunded.`
      : `৳${refundAmount.toLocaleString()} refunded and ৳${deduction.toLocaleString()} deducted for ${booking.listing?.title || 'your booking'}.`,
    link: `/bookings/${booking._id}?tab=invoices`,
    sendEmail: true,
  });

  return res.json({
    success: true,
    data: { payment },
    message: isFullRefund
      ? `Full deposit (৳${refundAmount.toLocaleString()}) refunded`
      : `Deposit settled: ৳${refundAmount.toLocaleString()} refunded, ৳${deduction.toLocaleString()} deducted`,
  });
}

module.exports = {
  createCheckoutSession,
  handleStripeWebhook,
  verifyCheckoutSession,
  getBookingPayment,
  settleDeposit,
};
