'use strict';
const mongoose = require('mongoose');

/**
 * GeoCache schema — caches Nominatim and OSRM responses in MongoDB.
 *
 * Why: OpenStreetMap's public Nominatim and OSRM servers have strict fair-use
 * limits (max ~1 req/s, no bulk/repeated queries). Caching every response with
 * a 30-day TTL ensures repeated searches or distance checks never hit the
 * public servers twice.
 */
const geoCacheSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      expires: 60 * 60 * 24 * 30, // 30-day MongoDB TTL index
    },
  },
  {
    collection: 'GeoCache',
  }
);

module.exports = mongoose.model('GeoCache', geoCacheSchema);
