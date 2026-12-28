'use strict';
/**
 * env.js — load and validate every environment variable the server needs.
 *
 * Why: centralising env reads means we get a clear startup error if something
 * critical is missing, instead of a cryptic runtime failure deep in a handler.
 * dotenv.config() is a no-op when the file doesn't exist (safe on Vercel).
 */
require('dotenv').config();

if (!process.env.CLIENT_URL && process.env.RENDER_EXTERNAL_URL) {
  process.env.CLIENT_URL = process.env.RENDER_EXTERNAL_URL;
}

const REQUIRED = ['MONGODB_URI', 'JWT_SECRET', 'CLIENT_URL'];

for (const key of REQUIRED) {
  if (!process.env[key]) {
    // Crash early so the problem is obvious in logs.
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

module.exports = {
  NODE_ENV:               process.env.NODE_ENV || 'development',
  PORT:                   parseInt(process.env.PORT || '5000', 10),

  // Database
  MONGODB_URI:            process.env.MONGODB_URI,

  // Auth
  JWT_SECRET:             process.env.JWT_SECRET,

  // CORS
  CLIENT_URL:             process.env.CLIENT_URL,

  // Gemini AI — read model name from env, never hardcode it
  GEMINI_API_KEY:         process.env.GEMINI_API_KEY         || '',
  GEMINI_MODEL:           process.env.GEMINI_MODEL           || '',

  // Maps
  NOMINATIM_BASE_URL:     process.env.NOMINATIM_BASE_URL     || 'https://nominatim.openstreetmap.org',
  ROUTING_BASE_URL:       process.env.ROUTING_BASE_URL       || 'https://router.project-osrm.org',
  MAP_CONTACT_EMAIL:      process.env.MAP_CONTACT_EMAIL      || '',

  // Google OAuth + Calendar
  GOOGLE_CLIENT_ID:           process.env.GOOGLE_CLIENT_ID           || '',
  GOOGLE_CLIENT_SECRET:       process.env.GOOGLE_CLIENT_SECRET       || '',
  GOOGLE_REDIRECT_URI:        process.env.GOOGLE_REDIRECT_URI        || '',
  GOOGLE_CALENDAR_REDIRECT_URI: process.env.GOOGLE_CALENDAR_REDIRECT_URI || '',

  // Stripe
  STRIPE_SECRET_KEY:      process.env.STRIPE_SECRET_KEY      || '',
  STRIPE_WEBHOOK_SECRET:  process.env.STRIPE_WEBHOOK_SECRET  || '',

  // Email (Gmail SMTP via Nodemailer)
  SMTP_HOST:              process.env.SMTP_HOST              || 'smtp.gmail.com',
  SMTP_PORT:              parseInt(process.env.SMTP_PORT || '465', 10),
  SMTP_USER:              process.env.SMTP_USER              || '',
  SMTP_PASS:              process.env.SMTP_PASS              || '',
  EMAIL_FROM:             process.env.EMAIL_FROM             || '',

  // Cloudinary
  CLOUDINARY_CLOUD_NAME:  process.env.CLOUDINARY_CLOUD_NAME  || '',
  CLOUDINARY_API_KEY:     process.env.CLOUDINARY_API_KEY     || '',
  CLOUDINARY_API_SECRET:  process.env.CLOUDINARY_API_SECRET  || '',

  // Vercel cron auth
  CRON_SECRET:            process.env.CRON_SECRET            || '',
};
