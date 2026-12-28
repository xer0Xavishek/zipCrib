import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  MapView,
  Modal,
  Pagination,
  Select,
  Spinner,
  StarRating,
  useToast,
} from '../../components';
import { searchPlacesApi } from '../../api/geo';
import { searchListingsApi } from '../../api/listings';
import {
  createSavedSearchApi,
  getWishlistApi,
  toggleWishlistApi,
} from '../../api/wishlist';
import { useAuth } from '../../context/AuthContext';
import { DHAKA_CENTER } from '../../utils/leafletSetup';
import PublicLayout from '../../layouts/PublicLayout';

const UNIT_LABELS = {
  per_shelf: 'per shelf',
  per_sqft: 'per sq ft',
  per_day: 'per day',
  per_month: 'per month',
};

function approxRadiusKm(center, bounds) {
  if (!center || !bounds) return 5;
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bounds.north - center.lat);
  const dLng = toRad(bounds.east - center.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(center.lat)) * Math.cos(toRad(bounds.north)) * Math.sin(dLng / 2) ** 2;
  const km = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(1, Math.min(50, Math.round(km)));
}

/**
 * ExplorePage — Airbnb-style split view: filter bar + results list on the left,
 * interactive Leaflet map with BDT PricePins on the right.
 * All filters stay synced with the URL query string.
 */
