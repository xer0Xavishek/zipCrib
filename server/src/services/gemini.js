'use strict';
const { GoogleGenAI } = require('@google/genai');
const { GEMINI_API_KEY, GEMINI_MODEL } = require('../config/env');

const TIMEOUT_MS = 28000;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_CALLS = 15;
const rateBucket = new Map();

function enforceRateLimit(bucketKey = 'anonymous') {
  const now = Date.now();
  const timestamps = (rateBucket.get(bucketKey) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_CALLS) {
    const err = new Error('Too many AI requests. Please wait a minute and try again.');
    err.status = 429;
    throw err;
  }
  timestamps.push(now);
  rateBucket.set(bucketKey, timestamps);
}

function getClient() {
  if (!GEMINI_API_KEY) {
    const err = new Error('Gemini AI is not configured on the server (missing GEMINI_API_KEY).');
    err.status = 503;
    throw err;
  }
  const useVertex = String(process.env.GEMINI_VERTEXAI || '').toLowerCase() === 'true';
  return new GoogleGenAI(
    useVertex
      ? { vertexai: true, apiKey: GEMINI_API_KEY }
      : { apiKey: GEMINI_API_KEY }
  );
}

function parseJsonResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    const err = new Error('Gemini returned an unreadable JSON payload. Please try again.');
    err.status = 502;
    throw err;
  }
}

async function callGeminiJson({ contents, rateKey }) {
  enforceRateLimit(rateKey);
  const ai = getClient();
  const model = GEMINI_MODEL || 'gemini-3.5-flash-lite';

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.25,
          },
        }),
        new Promise((_, reject) =>
          setTimeout(() => {
            const timeoutErr = new Error('Gemini AI request timed out.');
            timeoutErr.status = 504;
            reject(timeoutErr);
          }, TIMEOUT_MS)
        ),
      ]);
      return parseJsonResponse(response.text);
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || '');
      const status = err?.status || err?.statusCode;
      const isTransient = status === 429 || status === 503 || /429|503|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(msg);
      if (attempt === 0 && isTransient) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      if (/PERMISSION_DENIED|403/i.test(msg)) {
        const wrapped = new Error(
          'Gemini API permission denied for the configured key/project. Verify billing or API enablement in Google Cloud / AI Studio.'
        );
        wrapped.status = 502;
        throw wrapped;
      }
      throw err;
    }
  }
  throw lastErr;
}

/**
 * Feature 2.1 — Analyze 1–4 space photos using Gemini Vision and draft
 * bilingual descriptions, area estimate, allowed goods, and physical risk flags.
 */
