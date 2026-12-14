import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Spinner,
  StarRating,
  useToast,
} from '../../components';
import { runMatchmakerApi } from '../../api/ai';
import PublicLayout from '../../layouts/PublicLayout';

const SAMPLE_QUERIES = [
  'mirpur e 200 ta parcel rakhbo, kapor',
  'ধানমন্ডিতে ১০০ স্কয়ার ফিট ইলেকট্রনিক্স রাখার জায়গা',
  'uttara near courier hub returns friendly under 8000 tk for 2 months',
];

const UNIT_LABELS = {
  per_shelf: 'per shelf',
  per_sqft: 'per sq ft',
  per_day: 'per day',
  per_month: 'per month',
};

/**
 * MatchmakerPage — Feature 2.2 (Sreema Roy).
 * Parses Bangla, Banglish, or English storage requests via Gemini AI into
 * structured requirements, ranks matching spaces in MongoDB, and displays
 * per-listing explanations.
 */
export default function MatchmakerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const initialQ = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [language, setLanguage] = useState('both'); // 'en' | 'bn' | 'both'
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const executeSearch = useCallback(
    async (text, langOverride) => {
      const trimmed = String(text || '').trim();
      if (trimmed.length < 3) {
        toast.error('Please enter at least 3 characters describing what you need to store.');
        return;
      }

      setLoading(true);
      setErrorMsg('');
      try {
        const res = await runMatchmakerApi({
          query: trimmed,
          language: langOverride || language,
        });
        setResult(res.data || null);
      } catch (err) {
        const msg = err.response?.data?.message || 'AI Matchmaker could not process your query';
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [language, toast]
  );

  useEffect(() => {
    if (initialQ.trim().length >= 3) {
      executeSearch(initialQ);
    }
    // Run once when landing with ?q=...
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSearchParams(query.trim() ? { q: query.trim() } : {});
    executeSearch(query);
  };

  const handleSampleClick = (sample) => {
    setQuery(sample);
    setSearchParams({ q: sample });
    executeSearch(sample);
  };

  const extracted = result?.extracted;
  const matches = result?.matches || [];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8 space-y-6">
        {/* Hero header + form */}
        <Card className="space-y-5 bg-white">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <Badge variant="sage">AI Space Matchmaker · English / বাংলা / Banglish</Badge>
              <h1 className="font-display text-3xl sm:text-4xl text-heading">
                Describe what you want to store in your own words
              </h1>
              <p className="text-sm text-body max-w-2xl">
                Write naturally in English, Bangla, or Banglish—Gemini extracts your Dhaka area,
                estimated sq ft, goods category, duration, and ranks live verified spaces.
              </p>
            </div>

            {/* Output language chip */}
            <div className="flex items-center gap-1 rounded-full border border-surface-alt bg-bg p-1 shrink-0 self-start">
              {[
                { id: 'en', label: 'English' },
                { id: 'bn', label: 'বাংলা' },
                { id: 'both', label: 'Both' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLanguage(opt.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    language === opt.id
                      ? 'bg-primary text-white'
                      : 'text-heading hover:bg-surface-alt/70'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <Input
              aria-label="Describe your storage request"
              placeholder='e.g. "mirpur e 200 ta parcel rakhbo, kapor"'
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              wrapperClassName="flex-1"
            />
            <Button type="submit" loading={loading} className="shrink-0">
              Match Spaces with AI
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-body font-medium">Try examples:</span>
            {SAMPLE_QUERIES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => handleSampleClick(sample)}
                className="rounded-full border border-sage-fill bg-sage-tint/40 px-3 py-1 text-heading hover:bg-sage-tint transition-colors font-bangla"
              >
                {sample}
              </button>
            ))}
          </div>
        </Card>

        {/* Loading state */}
        {loading && (
          <Card className="flex flex-col items-center justify-center py-14 gap-3">
            <Spinner size="lg" className="text-primary" />
            <p className="text-sm text-heading font-medium">
              Parsing your Bangla/Banglish requirements and ranking Dhaka spaces...
            </p>
          </Card>
        )}

        {/* Error state */}
        {!loading && errorMsg && (
          <Card className="border-error/40 bg-error/10 text-sm text-error" role="alert">
            {errorMsg}
          </Card>
        )}

        {/* Extracted requirement breakdown + ranked results */}
        {!loading && result && (
          <div className="space-y-6">
            {extracted && (
              <Card className="space-y-3 border-sage-fill bg-sage-tint/25">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl text-heading">
                    Understood Requirements
                  </h2>
                  <Link
                    to={`/explore?${new URLSearchParams({
                      ...(extracted.area ? { area: extracted.area } : {}),
                      ...(extracted.minSqFt ? { minSize: String(extracted.minSqFt) } : {}),
                      ...(extracted.goodsType ? { goods: extracted.goodsType } : {}),
                      ...(extracted.requiresReturnsFriendly ? { returnsFriendly: 'true' } : {}),
                    }).toString()}`}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Open in Map Explorer →
                  </Link>
                </div>

                {(language === 'en' || language === 'both') && extracted.normalizedSummaryEn && (
                  <p className="text-sm text-heading">{extracted.normalizedSummaryEn}</p>
                )}
                {(language === 'bn' || language === 'both') && extracted.normalizedSummaryBn && (
                  <p className="text-sm text-heading font-bangla">{extracted.normalizedSummaryBn}</p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Badge variant="sage">
                    Area: {extracted.area || 'Any Dhaka area'}
                  </Badge>
                  <Badge variant="sage">
                    Volume / Space: {extracted.minSqFt ? `${extracted.minSqFt}+ sq ft` : 'Flexible'}
                  </Badge>
                  <Badge variant="sage">
                    Goods: {extracted.goodsType || 'General dry goods'}
                  </Badge>
                  {extracted.durationDays && (
                    <Badge variant="sage">Duration: {extracted.durationDays} days</Badge>
                  )}
                  {extracted.maxBudget && (
                    <Badge variant="sage">Budget: ≤ ৳{extracted.maxBudget.toLocaleString()}</Badge>
                  )}
                  {extracted.requiresReturnsFriendly && (
                    <Badge variant="highlight">Returns-friendly required</Badge>
                  )}
                </div>

                {extracted.estimatedVolumeNote && (
                  <p className="text-xs text-body">{extracted.estimatedVolumeNote}</p>
                )}
              </Card>
            )}

            {matches.length === 0 ? (
              <EmptyState
                title="No matching published spaces found"
                description="Try broadening the neighborhood or lowering the requested area, or browse all spaces on the Explore map."
                action={
                  <Link to="/explore">
                    <Button variant="secondary">Browse All Spaces</Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {matches.map(({ listing, matchScore, whyItFitsEn, whyItFitsBn }) => (
                  <Card
                    key={listing._id}
                    padding="none"
                    className="flex h-full flex-col justify-between gap-4 overflow-hidden"
                  >
                    <div>
                      <Link to={`/listings/${listing._id}`} className="block relative aspect-[16/10] bg-surface-alt/60">
                        {listing.photos?.[0]?.url ? (
                          <img
                            src={listing.photos[0].url}
                            alt={listing.title}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-body">
                            No photo
                          </div>
                        )}
                        <span className="absolute top-3 left-3 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white shadow-sm">
                          {matchScore}% Match
                        </span>
                      </Link>

                      <div className="p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="sage">{listing.area}</Badge>
                          <StarRating value={listing.trustScore || 0} showValue />
                        </div>

                        <Link
                          to={`/listings/${listing._id}`}
                          className="block font-display text-xl text-heading hover:text-primary"
                        >
                          {listing.title}
                        </Link>

                        <p className="text-xs text-body">
                          <strong>৳{Number(listing.rent).toLocaleString()}</strong>{' '}
                          {UNIT_LABELS[listing.pricingUnit] || 'per month'} ·{' '}
                          {listing.availableArea} sq ft available
                        </p>

                        <div className="rounded-lg border border-sage-fill/60 bg-sage-tint/30 p-3 space-y-1.5 text-xs">
                          <p className="font-semibold text-heading">Why it fits</p>
                          {(language === 'en' || language === 'both') && whyItFitsEn && (
                            <p className="text-body">{whyItFitsEn}</p>
                          )}
                          {(language === 'bn' || language === 'both') && whyItFitsBn && (
                            <p className="text-heading font-bangla">{whyItFitsBn}</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-0">
                      <Link to={`/listings/${listing._id}`}>
                        <Button className="w-full" size="sm">
                          Inspect &amp; Request Space
                        </Button>
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
