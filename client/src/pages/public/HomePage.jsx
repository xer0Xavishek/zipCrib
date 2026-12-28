import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Spinner,
  StarRating,
  TrustScoreRadar,
  useToast,
} from '../../components';
import HeroDotMatrix from '../../components/HeroDotMatrix';
import PublicLayout from '../../layouts/PublicLayout';
import { useAuth } from '../../context/AuthContext';
import { getWishlistApi, toggleWishlistApi } from '../../api/wishlist';
import {
  estimateEarningsApi,
  getCouriersApi,
  getFeaturedListingsApi,
  getSeasonalEventsApi,
} from '../../api/public';

const CATEGORY_CHIPS = [
  { label: 'Dry & flood-safe', slug: 'dry-flood-safe' },
  { label: 'Near courier hub', slug: 'near-courier-hub' },
  { label: 'Returns-friendly', slug: 'returns-friendly' },
  { label: 'Apparel-friendly', slug: 'apparel-friendly' },
  { label: 'Garage', slug: 'garage' },
];

const LAUNCH_AREAS = ['Mirpur', 'Mohammadpur', 'Uttara', 'Dhanmondi'];

const UNIT_LABELS = {
  per_shelf: 'per shelf',
  per_sqft: 'per sq ft',
  per_day: 'per day',
  per_month: 'per month',
};

const FAQ_ITEMS = [
  {
    q: 'How is ZipCrib different from renting a full commercial warehouse?',
    a: 'You rent only the shelves or square footage you need on idle ground floors in residential Dhaka neighborhoods—no multi-year leases or commercial overhead.',
  },
  {
    q: 'How are my security deposit and inventory protected?',
    a: 'Deposits are held separately through Stripe Checkout and settled only after check-out inspection. Every check-in and partial pickup creates an owner-confirmed QR ledger.',
  },
  {
    q: 'What goods are prohibited across all spaces?',
    a: 'Flammables, perishables, and illegal items are always prohibited and cannot be stored in any ZipCrib listing.',
  },
  {
    q: 'Can I search or generate agreements in Bangla?',
    a: 'Yes. The AI Matchmaker accepts English, Bangla, or Banglish, and AI Rental Agreements can be drafted in English, বাংলা, or both languages side-by-side.',
  },
];

/**
 * HomePage — ZipCrib public landing page following all 11 sections in order.
 * Dynamic lists (featured spaces, earnings estimate, seasonal demand, couriers)
 * are loaded from MongoDB via the Express API with zero hardcoded records.
 */