async function analyzeSpacePhotos({ imageParts, context = {}, rateKey }) {
  const prompt = [
    'You are an expert micro-warehousing inspector for ZipCrib in Dhaka, Bangladesh.',
    'Analyze the attached photo(s) of a ground-floor storage space.',
    `Optional host context: title="${context.title || ''}", neighborhood="${context.area || ''}", pricingUnit="${context.pricingUnit || 'per_month'}".`,
    'Return ONLY valid JSON matching this exact shape:',
    '{',
    '  "descriptionEn": "2-3 concise sentences describing floor condition, racks/shelving, lighting, courier parcel access, and security in English.",',
    '  "descriptionBn": "Natural, idiomatic 2-sentence Bangla (বাংলা) summary of the same storage space.",',
    '  "estimatedAreaSqFt": 150,',
    '  "recommendedGoods": ["Apparel", "Dry Goods"],',
    '  "risks": [',
    '    { "type": "dampness|waterlogging|ventilation|security|other", "severity": "low|medium|high", "note": "short observable note" }',
    '  ]',
    '}',
    'Rules:',
    '- estimatedAreaSqFt must be a realistic integer between 25 and 5000 based on visual cues.',
    '- recommendedGoods must contain 2-5 safe non-perishable e-commerce categories (e.g. Apparel, Footwear, Books, Electronics, Cosmetics, Packaged Parcels, Dry Goods). Never include Flammables or Perishables.',
    '- Always check carefully for signs of dampness/seepage, floor-level waterlogging risk, poor ventilation, or weak locks/grilles. If no visible issues appear, return low-severity preventive notes or an empty array.',
  ].join('\n');

  const parts = [
    { text: prompt },
    ...imageParts.map((img) => ({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64Data,
      },
    })),
  ];

  const raw = await callGeminiJson({
    contents: [{ role: 'user', parts }],
    rateKey,
  });

  const allowedRiskTypes = new Set(['dampness', 'waterlogging', 'ventilation', 'security', 'other']);
  const allowedSeverity = new Set(['low', 'medium', 'high']);

  return {
    descriptionEn: String(raw.descriptionEn || '').trim(),
    descriptionBn: String(raw.descriptionBn || '').trim(),
    estimatedAreaSqFt: Math.max(25, Math.min(5000, Math.round(Number(raw.estimatedAreaSqFt) || 120))),
    recommendedGoods: Array.isArray(raw.recommendedGoods)
      ? raw.recommendedGoods.map((g) => String(g).trim()).filter(Boolean).slice(0, 6)
      : [],
    risks: Array.isArray(raw.risks)
      ? raw.risks
          .map((r) => ({
            type: allowedRiskTypes.has(String(r.type).toLowerCase())
              ? String(r.type).toLowerCase()
              : 'other',
            severity: allowedSeverity.has(String(r.severity).toLowerCase())
              ? String(r.severity).toLowerCase()
              : 'low',
            note: String(r.note || '').trim().slice(0, 200),
          }))
          .filter((r) => r.note)
      : [],
  };
}

/**
 * Feature 2.2 — Parse Bangla / Banglish / English storage request into
 * structured search parameters.
 */
async function extractMatchmakerIntent(query, rateKey) {
  const prompt = [
    'You parse Bangladeshi e-commerce storage requests written in English, Bangla (বাংলা), or Banglish (romanized Bengali).',
    'Common Dhaka areas include: Mirpur, Mohammadpur, Uttara, Dhanmondi, Banani, Gulshan, Badda, Rampura, Motijheel, Jatrabari.',
    'Banglish vocabulary hints: "kapor"/"garments" = Apparel, "boi" = Books, "juta" = Footwear, "cosmetics"/"beauty" = Cosmetics, "gadget"/"mobile"/"electronics" = Electronics, "mash" = month (30 days), "din" = days, "soptaho" = week (7 days), "taka"/"tk" = BDT budget, "parcel rakhbo" = storage cartons/parcels.',
    'Estimate minSqFt sensibly from volume if sq ft is not explicitly mentioned (e.g., ~200 typical clothing parcels ≈ 100 sq ft, ~500 parcels ≈ 220 sq ft).',
    `User query: """${String(query || '').trim()}"""`,
    'Return ONLY valid JSON matching this shape:',
    '{',
    '  "area": "Mirpur" | null,',
    '  "minSqFt": 100 | null,',
    '  "goodsType": "Apparel" | null,',
    '  "durationDays": 30 | null,',
    '  "maxBudget": 8000 | null,',
    '  "requiresReturnsFriendly": false,',
    '  "estimatedVolumeNote": "short note explaining volume/duration interpretation",',
    '  "normalizedSummaryEn": "one-sentence summary in English",',
    '  "normalizedSummaryBn": "একটি বাক্যে বাংলায় সারাংশ"',
    '}',
  ].join('\n');

  const raw = await callGeminiJson({ contents: prompt, rateKey });
  return {
    area: raw.area ? String(raw.area).trim() : null,
    minSqFt: raw.minSqFt ? Math.max(10, Math.round(Number(raw.minSqFt))) : null,
    goodsType: raw.goodsType ? String(raw.goodsType).trim() : null,
    durationDays: raw.durationDays ? Math.max(1, Math.round(Number(raw.durationDays))) : null,
    maxBudget: raw.maxBudget ? Math.max(100, Math.round(Number(raw.maxBudget))) : null,
    requiresReturnsFriendly: Boolean(raw.requiresReturnsFriendly),
    estimatedVolumeNote: String(raw.estimatedVolumeNote || '').trim(),
    normalizedSummaryEn: String(raw.normalizedSummaryEn || '').trim(),
    normalizedSummaryBn: String(raw.normalizedSummaryBn || '').trim(),
  };
}