export default function ExplorePage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [heartedIds, setHeartedIds] = useState(() => new Set());
  const [compareIds, setCompareIds] = useState([]);
  const [brokenImages, setBrokenImages] = useState(() => new Set());
  const [savingSearch, setSavingSearch] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveSearchName, setSaveSearchName] = useState('');

  useEffect(() => {
    if (!user) {
      setHeartedIds(new Set());
      return;
    }
    getWishlistApi()
      .then((res) => setHeartedIds(new Set(res.data?.listingIds || [])))
      .catch(() => {});
  }, [user]);

  const handleToggleWishlist = async (e, id) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.info('Sign in to save spaces to your wishlist.');
      return;
    }
    setHeartedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    try {
      const res = await toggleWishlistApi(id);
      toast.success(res.data?.saved ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch {
      // ignore error
    }
  };

  const handleToggleCompare = (id) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        toast.info('Select up to 3 listings to compare');
        return prev;
      }
      return [...prev, id];
    });
  };

  const openSaveSearchModal = () => {
    if (!user) {
      toast.info('Sign in as a Brand to save search alerts.');
      return;
    }
    const defaultName =
      [area || q || 'Dhaka', goods, minSize && `${minSize}+ sqft`].filter(Boolean).join(' · ') ||
      'Custom Space Alert';
    setSaveSearchName(defaultName);
    setSaveModalOpen(true);
  };

  const handleSaveCurrentSearch = async (e) => {
    e.preventDefault();
    if (!saveSearchName.trim()) return;
    setSavingSearch(true);
    try {
      await createSavedSearchApi({
        name: saveSearchName.trim(),
        filters: {
          area: area || q,
          minPrice: minPrice ? Number(minPrice) : null,
          maxPrice: maxPrice ? Number(maxPrice) : null,
          minSize: minSize ? Number(minSize) : null,
          goods,
          pricingUnit,
          returnsFriendly,
        },
        alertsEnabled: true,
      });
      setSaveModalOpen(false);
      toast.success('Search saved! You will get an alert when matching spaces publish.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save search');
    } finally {
      setSavingSearch(false);
    }
  };

  // Read filters from URL query string (supporting HomePage's minSqFt alias)
  const q = searchParams.get('q') || '';
  const area = searchParams.get('area') || '';
  const latParam = searchParams.get('lat') || '';
  const lngParam = searchParams.get('lng') || '';
  const radiusKm = searchParams.get('radiusKm') || '10';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minSize = searchParams.get('minSize') || searchParams.get('minSqFt') || '';
  const maxSize = searchParams.get('maxSize') || '';
  const goods = searchParams.get('goods') || '';
  const pricingUnit = searchParams.get('pricingUnit') || '';
  const returnsFriendly = searchParams.get('returnsFriendly') === 'true';
  const category = searchParams.get('category') || '';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const sort = searchParams.get('sort') || 'newest';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));

  // Local UI state
  const [placeInput, setPlaceInput] = useState(area || q || '');
  const [placeSuggestions, setPlaceSuggestions] = useState([]);
  const [searchingPlace, setSearchingPlace] = useState(false);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [hoveredId, setHoveredId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [mobileView, setMobileView] = useState('list'); // 'list' | 'map'

  // Pending map move for "Search this area"
  const [pendingBounds, setPendingBounds] = useState(null);
  const skipNextMoveRef = useRef(true);

  const updateParams = useCallback(
    (patch, resetPage = true) => {
      const next = new URLSearchParams(searchParams);
      Object.entries(patch).forEach(([key, val]) => {
        if (val === '' || val === null || val === undefined || val === false) {
          next.delete(key);
        } else {
          next.set(key, String(val));
        }
      });
      if (resetPage) next.delete('page');
      // Normalize legacy HomePage alias if present
      if (patch.minSize !== undefined) next.delete('minSqFt');
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  // Fetch matching published spaces whenever URL query parameters change
  useEffect(() => {
    let active = true;
    setLoading(true);

    const apiParams = {
      q,
      area,
      lat: latParam,
      lng: lngParam,
      radiusKm: latParam && lngParam ? radiusKm : '',
      minPrice,
      maxPrice,
      minSize,
      maxSize,
      goods,
      pricingUnit,
      returnsFriendly: returnsFriendly ? 'true' : '',
      category,
      startDate,
      endDate,
      sort,
      page,
      limit: 12,
    };

    // Strip empty keys so URL/API requests stay clean
    Object.keys(apiParams).forEach((k) => {
      if (apiParams[k] === '' || apiParams[k] === undefined) delete apiParams[k];
    });

    searchListingsApi(apiParams)
      .then((res) => {
        if (!active) return;
        setItems(res.data?.items || []);
        setTotal(res.data?.total || 0);
        setTotalPages(res.data?.totalPages || 1);
      })
      .catch((err) => {
        if (active) toast.error(err.response?.data?.message || 'Failed to search spaces');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    q,
    area,
    latParam,
    lngParam,
    radiusKm,
    minPrice,
    maxPrice,
    minSize,
    maxSize,
    goods,
    pricingUnit,
    returnsFriendly,
    category,
    startDate,
    endDate,
    sort,
    page,
    toast,
  ]);

  // Submit-only Nominatim place search (never fires per keystroke)
  const handlePlaceSearchSubmit = async (e) => {
    e.preventDefault();
    const cleaned = placeInput.trim();
    if (!cleaned) {
      updateParams({ area: '', q: '', lat: '', lng: '' });
      setPlaceSuggestions([]);
      return;
    }
    if (cleaned.length < 2) return;

    setSearchingPlace(true);
    try {
      const res = await searchPlacesApi(cleaned);
      const suggestions = res.data?.items || [];
      setPlaceSuggestions(suggestions);
      if (suggestions.length === 0) {
        // Fall back to filtering by text/area in MongoDB
        updateParams({ q: cleaned, area: '', lat: '', lng: '' });
      }
    } catch {
      updateParams({ q: cleaned, area: '', lat: '', lng: '' });
    } finally {
      setSearchingPlace(false);
    }
  };

  const handleSelectPlace = (place) => {
    setPlaceInput(place.area || place.displayName);
    setPlaceSuggestions([]);
    skipNextMoveRef.current = true;
    setPendingBounds(null);
    updateParams({
      lat: place.lat.toFixed(5),
      lng: place.lng.toFixed(5),
      radiusKm: radiusKm || '5',
      area: '',
      q: '',
    });
  };

  const handleSearchThisArea = () => {
    if (!pendingBounds) return;
    skipNextMoveRef.current = true;
    const { center, bounds } = pendingBounds;
    const nextRadius = approxRadiusKm(center, bounds);
    setPendingBounds(null);
    updateParams({
      lat: center.lat.toFixed(5),
      lng: center.lng.toFixed(5),
      radiusKm: nextRadius,
      area: '',
      q: '',
    });
  };

  const handleResetFilters = () => {
    setPlaceInput('');
    setPlaceSuggestions([]);
    setPendingBounds(null);
    setSearchParams(new URLSearchParams());
  };

  const mapCenter = useMemo(() => {
    if (latParam && lngParam) {
      return [Number(latParam), Number(lngParam)];
    }
    const first = items.find((i) => i.location?.coordinates?.length === 2);
    if (first) {
      return [first.location.coordinates[1], first.location.coordinates[0]];
    }
    return DHAKA_CENTER;
  }, [latParam, lngParam, items]);

  const mapMarkers = useMemo(
    () =>
      items
        .filter((i) => i.location?.coordinates?.length === 2)
        .map((item) => ({
          id: item._id,
          lat: item.location.coordinates[1],
          lng: item.location.coordinates[0],
          price: item.rent,
          title: item.title,
          active: item._id === hoveredId || item._id === selectedId,
          availableNow: item.availableArea > 0,
          popupContent: (
            <div className="w-48 space-y-1.5">
              {item.photos?.[0]?.url && !brokenImages.has(item._id) && (
                <img
                  src={item.photos[0].url}
                  alt={`${item.title} — storage space in ${item.area}`}
                  onError={() => setBrokenImages((prev) => new Set(prev).add(item._id))}
                  className="h-24 w-full rounded-lg object-cover"
                />
              )}
              <p className="font-semibold text-xs text-heading line-clamp-1">{item.title}</p>
              <p className="text-[11px] text-body">
                {item.area} · {item.availableArea} sq ft
              </p>
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-xs font-bold text-heading">
                  ৳{Number(item.rent || 0).toLocaleString()}
                </span>
                <Link
                  to={`/listings/${item._id}`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  View →
                </Link>
              </div>
            </div>
          ),
        })),
    [items, hoveredId, selectedId]
  );

  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
        {/* Top Mobile Toggle + Active Summary */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl text-heading">
              Explore storage spaces
            </h1>
            <p className="text-xs sm:text-sm text-body">
              {loading
                ? 'Searching published Dhaka spaces...'
                : `${total} ${total === 1 ? 'space' : 'spaces'} available`}
              {area ? ` in ${area}` : ''}
              {category ? ` · ${category}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <Button
              size="sm"
              variant={mobileView === 'list' ? 'primary' : 'secondary'}
              onClick={() => setMobileView('list')}
            >
              List ({items.length})
            </Button>
            <Button
              size="sm"
              variant={mobileView === 'map' ? 'primary' : 'secondary'}
              onClick={() => setMobileView('map')}
            >
              Map
            </Button>
          </div>
        </div>

        {/* Split Layout: Left Filters + List, Right Sticky Map */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Filters + Results */}
          <div
            className={`lg:col-span-7 space-y-5 ${
              mobileView === 'map' ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* Filter bar */}
            <Card className="space-y-4">
              {/* Place / Geo Search (submit-only) */}
              <form onSubmit={handlePlaceSearchSubmit} className="flex flex-col sm:flex-row gap-2">
                <Input
                  aria-label="Search neighborhood or place"
                  placeholder="Search area or place (e.g. Mirpur 10, Uttara, Dhanmondi)..."
                  value={placeInput}
                  onChange={(e) => setPlaceInput(e.target.value)}
                  wrapperClassName="flex-1"
                />
                <Button type="submit" loading={searchingPlace} className="shrink-0">
                  Find place
                </Button>
              </form>

              {placeSuggestions.length > 0 && (
                <ul className="divide-y divide-surface-alt rounded-xl border border-surface-alt bg-bg/40">
                  {placeSuggestions.map((place, idx) => (
                    <li key={`${place.lat}-${place.lng}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectPlace(place)}
                        className="w-full px-3 py-2 text-left text-xs text-heading hover:bg-sage-tint/50"
                      >
                        {place.displayName}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {/* Numeric & attribute filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <Select
                  label="Radius"
                  value={radiusKm}
                  disabled={!latParam || !lngParam}
                  onChange={(e) => updateParams({ radiusKm: e.target.value })}
                  options={[
                    { value: '2', label: 'Within 2 km' },
                    { value: '5', label: 'Within 5 km' },
                    { value: '10', label: 'Within 10 km' },
                    { value: '25', label: 'Within 25 km' },
                  ]}
                />
                <Input
                  label="Min rent (৳)"
                  type="number"
                  min="0"
                  placeholder="0"
                  value={minPrice}
                  onChange={(e) => updateParams({ minPrice: e.target.value })}
                />
                <Input
                  label="Max rent (৳)"
                  type="number"
                  min="0"
                  placeholder="Any"
                  value={maxPrice}
                  onChange={(e) => updateParams({ maxPrice: e.target.value })}
                />
                <Input
                  label="Min sq ft"
                  type="number"
                  min="1"
                  placeholder="Any"
                  value={minSize}
                  onChange={(e) => updateParams({ minSize: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <Select
                  label="Pricing unit"
                  value={pricingUnit}
                  onChange={(e) => updateParams({ pricingUnit: e.target.value })}
                  options={[
                    { value: '', label: 'Any unit' },
                    { value: 'per_month', label: 'Per month' },
                    { value: 'per_sqft', label: 'Per sq ft' },
                    { value: 'per_shelf', label: 'Per shelf' },
                    { value: 'per_day', label: 'Per day' },
                  ]}
                />
                <Input
                  label="Goods type"
                  placeholder="Apparel, Books..."
                  value={goods}
                  onChange={(e) => updateParams({ goods: e.target.value })}
                />
                <Select
                  label="Sort by"
                  value={sort}
                  onChange={(e) => updateParams({ sort: e.target.value })}
                  options={[
                    { value: 'newest', label: 'Newest' },
                    { value: 'price_asc', label: 'Price: Low to High' },
                    { value: 'price_desc', label: 'Price: High to Low' },
                    { value: 'rating', label: 'Highest Trust Score' },
                    ...(latParam && lngParam ? [{ value: 'distance', label: 'Nearest first' }] : []),
                  ]}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-surface-alt">
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-heading cursor-pointer">
                  <input
                    type="checkbox"
                    checked={returnsFriendly}
                    onChange={(e) => updateParams({ returnsFriendly: e.target.checked })}
                    className="h-4 w-4 rounded accent-primary"
                  />
                  <span>Returns-friendly only</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={openSaveSearchModal}
                  >
                    Save Search Alert
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={handleResetFilters}>
                    Clear filters
                  </Button>
                </div>
              </div>
            </Card>

            {compareIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-sage-tint/50 px-4 py-2.5 text-sm">
                <span className="font-medium text-heading">
                  {compareIds.length}/3 spaces selected to compare
                </span>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setCompareIds([])}>
                    Clear
                  </Button>
                  <Link to={`/brand/wishlist?compare=${compareIds.join(',')}`}>
                    <Button size="sm">Compare Now</Button>
                  </Link>
                </div>
              </div>
            )}

            {/* Results grid */}
            {loading ? (
              <div className="flex justify-center py-16">
                <Spinner size="lg" className="text-primary" />
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                title="No matching storage spaces found"
                description="Try widening your search radius, clearing filters, or describing what you need in Bangla or Banglish with the AI Matchmaker."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {latParam && lngParam && (
                      <Button
                        variant="secondary"
                        onClick={() => updateParams({ radiusKm: '25' })}
                      >
                        Widen radius to 25 km
                      </Button>
                    )}
                    <Button variant="ghost" onClick={handleResetFilters}>
                      Reset filters
                    </Button>
                    <Link to="/matchmaker">
                      <Button>Try AI Matchmaker</Button>
                    </Link>
                  </div>
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {items.map((item) => {
                  const isHighlighted = item._id === hoveredId || item._id === selectedId;
                  const coverUrl = item.photos?.[0]?.url;
                  return (
                    <Card
                      key={item._id}
                      padding="none"
                      hoverable
                      onMouseEnter={() => setHoveredId(item._id)}
                      onMouseLeave={() => setHoveredId(null)}
                      className={`overflow-hidden flex h-full flex-col ${
                        isHighlighted ? 'border-primary ring-2 ring-primary/30' : ''
                      }`}
                    >
                      <Link
                        to={`/listings/${item._id}`}
                        className="block relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-sage-tint/40"
                      >
                        {coverUrl && !brokenImages.has(item._id) ? (
                          <img
                            src={coverUrl}
                            alt={`${item.title} — storage space in ${item.area}`}
                            loading="lazy"
                            onError={() =>
                              setBrokenImages((prev) => new Set(prev).add(item._id))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-full w-full flex-col items-center justify-center gap-1 text-body"
                            role="img"
                            aria-label={`Photo unavailable for ${item.title}`}
                          >
                            <svg
                              className="h-6 w-6 text-primary/60"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              aria-hidden="true"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M3 10.5L12 4l9 6.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z"
                              />
                            </svg>
                            <span className="text-xs font-medium">Photo pending</span>
                          </div>
                        )}
                        <div className="absolute top-3 left-3 pr-3 flex flex-wrap gap-1.5">
                          <Badge variant="sage">{item.area}</Badge>
                          {item.returnsFriendly && (
                            <Badge variant="highlight">Returns-friendly</Badge>
                          )}
                        </div>
                      </Link>

                      <div className="flex flex-1 flex-col justify-between p-4 gap-2.5">
                        <div className="min-h-[4.25rem]">
                          <Link
                            to={`/listings/${item._id}`}
                            className="font-display text-lg text-heading hover:text-primary line-clamp-1"
                          >
                            {item.title}
                          </Link>
                          <p className="text-xs text-body line-clamp-1">
                            {item.availableArea} sq ft free · {item.address}
                          </p>
                          {typeof item.distanceKm === 'number' && (
                            <p className="text-[11px] text-primary font-medium mt-0.5">
                              {item.distanceKm} km from selected pin
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between border-t border-surface-alt pt-2.5">
                          <p className="text-sm font-semibold text-heading">
                            ৳{Number(item.rent || 0).toLocaleString()}{' '}
                            <span className="text-xs font-normal text-body">
                              / {UNIT_LABELS[item.pricingUnit] || item.pricingUnit}
                            </span>
                          </p>
                          <StarRating value={item.trustScore || 0} showValue size="sm" />
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-surface-alt/70 pt-2">
                          <label className="inline-flex min-h-[36px] items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-heading hover:bg-sage-tint/40 cursor-pointer transition-colors">
                            <input
                              type="checkbox"
                              checked={compareIds.includes(item._id)}
                              onChange={() => handleToggleCompare(item._id)}
                              className="h-4 w-4 rounded border-surface-alt accent-primary"
                            />
                            <span>Compare</span>
                          </label>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-pressed={heartedIds.has(item._id)}
                            onClick={(e) => handleToggleWishlist(e, item._id)}
                            className="min-h-[36px] px-3 text-primary"
                          >
                            {heartedIds.has(item._id) ? '♥ Saved' : '♡ Save'}
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={(nextPage) => updateParams({ page: nextPage }, false)}
            />
          </div>

          {/* RIGHT: Sticky Leaflet Map */}
          <div
            className={`lg:col-span-5 lg:sticky lg:top-20 ${
              mobileView === 'list' ? 'hidden lg:block' : 'block'
            }`}
          >
            <div className="relative">
              {pendingBounds && (
                <div className="pointer-events-none absolute top-3 inset-x-0 z-10 flex justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleSearchThisArea}
                    className="pointer-events-auto rounded-full bg-white shadow-card"
                  >
                    Search this area
                  </Button>
                </div>
              )}

              <MapView
                center={mapCenter}
                zoom={latParam && lngParam ? 13 : 12}
                markers={mapMarkers}
                onMarkerClick={(marker) => setSelectedId(marker.id)}
                onBoundsChange={(view) => {
                  if (skipNextMoveRef.current) {
                    skipNextMoveRef.current = false;
                    return;
                  }
                  setPendingBounds(view);
                }}
                className="h-[460px] lg:h-[calc(100vh-5.5rem)]"
              />
            </div>
          </div>
        </div>
      </div>

      <Modal
        isOpen={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Save Search Alert"
      >
        <form onSubmit={handleSaveCurrentSearch} className="space-y-4">
          <p className="text-xs text-body">
            Get notified in-app and by email whenever a new space matches these filters.
          </p>
          <Input
            label="Alert Name"
            required
            minLength={2}
            maxLength={100}
            value={saveSearchName}
            onChange={(e) => setSaveSearchName(e.target.value)}
            placeholder="e.g. Mirpur 150+ sqft Apparel"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSaveModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingSearch}>
              Save Alert
            </Button>
          </div>
        </form>
      </Modal>
    </PublicLayout>
  );
}
