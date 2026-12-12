'use strict';
const Stripe = require('stripe');
const { CLIENT_URL, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, NODE_ENV } = require('../config/env');

let cachedClient = null;

/**
 * Returns an initialized Stripe client using STRIPE_SECRET_KEY.
 */
function getStripeClient() {
  if (!STRIPE_SECRET_KEY || STRIPE_SECRET_KEY === 'sk_test_') {
    const err = new Error('Stripe is not configured on the server (missing STRIPE_SECRET_KEY).');
    err.status = 503;
    throw err;
  }
  if (!cachedClient) {
    cachedClient = Stripe(STRIPE_SECRET_KEY);
  }
  return cachedClient;
}

/**
 * Creates a Stripe Checkout session for initial booking rent + security deposit + platform fee.
 */
async function createBookingCheckoutSession({
  booking,
  rentAmount,
  depositAmount,
  platformFee,
  customerEmail,
}) {
  const stripe = getStripeClient();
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
  return stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: lineItems,
    customer_email: customerEmail || undefined,
    metadata: {
      bookingId: booking._id.toString(),
      brandId: booking.brand.toString(),
      ownerId: booking.owner.toString(),
    },
    success_url: `${baseUrl}/bookings/${booking._id}?tab=invoices&payment=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/bookings/${booking._id}?tab=invoices&payment=cancelled`,
  });
}

/**
 * Creates a Stripe Checkout session for a monthly recurring rent invoice.
 */
async function createInvoiceCheckoutSession({ invoice, customerEmail }) {
  const stripe = getStripeClient();
  const lineItems = [
    {
      price_data: {
        currency: 'bdt',
        product_data: {
          name: `Monthly Rent (${invoice.billingMonth}) — ${invoice.listing?.title || 'ZipCrib Space'}`,
          description: `Invoice ${invoice.invoiceNumber}`,
        },
        unit_amount: Math.round(invoice.baseRentAmount) * 100,
      },
      quantity: 1,
    },
  ];

  if (invoice.lateFeeAmount > 0) {
    lineItems.push({
      price_data: {
        currency: 'bdt',
        product_data: {
          name: `Overdue Late Fee (${invoice.lateFeeRule?.feePercent || 5}%)`,
          description: `Past ${invoice.lateFeeRule?.graceDays || 3}d grace window`,
        },
        unit_amount: Math.round(invoice.lateFeeAmount) * 100,
      },
      quantity: 1,
    });
  }

  const baseUrl = CLIENT_URL.replace(/\/+$/, '');
  return stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: lineItems,
    customer_email: customerEmail || undefined,
    metadata: {
      invoiceId: invoice._id.toString(),
      bookingId: invoice.booking.toString(),
      billingMonth: invoice.billingMonth,
    },
    success_url: `${baseUrl}/bookings/${invoice.booking}?tab=invoices&invoice_session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/bookings/${invoice.booking}?tab=invoices&payment=cancelled`,
  });
}

/**
 * Verifies & constructs an incoming Stripe webhook event.
 */
function constructWebhookEvent(rawBody, signature) {
  const stripe = getStripeClient();

  if (STRIPE_WEBHOOK_SECRET && STRIPE_WEBHOOK_SECRET !== 'whsec_') {
    return stripe.webhooks.constructEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET);
  }

  if (NODE_ENV !== 'production') {
    return JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody);
  }

  const err = new Error('STRIPE_WEBHOOK_SECRET is not configured');
  err.status = 503;
  throw err;
}

/**
 * Retrieves an existing Stripe Checkout session by ID.
 */
async function retrieveCheckoutSession(sessionId) {
  const stripe = getStripeClient();
  return stripe.checkout.sessions.retrieve(sessionId);
}

/**
 * Refunds an amount in BDT against an existing Stripe PaymentIntent.
 */
async function refundPaymentIntent({ paymentIntentId, amountBdt, metadata = {} }) {
  const stripe = getStripeClient();
  return stripe.refunds.create({
    payment_intent: paymentIntentId,
    amount: Math.round(amountBdt) * 100,
    reason: 'requested_by_customer',
    metadata,
  });
}

module.exports = {
  getStripeClient,
  createBookingCheckoutSession,
  createInvoiceCheckoutSession,
  constructWebhookEvent,
  retrieveCheckoutSession,
  refundPaymentIntent,
};