/**
 * Feature 2.2 (Step 2) — Generate brief bilingual match explanations for ranked candidates.
 */
async function explainSpaceMatches({ query, extracted, candidates, rateKey }) {
  if (!candidates.length) return [];

  const compactCandidates = candidates.map((c) => ({
    listingId: c._id.toString(),
    title: c.title,
    area: c.area,
    availableArea: c.availableArea,
    rent: c.rent,
    pricingUnit: c.pricingUnit,
    allowedGoods: c.allowedGoods,
    returnsFriendly: c.returnsFriendly,
    trustScore: c.trustScore,
    matchScore: c.matchScore,
  }));

  const prompt = [
    'Given the user request, extracted requirements, and ranked candidate storage spaces in Dhaka, write a concise 1-sentence reason why each space fits in both English and natural Bangla (বাংলা).',
    `User query: "${query}"`,
    `Extracted requirements: ${JSON.stringify(extracted)}`,
    `Candidates: ${JSON.stringify(compactCandidates)}`,
    'Return ONLY valid JSON:',
    '{ "explanations": [ { "listingId": "...", "whyItFitsEn": "...", "whyItFitsBn": "..." } ] }',
  ].join('\n');

  const raw = await callGeminiJson({ contents: prompt, rateKey });
  return Array.isArray(raw.explanations) ? raw.explanations : [];
}

/**
 * Feature 2.4 — Classify sentiment, extract the 4 Trust Score themes, and
 * detect abusive/spam/suspicious review content for Admin moderation.
 */
async function analyzeReview({ comment, overallRating, categories, rateKey }) {
  const prompt = [
    'You are a trust & safety moderator for ZipCrib, a B2B storage marketplace in Dhaka.',
    'Analyze this post-booking review (may be written in English, Bangla, or Banglish):',
    `Overall rating: ${overallRating}/5`,
    `Category ratings: ${JSON.stringify(categories)}`,
    `Review text: """${String(comment || '').trim()}"""`,
    'Return ONLY valid JSON matching this exact shape:',
    '{',
    '  "sentiment": "positive|neutral|negative",',
    '  "themes": ["cleanliness", "security", "communication", "punctuality"],',
    '  "isAbusive": false,',
    '  "isSuspicious": false,',
    '  "abuseReason": ""',
    '}',
    'Flag rules:',
    '- themes should list only relevant themes among cleanliness, security, communication, punctuality.',
    '- Set isAbusive=true for profanity, slurs, harassment, threats, or hate speech (in English, Bangla, or Banglish).',
    '- Set isSuspicious=true for spam links, phone numbers/emails trying to bypass platform, extortion, or extreme sentiment-rating contradiction (e.g. 5 stars with harsh insult, or gibberish).',
    '- If either flag is true, provide a concise human-readable abuseReason; otherwise keep abuseReason empty "".',
  ].join('\n');

  const raw = await callGeminiJson({ contents: prompt, rateKey });
  const allowedSentiment = new Set(['positive', 'neutral', 'negative']);
  const allowedThemes = new Set(['cleanliness', 'security', 'communication', 'punctuality']);

  return {
    sentiment: allowedSentiment.has(String(raw.sentiment).toLowerCase())
      ? String(raw.sentiment).toLowerCase()
      : 'neutral',
    themes: Array.isArray(raw.themes)
      ? raw.themes
          .map((t) => String(t).toLowerCase().trim())
          .filter((t) => allowedThemes.has(t))
      : [],
    isAbusive: Boolean(raw.isAbusive),
    isSuspicious: Boolean(raw.isSuspicious),
    abuseReason: String(raw.abuseReason || '').trim().slice(0, 300),
  };
}

module.exports = {
  analyzeSpacePhotos,
  extractMatchmakerIntent,
  explainSpaceMatches,
  analyzeReview,
};
