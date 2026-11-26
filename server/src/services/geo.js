'use strict';
const GeoCache = require('../models/GeoCache');
const {
  NOMINATIM_BASE_URL,
  ROUTING_BASE_URL,
  MAP_CONTACT_EMAIL,
} = require('../config/env');

const MIN_INTERVAL_MS = 1050; // ~1 request per second for OSM fair-use compliance
const REQUEST_TIMEOUT_MS = 8000;

let queueTail = Promise.resolve();
let lastRequestAt = 0;

function getUserAgent() {
  const email = (MAP_CONTACT_EMAIL || '').trim();
  if (!email || email === 'your@email.com') {
    console.warn('Warning: Set a real MAP_CONTACT_EMAIL in server/.env for OpenStreetMap requests.');
  }
  return `ZipCrib/1.0 (${email || 'contact@zipcrib.local'})`;
}

/**
 * Serializes external OSM requests so we never exceed ~1 req/sec across
 * concurrent API calls on this server instance. Cache hits skip this queue.
 */
function enqueueExternal(taskFn) {
  const run = async () => {
    const elapsed = Date.now() - lastRequestAt;
    if (elapsed < MIN_INTERVAL_MS) {
      await new Promise((resolve) => setTimeout(resolve, MIN_INTERVAL_MS - elapsed));
    }
    lastRequestAt = Date.now();
    return taskFn();
  };

  const resultPromise = queueTail.then(run, run);
  queueTail = resultPromise.catch(() => {});
  return resultPromise;
}

async function getCached(key) {
  try {
    const doc = await GeoCache.findOne({ key }).lean();
    return doc ? doc.result : null;
  } catch {
    return null;
  }
}

async function setCached(key, result) {
  try {
    await GeoCache.updateOne(
      { key },
      { $set: { key, result, createdAt: new Date() } },
      { upsert: true }
    );
  } catch (err) {
    console.warn('GeoCache write skipped:', err.message);
  }
}

/**
 * Straight-line distance (km) used when OSRM is unreachable or returns null.
 */
function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

function haversineEntry(origin, dest) {
  const distanceKm = haversineKm(origin.lat, origin.lng, dest.lat, dest.lng);
  // Rough Dhaka urban fallback speed (~20 km/h) so travel time remains sensible
  const durationMin = Math.max(3, Math.round((distanceKm / 20) * 60));
  return { distanceKm, durationMin, fallback: true };
}

function extractAreaName(address = {}) {
  return (
    address.suburb ||
    address.neighbourhood ||
    address.quarter ||
    address.city_district ||
    address.town ||
    address.city ||
    ''
  );
}

/**
 * geocode(query) — search Bangladesh places via Nominatim (countrycodes=bd).
 * Results are cached in MongoDB GeoCache.
 */
async function geocode(query) {
  const cleaned = String(query || '').trim();
  if (!cleaned) return [];

  const cacheKey = `geocode:bd:${cleaned.toLowerCase()}`;
  const cached = await getCached(cacheKey);
  if (cached) return cached;

  const url = `${NOMINATIM_BASE_URL.replace(/\/$/, '')}/search?${new URLSearchParams({
    q: cleaned,
    format: 'jsonv2',
    countrycodes: 'bd',
    addressdetails: '1',
    limit: '5',
  }).toString()}`;

  const data = await enqueueExternal(async () => {
    const res = await fetch(url, {
      headers: {
        'User-Agent': getUserAgent(),
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      const err = new Error(`Nominatim search failed (${res.status})`);
      err.status = 502;
      throw err;
    }
    return res.json();
  });

  const items = (Array.isArray(data) ? data : []).map((row) => ({
    displayName: row.display_name,
    lat: Number(row.lat),
    lng: Number(row.lon),
    area: extractAreaName(row.address),
    type: row.type || '',
  }));

  await setCached(cacheKey, items);
  return items;
}

/**
 * reverseGeocode(lat, lng) — resolve coordinates to a Dhaka/BD address.
 * Rounds to 5 decimal places (~1.1 m) for effective MongoDB caching.
 */
async function reverseGeocode(lat, lng) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  const latRounded = latNum.toFixed(5);
  const lngRounded = lngNum.toFixed(5);

  const cacheKey = `reverse:${latRounded},${lngRounded}`;
  const cached = await getCached(cacheKey);
  if (cached) return cached;

  const url = `${NOMINATIM_BASE_URL.replace(/\/$/, '')}/reverse?${new URLSearchParams({
    lat: latRounded,
    lon: lngRounded,
    format: 'jsonv2',
    addressdetails: '1',
  }).toString()}`;

  const row = await enqueueExternal(async () => {
    const res = await fetch(url, {
      headers: {
        'User-Agent': getUserAgent(),
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      const err = new Error(`Nominatim reverse geocode failed (${res.status})`);
      err.status = 502;
      throw err;
    }
    return res.json();
  });

  const result = {
    displayName: row.display_name || `${latRounded}, ${lngRounded}`,
    lat: Number(row.lat || latNum),
    lng: Number(row.lon || lngNum),
    area: extractAreaName(row.address),
  };

  await setCached(cacheKey, result);
  return result;
}

/**
 * routeMatrix(origin, destinations[]) -> [{ distanceKm, durationMin }]
 * Calls OSRM Table API (`lng,lat` order) with MongoDB caching and a haversine
 * fallback if the public OSRM demo server is unavailable or rate-limited.
 */
async function routeMatrix(origin, destinations = []) {
  if (!origin || !Array.isArray(destinations) || destinations.length === 0) {
    return [];
  }

  const norm = (p) => `${Number(p.lng).toFixed(4)},${Number(p.lat).toFixed(4)}`;
  const cacheKey = `matrix:${norm(origin)}->${destinations.map(norm).join(';')}`;
  const cached = await getCached(cacheKey);
  if (cached) return cached;

  // OSRM expects `lng,lat` pairs separated by `;`
  const coords = [norm(origin), ...destinations.map(norm)].join(';');
  const destIndices = destinations.map((_, idx) => idx + 1).join(';');
  const url = `${ROUTING_BASE_URL.replace(/\/$/, '')}/table/v1/driving/${coords}?sources=0&destinations=${destIndices}&annotations=distance,duration`;

  try {
    const data = await enqueueExternal(async () => {
      const res = await fetch(url, {
        headers: { 'User-Agent': getUserAgent() },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new Error(`OSRM responded ${res.status}`);
      }
      return res.json();
    });

    const distances = data?.distances?.[0] || [];
    const durations = data?.durations?.[0] || [];

    if (data?.code !== 'Ok' || distances.length !== destinations.length) {
      throw new Error('Incomplete OSRM matrix response');
    }

    const matrix = destinations.map((dest, idx) => {
      const meters = distances[idx];
      const seconds = durations[idx];
      if (meters == null || seconds == null) {
        return haversineEntry(origin, dest);
      }
      return {
        distanceKm: Number((meters / 1000).toFixed(2)),
        durationMin: Math.max(1, Math.round(seconds / 60)),
        fallback: false,
      };
    });

    await setCached(cacheKey, matrix);
    return matrix;
  } catch (err) {
    console.warn('OSRM unavailable, using haversine fallback:', err.message);
    return destinations.map((dest) => haversineEntry(origin, dest));
  }
}

module.exports = {
  geocode,
  reverseGeocode,
  routeMatrix,
  haversineKm,
};