export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  // Compound search vs AI Matchmaker mode + state
  const [searchMode, setSearchMode] = useState('filters');
  const [whereArea, setWhereArea] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minSqFt, setMinSqFt] = useState('');
  const [goodsType, setGoodsType] = useState('');
  const [aiQuery, setAiQuery] = useState('');
  const [brokenImages, setBrokenImages] = useState(() => new Set());

  // Remote data from MongoDB
  const [featuredListings, setFeaturedListings] = useState([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [seasonalEvents, setSeasonalEvents] = useState([]);
  const [couriers, setCouriers] = useState([]);
  const [activeAreaTab, setActiveAreaTab] = useState('All');
  const [heartedIds, setHeartedIds] = useState(() => new Set());

  useEffect(() => {
    if (!user) {
      setHeartedIds(new Set());
      return;
    }
    getWishlistApi()
      .then((res) => setHeartedIds(new Set(res.data?.listingIds || [])))
      .catch(() => {});
  }, [user]);

  // How-it-works tab & FAQ state
  const [howTab, setHowTab] = useState('brand');
  const [openFaq, setOpenFaq] = useState(0);

  // Owner earnings estimator state
  const [estSqFt, setEstSqFt] = useState('150');
  const [estArea, setEstArea] = useState('Mirpur');
  const [estUnit, setEstUnit] = useState('per_month');
  const [estLoading, setEstLoading] = useState(false);
  const [estResult, setEstResult] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadLandingData() {
      const [listingsRes, eventsRes, couriersRes] = await Promise.allSettled([
        getFeaturedListingsApi(),
        getSeasonalEventsApi(),
        getCouriersApi(),
      ]);

      if (!active) return;

      if (listingsRes.status === 'fulfilled') {
        setFeaturedListings(listingsRes.value.data?.items || []);
      }
      setLoadingListings(false);

      if (eventsRes.status === 'fulfilled') {
        setSeasonalEvents(eventsRes.value.data?.items || []);
      }
      if (couriersRes.status === 'fulfilled') {
        setCouriers(couriersRes.value.data?.items || []);
      }
    }

    loadLandingData();
    return () => {
      active = false;
    };
  }, []);

  const availableAreas = useMemo(() => {
    const unique = Array.from(new Set(featuredListings.map((l) => l.area).filter(Boolean)));
    return ['All', ...unique];
  }, [featuredListings]);

  const visibleListings = useMemo(() => {
    if (activeAreaTab === 'All') return featuredListings;
    return featuredListings.filter((l) => l.area === activeAreaTab);
  }, [featuredListings, activeAreaTab]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (whereArea.trim()) params.set('area', whereArea.trim());
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (minSqFt) params.set('minSqFt', minSqFt);
    if (goodsType.trim()) params.set('goods', goodsType.trim());
    navigate(`/explore?${params.toString()}`);
  };

  const handleMatchmakerSubmit = (e) => {
    e.preventDefault();
    if (!aiQuery.trim()) {
      navigate('/matchmaker');
      return;
    }
    navigate(`/matchmaker?q=${encodeURIComponent(aiQuery.trim())}`);
  };

  const handleEstimateSubmit = async (e) => {
    e.preventDefault();
    setEstLoading(true);
    try {
      const res = await estimateEarningsApi({
        area: estArea,
        pricingUnit: estUnit,
        sqFt: Number(estSqFt) || 100,
      });
      setEstResult(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not calculate estimate');
    } finally {
      setEstLoading(false);
    }
  };

  const toggleHeart = async (id) => {
    setHeartedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    if (user) {
      try {
        const res = await toggleWishlistApi(id);
        toast.success(res.data?.saved ? 'Saved to wishlist' : 'Removed from wishlist');
      } catch {
        // ignore network hiccup on toggle
      }
    } else {
      toast.info('Sign in to save spaces permanently to your wishlist.');
    }
  };

  const formatDateShort = (iso) => {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  return (
    <PublicLayout>
      {/* ── 2. HERO (dot-matrix canvas + compound search + Banglish AI box) ── */}
      <section className="relative overflow-hidden border-b border-surface-alt bg-bg">
        <HeroDotMatrix />

        <div className="relative z-10 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <Badge variant="highlight" className="px-3.5 py-1 font-semibold shadow-sm">
              Dhaka Micro-Warehousing · BDT (৳)
            </Badge>
            <h1 className="mt-4 font-display text-4xl sm:text-5xl lg:text-6xl font-normal tracking-tight text-heading">
              Ground-floor storage right where your customers are.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-body">
              ZipCrib connects Dhaka homeowners with idle ground-floor rooms and garages to
              e-commerce &amp; f-commerce brands needing verified, affordable storage near courier hubs.
            </p>
          </div>

          {/* Unified Hero Search Card: Structured Filters or AI Matchmaker */}
          <div className="mx-auto mt-6 max-w-5xl rounded-card border border-surface-alt bg-white p-3.5 shadow-card">
            <div
              role="tablist"
              aria-label="Search mode"
              className="mb-3 inline-flex flex-wrap gap-1 rounded-lg border border-surface-alt bg-bg p-1"
            >
              <Button
                type="button"
                role="tab"
                id="tab-search-filters"
                size="sm"
                variant={searchMode === 'filters' ? 'primary' : 'ghost'}
                aria-selected={searchMode === 'filters'}
                aria-controls="panel-hero-search"
                onClick={() => setSearchMode('filters')}
              >
                Filter by area &amp; size
              </Button>
              <Button
                type="button"
                role="tab"
                id="tab-search-ai"
                size="sm"
                variant={searchMode === 'ai' ? 'primary' : 'ghost'}
                aria-selected={searchMode === 'ai'}
                aria-controls="panel-hero-search"
                onClick={() => setSearchMode('ai')}
              >
                AI Matchmaker (EN / বাংলা / Banglish)
              </Button>
            </div>

            <div
              id="panel-hero-search"
              role="tabpanel"
              aria-labelledby={searchMode === 'filters' ? 'tab-search-filters' : 'tab-search-ai'}
            >
              {searchMode === 'filters' ? (
                <form onSubmit={handleSearchSubmit} aria-label="Search storage spaces">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
                    <Select
                      label="Where"
                      value={whereArea}
                      onChange={(e) => setWhereArea(e.target.value)}
                      options={[
                        { value: '', label: 'Any Dhaka area' },
                        ...LAUNCH_AREAS.map((a) => ({ value: a, label: a })),
                      ]}
                    />
                    <Input
                      label="Move-in"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                    <Input
                      label="Move-out"
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                    <Input
                      label="Space (sq ft)"
                      type="number"
                      min="1"
                      placeholder="e.g. 120"
                      value={minSqFt}
                      onChange={(e) => setMinSqFt(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Input
                        label="Goods"
                        placeholder="Apparel, Cosmetics..."
                        value={goodsType}
                        onChange={(e) => setGoodsType(e.target.value)}
                        wrapperClassName="flex-1"
                      />
                      <Button type="submit" className="self-end shrink-0">
                        Search
                      </Button>
                    </div>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleMatchmakerSubmit}
                  aria-label="AI Space Matchmaker"
                  className="flex flex-col sm:flex-row gap-2.5 pt-1"
                >
                  <label htmlFor="ai-matchmaker-input" className="sr-only">
                    Describe what you need in English, বাংলা or Banglish
                  </label>
                  <input
                    id="ai-matchmaker-input"
                    type="text"
                    value={aiQuery}
                    onChange={(e) => setAiQuery(e.target.value)}
                    placeholder='Describe what you need (English, বাংলা or Banglish) — e.g. "Mirpur 10 e 150 sqft dry room lagbe"'
                    className="flex-1 rounded-lg border border-surface-alt bg-bg/50 px-3.5 py-2 text-sm text-heading font-bangla placeholder:text-body/70 focus:border-primary focus:outline-none"
                  />
                  <Button type="submit" className="shrink-0">
                    Ask AI Matchmaker
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── 3. CATEGORY CHIPS ───────────────────────────────────────────────── */}
      <section className="border-b border-surface-alt bg-white/70">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {CATEGORY_CHIPS.map((chip) => (
              <Link
                key={chip.slug}
                to={`/explore?category=${encodeURIComponent(chip.slug)}`}
                className="rounded-full border border-surface-alt bg-sage-tint/60 px-4 py-1.5 text-xs sm:text-sm font-medium text-heading hover:border-primary hover:bg-sage-tint transition-colors duration-150"
              >
                {chip.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── 4. FEATURED SPACES BY AREA (from MongoDB) ───────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-3xl text-heading">Featured spaces in Dhaka</h2>
            <p className="mt-1 text-sm text-body">
              Published ground-floor spaces loaded live from our marketplace.
            </p>
          </div>
          {availableAreas.length > 2 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter featured spaces by neighborhood">
              {availableAreas.map((areaName) => (
                <Button
                  key={areaName}
                  type="button"
                  size="sm"
                  variant={activeAreaTab === areaName ? 'primary' : 'ghost'}
                  aria-pressed={activeAreaTab === areaName}
                  onClick={() => setActiveAreaTab(areaName)}
                >
                  {areaName}
                </Button>
              ))}
            </div>
          )}
        </div>

        {loadingListings ? (
          <div className="flex justify-center py-14">
            <Spinner size="lg" className="text-primary" />
          </div>
        ) : visibleListings.length === 0 ? (
          <EmptyState
            title="No published spaces yet"
            description="Once Space Owners publish verified ground-floor listings, they will appear here by neighborhood."
            action={
              <Link to="/owner/spaces/new">
                <Button variant="secondary">List your space</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visibleListings.map((space) => {
              const coverPhoto = space.photos?.[0]?.url;
              const isHearted = heartedIds.has(space._id);
              return (
                <Card key={space._id} padding="none" hoverable className="overflow-hidden flex h-full flex-col">
                  <div className="relative aspect-[16/10] bg-sage-tint/40">
                    {coverPhoto && !brokenImages.has(space._id) ? (
                      <img
                        src={coverPhoto}
                        alt={`${space.title} — storage space in ${space.area}`}
                        loading="lazy"
                        onError={() =>
                          setBrokenImages((prev) => new Set(prev).add(space._id))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-body"
                        role="img"
                        aria-label={`Preview unavailable for ${space.title}`}
                      >
                        <svg className="h-7 w-7 text-primary/60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 4l9 6.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
                        </svg>
                        <span className="text-xs font-medium">Space photo pending</span>
                      </div>
                    )}
                    <div className="absolute top-3 left-3 pr-10 flex flex-wrap gap-1.5">
                      <Badge variant="sage">{space.area}</Badge>
                      {space.returnsFriendly && <Badge variant="highlight">Returns-friendly</Badge>}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleHeart(space._id)}
                      aria-label={isHearted ? 'Remove from wishlist' : 'Add to wishlist'}
                      className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-heading shadow-sm hover:bg-white transition-colors"
                    >
                      <svg
                        className={`h-4 w-4 ${isHearted ? 'fill-highlight text-highlight' : 'fill-none text-heading'}`}
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
                        />
                      </svg>
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4 gap-3">
                    <div>
                      <Link
                        to={`/listings/${space._id}`}
                        className="font-display text-lg text-heading hover:text-primary transition-colors line-clamp-1"
                      >
                        {space.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-body line-clamp-1">{space.address}</p>
                    </div>

                    <div className="flex items-center justify-between border-t border-surface-alt pt-3">
                      <p className="text-sm font-semibold text-heading">
                        ৳{Number(space.rent || 0).toLocaleString()}{' '}
                        <span className="font-normal text-xs text-body">
                          / {UNIT_LABELS[space.pricingUnit] || space.pricingUnit}
                        </span>
                      </p>
                      <StarRating value={space.trustScore || 0} showValue size="sm" />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* ── 5. HOW IT WORKS (Brand / Owner tabs) ────────────────────────────── */}
      <section className="border-y border-surface-alt bg-surface-alt/40">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="font-display text-3xl text-heading">How ZipCrib works</h2>
            <div role="tablist" aria-label="Workflow role" className="inline-flex gap-1 rounded-lg border border-surface-alt bg-white p-1">
              {[
                { id: 'brand', label: 'For Brands' },
                { id: 'owner', label: 'For Space Owners' },
              ].map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  role="tab"
                  size="sm"
                  variant={howTab === tab.id ? 'primary' : 'ghost'}
                  aria-selected={howTab === tab.id}
                  onClick={() => setHowTab(tab.id)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {(howTab === 'brand'
              ? [
                  {
                    step: '01',
                    title: 'Search or describe in Banglish',
                    body: 'Filter Dhaka neighborhoods on the map or type your storage need in plain Bangla, Banglish, or English.',
                  },
                  {
                    step: '02',
                    title: 'Accept agreement & pay securely',
                    body: 'Sign the bilingual rental agreement and pay rent plus a refundable security deposit via Stripe Checkout.',
                  },
                  {
                    step: '03',
                    title: 'Check in stock & track returns',
                    body: 'Schedule a handover slot, log SKUs with QR receipts, and receive failed-delivery return parcels cleanly.',
                  },
                ]
              : [
                  {
                    step: '01',
                    title: 'List idle ground-floor space',
                    body: 'Upload photos and let the AI Listing Assistant suggest descriptions, usable sq ft, and safety checks.',
                  },
                  {
                    step: '02',
                    title: 'Approve brands & handover times',
                    body: 'Review booking requests, sync handover slots with Google Calendar, and confirm incoming inventory.',
                  },
                  {
                    step: '03',
                    title: 'Earn monthly with seasonal rules',
                    body: 'Track occupancy and payouts on your dashboard, with optional price uplifts before Eid or Pohela Boishakh.',
                  },
                ]
            ).map((item) => (
              <Card key={item.step} className="h-full space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Step {item.step}
                </span>
                <h3 className="font-display text-xl text-heading">{item.title}</h3>
                <p className="text-sm text-body">{item.body}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── 6. OWNER EARNINGS ESTIMATOR (real DB aggregation) ───────────────── */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <Card padding="lg" className="grid grid-cols-1 md:grid-cols-2 gap-8 md:items-center">
          <div className="flex flex-col justify-center space-y-3">
            <div>
              <Badge variant="sage">Live Market Data</Badge>
            </div>
            <h2 className="font-display text-3xl text-heading">
              Estimate your monthly space earnings
            </h2>
            <p className="text-sm text-body">
              Rates are averaged directly from published ZipCrib listings in that neighborhood and pricing unit.
            </p>

            <div className="mt-2 rounded-xl border border-sage-fill/70 bg-sage-tint/45 p-4">
              {!estResult ? (
                <p className="text-xs leading-relaxed text-body">
                  Select your usable floor area, neighborhood, and pricing unit to preview typical monthly owner earnings from live Dhaka listings.
                </p>
              ) : estResult.count === 0 || estResult.estimatedMonthly === null ? (
                <p className="text-sm text-heading">
                  No published listings found in <strong>{estResult.area}</strong> for{' '}
                  <strong>{UNIT_LABELS[estResult.pricingUnit]}</strong> yet to compute an average.
                </p>
              ) : (
                <div className="space-y-1">
                  <p className="text-xs uppercase tracking-wider text-body">
                    Estimated monthly rate ({estResult.count} published{' '}
                    {estResult.count === 1 ? 'listing' : 'listings'} in {estResult.area})
                  </p>
                  <p className="font-display text-3xl text-heading">
                    ৳{Number(estResult.estimatedMonthly).toLocaleString()} / month
                  </p>
                  <p className="text-xs text-body">
                    Area average: ৳{Number(estResult.avgRent).toLocaleString()} ({UNIT_LABELS[estResult.pricingUnit]})
                  </p>
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleEstimateSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Usable area (sq ft)"
              type="number"
              min="10"
              required
              value={estSqFt}
              onChange={(e) => setEstSqFt(e.target.value)}
            />
            <Select
              label="Area"
              value={estArea}
              onChange={(e) => setEstArea(e.target.value)}
              options={LAUNCH_AREAS.map((a) => ({ value: a, label: a }))}
            />
            <Select
              label="Pricing unit"
              value={estUnit}
              onChange={(e) => setEstUnit(e.target.value)}
              wrapperClassName="sm:col-span-2"
              options={[
                { value: 'per_month', label: 'Per month (whole space)' },
                { value: 'per_sqft', label: 'Per sq ft' },
                { value: 'per_shelf', label: 'Per shelf' },
                { value: 'per_day', label: 'Per day' },
              ]}
            />
            <div className="sm:col-span-2">
              <Button type="submit" loading={estLoading} className="w-full">
                Calculate from live listings
              </Button>
            </div>
          </form>
        </Card>
      </section>

      {/* ── 7. AI SHOWCASE ──────────────────────────────────────────────────── */}
      <section className="border-y border-surface-alt bg-surface-alt/40">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl text-heading">Built-in Gemini AI assistance</h2>
              <p className="mt-1 text-sm text-body">
                Server-side AI tools that speed up onboarding while keeping humans in control.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-surface-alt bg-white px-3 py-1 text-xs text-heading">
              <span>Output languages:</span>
              <span className="font-semibold">English</span>
              <span>·</span>
              <span className="font-bangla font-semibold">বাংলা</span>
              <span>·</span>
              <span className="font-semibold">Both</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                title: 'AI Listing Assistant',
                desc: 'Upload room photos and get bilingual descriptions, usable-area suggestions, suitable goods, and advisory dampness/security flags.',
              },
              {
                title: 'AI Space Matchmaker',
                desc: 'Understands free-text Bangla, Banglish, and English queries, shows editable requirement chips, and explains why each listing fits.',
              },
              {
                title: 'AI Rental Agreement Generator',
                desc: 'Fills fixed storage agreement clauses in plain English, বাংলা, or both, locks hashes on mutual acceptance, and exports PDFs.',
              },
            ].map((item) => (
              <Card key={item.title} className="h-full space-y-2">
                <h3 className="font-display text-xl text-heading">{item.title}</h3>
                <p className="text-sm text-body">{item.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── 8. TRUST SECTION ────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <Card className="lg:col-span-5 flex flex-col items-center text-center">
            <Badge variant="sage">Sample Trust Breakdown</Badge>
            <TrustScoreRadar
              cleanliness={4.8}
              security={4.6}
              communication={4.9}
              punctuality={4.5}
              size={250}
              className="mt-2"
            />
            <p className="text-xs text-body mt-1">
              Illustration of how category ratings build each space&apos;s Zip Trust Score.
            </p>
          </Card>

          <div className="lg:col-span-7 space-y-5">
            <h2 className="font-display text-3xl text-heading">
              Accountability from handover to check-out
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  title: 'Deposit Protection',
                  text: 'Refundable deposits are settled via Stripe only after check-out inspection, with 48h dispute protection.',
                },
                {
                  title: 'Bilingual Agreements',
                  text: 'Version-hashed working agreements signed by both owner and brand before inventory arrives.',
                },
                {
                  title: 'Inventory Logs',
                  text: 'Owner-confirmed SKU check-ins, QR receipts, partial pick-up ledgers, and return parcel tracking.',
                },
              ].map((pillar) => (
                <Card key={pillar.title} padding="sm" className="h-full space-y-1.5">
                  <h3 className="text-sm font-semibold text-heading">{pillar.title}</h3>
                  <p className="text-xs text-body leading-relaxed">{pillar.text}</p>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── 9. SEASONAL DEMAND STRIP (hidden if collection empty) ─────────────── */}
      {seasonalEvents.length > 0 && (
        <section className="border-t border-surface-alt bg-sage-tint/35">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <h2 className="font-display text-2xl text-heading">Seasonal storage demand</h2>
              <p className="text-xs text-body">Peak retail periods tracked for smart capacity planning</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {seasonalEvents.map((ev) => (
                <Card key={ev._id} padding="sm" className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-heading">{ev.name}</h3>
                    <Badge variant="highlight">+{ev.upliftPercent}%</Badge>
                  </div>
                  <p className="text-xs text-body">
                    {formatDateShort(ev.startDate)} – {formatDateShort(ev.endDate)}
                  </p>
                  {ev.description && <p className="text-xs text-body">{ev.description}</p>}
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── 10. COURIER COVERAGE STRIP (text only, hidden if empty) ──────────── */}
      {couriers.length > 0 && (
        <section className="border-t border-surface-alt bg-white/70">
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-body">
              Courier Coverage Supported
            </span>
            <ul className="flex flex-wrap items-center justify-center gap-3">
              {couriers.map((c) => (
                <li
                  key={c._id}
                  className="rounded-full border border-surface-alt bg-bg px-4 py-1.5 text-sm font-medium text-heading"
                >
                  {c.name}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ── 11. FAQ ACCORDION (+ PublicLayout Footer) ───────────────────────── */}
      <section className="border-t border-surface-alt mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <h2 className="font-display text-3xl text-heading text-center mb-6">
          Frequently asked questions
        </h2>
        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <Card key={item.q} padding="none" className="overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-heading hover:bg-sage-tint/30 transition-colors"
                >
                  <span>{item.q}</span>
                  <span className="ml-4 text-primary text-lg leading-none" aria-hidden="true">
                    {isOpen ? '−' : '+'}
                  </span>
                </button>
                {isOpen && (
                  <div className="border-t border-surface-alt px-5 py-3.5 text-sm text-body">
                    {item.a}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </PublicLayout>
  );
}
