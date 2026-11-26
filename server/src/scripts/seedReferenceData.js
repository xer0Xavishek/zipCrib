'use strict';
/**
 * seedReferenceData.js — one-time seed script for seasonalEvents and couriers.
 *
 * Usage (from server/):
 *   npm run seed:ref
 *
 * Allowed by Hard Rule 1: only first admin, courier coverage rows, and
 * seasonal events may be seeded via one-time scripts. Safe to re-run (upserts
 * by name so existing records are never duplicated).
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const SeasonalEvent = require('../models/SeasonalEvent');
const Courier = require('../models/Courier');

const SEASONAL_EVENTS = [
  {
    name: 'Eid-ul-Fitr',
    startDate: new Date('2026-03-10T00:00:00Z'),
    endDate: new Date('2026-03-25T23:59:59Z'),
    upliftPercent: 15,
    description: 'Peak apparel & gift order volume across Dhaka.',
    isActive: true,
  },
  {
    name: 'Pohela Boishakh',
    startDate: new Date('2026-04-05T00:00:00Z'),
    endDate: new Date('2026-04-16T23:59:59Z'),
    upliftPercent: 10,
    description: 'High local boutique and craft restocking demand.',
    isActive: true,
  },
  {
    name: 'Durga Puja',
    startDate: new Date('2026-10-12T00:00:00Z'),
    endDate: new Date('2026-10-24T23:59:59Z'),
    upliftPercent: 12,
    description: 'Festive fashion and retail parcel surge.',
    isActive: true,
  },
  {
    name: 'Christmas & Year-End',
    startDate: new Date('2026-12-15T00:00:00Z'),
    endDate: new Date('2026-12-31T23:59:59Z'),
    upliftPercent: 10,
    description: 'Winter apparel and year-end clearance storage demand.',
    isActive: true,
  },
];

const COURIERS = [
  {
    name: 'Steadfast',
    areasServed: ['Mirpur', 'Mohammadpur', 'Uttara', 'Dhanmondi'],
    baseFee: 60,
    perKgRate: 15,
    isActive: true,
  },
  {
    name: 'Pathao Courier',
    areasServed: ['Mirpur', 'Mohammadpur', 'Uttara', 'Dhanmondi'],
    baseFee: 65,
    perKgRate: 18,
    isActive: true,
  },
  {
    name: 'RedX',
    areasServed: ['Mirpur', 'Mohammadpur', 'Uttara', 'Dhanmondi'],
    baseFee: 60,
    perKgRate: 16,
    isActive: true,
  },
  {
    name: 'Paperfly',
    areasServed: ['Mirpur', 'Uttara', 'Dhanmondi'],
    baseFee: 70,
    perKgRate: 15,
    isActive: true,
  },
];

async function run() {
  await connectDB();

  for (const ev of SEASONAL_EVENTS) {
    await SeasonalEvent.updateOne({ name: ev.name }, { $setOnInsert: ev }, { upsert: true });
  }
  console.log(`Seeded ${SEASONAL_EVENTS.length} seasonalEvents (idempotent).`);

  for (const courier of COURIERS) {
    await Courier.updateOne({ name: courier.name }, { $setOnInsert: courier }, { upsert: true });
  }
  console.log(`Seeded ${COURIERS.length} couriers (idempotent).`);

  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Failed to seed reference data:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
