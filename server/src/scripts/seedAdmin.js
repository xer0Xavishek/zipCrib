'use strict';
/**
 * seedAdmin.js — one-time script to create the first ZipCrib admin user.
 *
 * Usage (from server/):
 *   npm run seed:admin
 *
 * Reads ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, and ADMIN_PHONE from .env.
 * Safe to re-run: if an account with ADMIN_EMAIL already exists, it exits
 * without modifying or duplicating data.
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');

async function run() {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = (process.env.ADMIN_NAME || 'ZipCrib Admin').trim();
  const phone = (process.env.ADMIN_PHONE || '').trim();

  if (!email || !password) {
    console.error('Missing ADMIN_EMAIL or ADMIN_PASSWORD in server/.env');
    process.exit(1);
  }

  if (password.length < 6) {
    console.error('ADMIN_PASSWORD must be at least 6 characters long');
    process.exit(1);
  }

  await connectDB();

  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`Admin account already exists for ${email} (role: ${existing.role}). Skipping.`);
    await mongoose.disconnect();
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const admin = await User.create({
    name,
    email,
    passwordHash,
    phone,
    role: 'admin',
  });

  console.log(`Created admin user: ${admin.email} (id: ${admin._id})`);
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('Failed to seed admin:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
