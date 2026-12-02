'use strict';
const Listing = require('../models/Listing');
const {
  analyzeSpacePhotos,
  extractMatchmakerIntent,
  explainSpaceMatches,
} = require('../services/gemini');

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

async function resolveImagePart(photoInput) {
  if (photoInput?.dataUrl) {
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(
      String(photoInput.dataUrl || '')
    );
    if (!match) {
      const err = new Error('Photos for AI analysis must be JPG, PNG, or WebP');
      err.status = 400;
      throw err;
    }
    const byteLen = Buffer.from(match[2], 'base64').length;
    if (!byteLen || byteLen > MAX_PHOTO_BYTES) {
      const err = new Error('Each image must be 5 MB or smaller');
      err.status = 400;
      throw err;
    }
    return {
      mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
      base64Data: match[2],
    };
  }

  if (photoInput?.url) {
    let parsedUrl;
    try {
      parsedUrl = new URL(photoInput.url);
    } catch {
      const err = new Error('Invalid photo URL');
      err.status = 400;
      throw err;
    }

    // Restrict remote fetches to trusted Cloudinary HTTPS assets
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'res.cloudinary.com') {
      const err = new Error('Remote photo analysis only accepts Cloudinary HTTPS URLs');
      err.status = 400;
      throw err;
    }

    const res = await fetch(parsedUrl.toString());
    if (!res.ok) {
      const err = new Error('Could not fetch uploaded photo from Cloudinary for AI inspection');
      err.status = 502;
      throw err;
    }
    const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].toLowerCase();
    const mimeType = ALLOWED_MIME.has(contentType)
      ? (contentType === 'image/jpg' ? 'image/jpeg' : contentType)
      : 'image/jpeg';
    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength > MAX_PHOTO_BYTES) {
      const err = new Error('Photo exceeds 5 MB limit for AI vision analysis');
      err.status = 400;
      throw err;
    }
    return {
      mimeType,
      base64Data: Buffer.from(arrBuf).toString('base64'),
    };
  }

  const err = new Error('Each photo must include a dataUrl or Cloudinary url');
  err.status = 400;
  throw err;
}

/**
 * POST /api/ai/analyze-listing (Feature 2.1 — Avishek)
 * Accepts 1-4 photos and returns Gemini Vision draft descriptions (EN + BN),
 * usable area estimate, recommended goods, and visible risks for owner review.
 */
async function analyzeListing(req, res) {
  const { photos = [], title = '', area = '', pricingUnit = 'per_month' } = req.body;
  const subset = Array.isArray(photos) ? photos.slice(0, 4) : [];

  const imageParts = [];
  for (const item of subset) {
    imageParts.push(await resolveImagePart(item));
  }

  const analysis = await analyzeSpacePhotos({
    imageParts,
    context: { title, area, pricingUnit },
    rateKey: `ai:analyze:${req.user._id}`,
  });

  return res.json({
    success: true,
    data: { analysis },
  });
}

function scoreListingForIntent(listing, extracted) {
  let score = 0;
  const reasons = [];

  // 1. Area fit (up to 40 pts)
  if (extracted.area) {
    const target = extracted.area.toLowerCase();
    const lArea = String(listing.area || '').toLowerCase();
    const lAddr = String(listing.address || '').toLowerCase();
    if (lArea === target || lArea.includes(target) || target.includes(lArea)) {
      score += 40;
      reasons.push(`Located in ${listing.area}`);
    } else if (lAddr.includes(target)) {
      score += 28;
      reasons.push(`Near ${extracted.area}`);
    }
  } else {
    score += 20;
  }

  // 2. Capacity fit (up to 25 pts)
  if (extracted.minSqFt) {
    if (listing.availableArea >= extracted.minSqFt) {
      score += 25;
      reasons.push(`${listing.availableArea} sq ft available`);
    } else if (listing.availableArea >= extracted.minSqFt * 0.65) {
      score += 10;
    }
  } else {
    score += 15;
  }

  // 3. Goods compatibility (up to 15 pts; exclude prohibited conflicts)
  if (extracted.goodsType) {
    const gLower = extracted.goodsType.toLowerCase();
    const prohibited = (listing.prohibitedGoods || []).some(
      (p) => p.toLowerCase().includes(gLower) || gLower.includes(p.toLowerCase())
    );
    if (prohibited) {
      return { score: -1, reasons: ['Prohibited goods conflict'] };
    }
    const allowed = (listing.allowedGoods || []).some(
      (a) => a.toLowerCase().includes(gLower) || gLower.includes(a.toLowerCase())
    );
    if (allowed || !(listing.allowedGoods?.length)) {
      score += 15;
      reasons.push(`Allows ${extracted.goodsType}`);
    }
  } else {
    score += 10;
  }

  // 4. Duration fit (up to 10 pts)
  if (extracted.durationDays) {
    if (!listing.minDurationDays || listing.minDurationDays <= extracted.durationDays) {
      score += 10;
    }
  } else {
    score += 5;
  }

  // 5. Budget & Returns & Trust bonus (up to 15 pts)
  if (extracted.maxBudget) {
    if (listing.rent <= extracted.maxBudget) score += 5;
  } else {
    score += 3;
  }

  if (extracted.requiresReturnsFriendly && listing.returnsFriendly) {
    score += 5;
    reasons.push('Returns-friendly');
  } else if (listing.returnsFriendly) {
    score += 2;
  }

  score += Math.min(5, Math.round(Number(listing.trustScore) || 0));

  return { score: Math.min(100, Math.max(0, score)), reasons };
}

/**
 * POST /api/ai/matchmaker (Feature 2.2 — Sreema)
 * Extracts structured requirements from Bangla/Banglish/English query,
 * ranks published listings from MongoDB, and attaches AI match explanations.
 */
async function matchmakerSearch(req, res) {
  const { query, language = 'both' } = req.body;
  const rateKey = `ai:match:${req.user?._id || req.ip}`;

  const extracted = await extractMatchmakerIntent(query, rateKey);

  const published = await Listing.find({
    status: 'published',
    availableArea: { $gt: 0 },
  })
    .populate('owner', 'name trustScore avatarUrl')
    .sort({ trustScore: -1, createdAt: -1 })
    .limit(40)
    .lean();

  const scored = published
    .map((listing) => {
      const { score, reasons } = scoreListingForIntent(listing, extracted);
      return { ...listing, matchScore: score, matchReasons: reasons };
    })
    .filter((l) => l.matchScore >= 0)
    .sort((a, b) => b.matchScore - a.matchScore || (b.trustScore || 0) - (a.trustScore || 0));

  const topCandidates = scored.slice(0, 6);

  let explanationsById = new Map();
  if (topCandidates.length > 0) {
    const explanations = await explainSpaceMatches({
      query,
      extracted,
      candidates: topCandidates,
      rateKey,
    });
    explanationsById = new Map(explanations.map((e) => [String(e.listingId), e]));
  }

  const matches = topCandidates.map((item) => {
    const exp = explanationsById.get(item._id.toString());
    return {
      listing: item,
      matchScore: item.matchScore,
      whyItFitsEn: exp?.whyItFitsEn || item.matchReasons.join(' · ') || 'Fits your storage criteria.',
      whyItFitsBn: exp?.whyItFitsBn || '',
    };
  });

  return res.json({
    success: true,
    data: {
      query,
      language,
      extracted,
      matches,
      totalPublished: published.length,
    },
  });
}

module.exports = {
  analyzeListing,
  matchmakerSearch,
};
