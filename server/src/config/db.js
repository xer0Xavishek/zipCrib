'use strict';
const dns = require('dns');
const mongoose = require('mongoose');
const { MONGODB_URI } = require('./env');

const FALLBACK_DNS_SERVERS = ['8.8.8.8', '1.1.1.1'];
let appliedDnsFallback = false;

/**
 * Cached Mongoose connection.
 *
 * Why: Vercel serverless functions may reuse the same Node.js process across
 * invocations (warm start).  Storing the connection on `global` lets us skip
 * the expensive connect() on every request and avoid "too many connections"
 * errors on MongoDB Atlas free-tier.
 *
 * On a traditional long-running server this behaves like a normal singleton.
 */

// Use the global object as a cache bucket (persists across hot reloads in dev).
let cached = global._mongooseCache;
if (!cached) {
  cached = global._mongooseCache = { conn: null, promise: null };
}

function shouldUseFallbackDns() {
  if (appliedDnsFallback) return false;
  if (!MONGODB_URI || !MONGODB_URI.startsWith('mongodb+srv://')) return false;
  const servers = dns.getServers();
  return servers.length > 0 && servers.every((s) => s === '127.0.0.1' || s === '::1');
}

async function connectDB() {
  // Return the existing open connection immediately.
  if (cached.conn) return cached.conn;

  // On Windows Node 22/24 builds, dns.getServers() often defaults to ['127.0.0.1'],
  // which hangs or refuses SRV lookups needed by mongodb+srv:// URIs.
  if (shouldUseFallbackDns()) {
    appliedDnsFallback = true;
    dns.setServers(FALLBACK_DNS_SERVERS);
    console.warn(
      `Default DNS resolver is loopback-only. Using ${FALLBACK_DNS_SERVERS.join(', ')} for MongoDB SRV lookup.`
    );
  }

  // If a connection attempt is already in progress, wait for it.
  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, {
      // Why: disable Mongoose's internal command buffering so we get an error
      // immediately if we call a model before the DB is ready.
      bufferCommands: false,
    });
  }

  try {
    cached.conn = await cached.promise;
    console.log('MongoDB connected');
    return cached.conn;
  } catch (err) {
    // Clear the promise so the next call retries the connection.
    cached.promise = null;

    const isSrvFailure =
      !appliedDnsFallback &&
      err &&
      (err.code === 'ECONNREFUSED' || err.code === 'ETIMEOUT' || err.code === 'ESERVFAIL') &&
      (err.syscall === 'querySrv' || /querySrv/i.test(err.message));

    if (isSrvFailure) {
      appliedDnsFallback = true;
      dns.setServers(FALLBACK_DNS_SERVERS);
      console.warn(
        `DNS SRV lookup failed (${err.message}). Retrying with ${FALLBACK_DNS_SERVERS.join(', ')}...`
      );
      return connectDB();
    }

    throw err;
  }
}

module.exports = connectDB;
