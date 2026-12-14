'use strict';
const router = require('express').Router();
const jwt = require('jsonwebtoken');
const asyncHandler = require('../utils/asyncHandler');
const User = require('../models/User');
const { CRON_SECRET, JWT_SECRET } = require('../config/env');
const { generateMonthlyInvoices, refreshOverdueInvoices } = require('../services/billing');

async function verifyCronOrAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (CRON_SECRET && bearer && bearer === CRON_SECRET) {
    return next();
  }

  if (bearer) {
    try {
      const payload = jwt.verify(bearer, JWT_SECRET);
      const user = await User.findById(payload.sub);
      if (user && user.role === 'admin' && !user.isSuspended) {
        req.user = user;
        return next();
      }
    } catch {
      // fall through to 401
    }
  }

  return res.status(401).json({ success: false, message: 'Unauthorized cron execution' });
}

async function runBillingCycle(req, res) {
  const billingMonth = req.query.billingMonth || req.body?.billingMonth;
  const generated = await generateMonthlyInvoices(billingMonth ? { billingMonth } : {});
  const overdue = await refreshOverdueInvoices();

  return res.json({
    success: true,
    data: {
      billingMonth: generated.billingMonth,
      invoicesCreated: generated.createdCount,
      invoicesSkipped: generated.skippedCount,
      overdueMarked: overdue.overdueUpdated,
      expiringAlertsSent: overdue.expiringNotified,
    },
    message: 'Billing cycle completed',
  });
}

router.get('/billing', verifyCronOrAdmin, asyncHandler(runBillingCycle));
router.post('/billing', verifyCronOrAdmin, asyncHandler(runBillingCycle));

module.exports = router;
