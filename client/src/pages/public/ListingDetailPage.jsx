import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  MapView,
  Spinner,
  StarRating,
  TrustScoreRadar,
  useToast,
} from '../../components';
import BookingRequestCard from '../../components/BookingRequestCard';
import { getListingByIdApi } from '../../api/listings';
import { getListingReviewsApi } from '../../api/reviews';
import { getWishlistApi, toggleWishlistApi } from '../../api/wishlist';
import { useAuth } from '../../context/AuthContext';
import PublicLayout from '../../layouts/PublicLayout';

const UNIT_LABELS = {
  per_shelf: 'per shelf',
  per_sqft: 'per sq ft',
  per_day: 'per day',
  per_month: 'per month',
};

/**
 * ListingDetailPage — public listing view with gallery, bilingual description,
 * rules, Leaflet map pin, host card, and sticky booking card placeholder (Member 3).
 */
export default function ListingDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [listing, setListing] = useState(null);
  const [trustData, setTrustData] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [savedInWishlist, setSavedInWishlist] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user || !id) return;
    getWishlistApi()
      .then((res) => setSavedInWishlist((res.data?.listingIds || []).includes(id)))
      .catch(() => { });
  }, [id, user]);

  const handleToggleWishlist = async () => {
    if (!user) {
      toast.info('Please sign in to save listings to your wishlist.');
      return;
    }
    try {
      const res = await toggleWishlistApi(id);
      setSavedInWishlist(Boolean(res.data?.saved));
      toast.success(res.data?.saved ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Wishlist update failed');
    }
  };
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      getListingByIdApi(id),
      getListingReviewsApi(id).catch(() => null),
    ])
      .then(([listingRes, revRes]) => {
        if (!active) return;
        setListing(listingRes.data?.listing || null);
        if (revRes?.data) {
          setTrustData(revRes.data.trustBreakdown || null);
          setReviews(revRes.data.reviews || []);
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err.response?.data?.message || 'Listing not found');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <PublicLayout>
        <div className="flex justify-center py-24">
          <Spinner size="lg" className="text-primary" />
        </div>
      </PublicLayout>
    );
  }

  if (!listing || errorMsg) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-4 py-16">
          <EmptyState
            title="Space unavailable"
            description={errorMsg || 'This listing may still be in draft or does not exist.'}
            action={
              <Link to="/explore">
                <Button variant="secondary">Explore available spaces</Button>
              </Link>
            }
          />
        </div>
      </PublicLayout>
    );
  }

  const photos = listing.photos || [];
  const mainPhoto = photos[activePhotoIdx]?.url;
  const [lng, lat] = listing.location?.coordinates || [90.4125, 23.8103];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 space-y-6">
        {/* Breadcrumb + title */}
        <div className="space-y-2">
          <Link to="/explore" className="text-xs font-medium text-primary hover:underline">
            ← Back to Explore
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="sage">{listing.area}</Badge>
            {listing.returnsFriendly && <Badge variant="highlight">Returns-friendly</Badge>}
            {listing.status !== 'published' && (
              <Badge variant="neutral" className="capitalize">
                Preview ({listing.status})
              </Badge>
            )}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h1 className="font-display text-3xl sm:text-4xl text-heading">{listing.title}</h1>
            <StarRating value={listing.trustScore || 0} showValue />
          </div>
          <p className="text-sm text-body">{listing.address}</p>
        </div>

        {/* Photo gallery */}
        <div className="space-y-3">
          <div className="aspect-[16/9] max-h-[380px] w-full overflow-hidden rounded-card border border-surface-alt bg-surface-alt/50">
            {mainPhoto ? (
              <img
                src={mainPhoto}
                alt={`${listing.title} photo ${activePhotoIdx + 1}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-sm text-body">
                No photos uploaded
              </div>
            )}
          </div>

          {photos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((photo, idx) => (
                <button
                  key={photo.url}
                  type="button"
                  onClick={() => setActivePhotoIdx(idx)}
                  className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${idx === activePhotoIdx
                      ? 'border-primary'
                      : 'border-surface-alt opacity-75 hover:opacity-100'
                    }`}
                >
                  <img
                    src={photo.url}
                    alt={`Thumbnail ${idx + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Main 2-column content + Sticky Booking Card Placeholder */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left details */}
          <div className="lg:col-span-7 space-y-6">
            {/* Key metrics */}
            <Card className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-body">Available</p>
                <p className="text-base font-semibold text-heading">{listing.availableArea} sq ft</p>
              </div>
              <div>
                <p className="text-xs text-body">Total Space</p>
                <p className="text-base font-semibold text-heading">{listing.totalArea} sq ft</p>
              </div>
              <div>
                <p className="text-xs text-body">Min Duration</p>
                <p className="text-base font-semibold text-heading">{listing.minDurationDays || 30} days</p>
              </div>
              <div>
                <p className="text-xs text-body">Access Hours</p>
                <p className="text-sm font-medium text-heading">{listing.accessHours || 'Flexible'}</p>
              </div>
            </Card>

            {/* Descriptions */}
            {(listing.description?.en || listing.description?.bn) && (
              <Card className="space-y-3">
                <h2 className="font-display text-xl text-heading">About this space</h2>
                {listing.description?.en && (
                  <p className="text-sm text-body whitespace-pre-line">{listing.description.en}</p>
                )}
                {listing.description?.bn && (
                  <p className="text-sm text-heading font-bangla border-t border-surface-alt pt-3 whitespace-pre-line">
                    {listing.description.bn}
                  </p>
                )}
              </Card>
            )}

            {/* Goods & Rules */}
            <Card className="space-y-4">
              <h2 className="font-display text-xl text-heading">Storage Rules</h2>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-body mb-2">
                  Allowed goods
                </p>
                {listing.allowedGoods?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {listing.allowedGoods.map((g) => (
                      <Badge key={g} variant="sage">
                        {g}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-body">General dry e-commerce goods</p>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-body mb-2">
                  Prohibited goods
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(listing.prohibitedGoods || []).map((g) => (
                    <Badge key={g} variant="error">
                      {g}
                    </Badge>
                  ))}
                </div>
              </div>

              {listing.houseRules && (
                <div className="border-t border-surface-alt pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-body mb-1">
                    House rules
                  </p>
                  <p className="text-sm text-body whitespace-pre-line">{listing.houseRules}</p>
                </div>
              )}
            </Card>

            {/* Host Card */}
            <Card className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {listing.owner?.avatarUrl ? (
                  <img
                    src={listing.owner.avatarUrl}
                    alt={listing.owner.name}
                    loading="lazy"
                    className="h-12 w-12 rounded-full object-cover border border-surface-alt"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sage-tint text-lg font-semibold text-heading">
                    {listing.owner?.name?.charAt(0)?.toUpperCase() || 'H'}
                  </div>
                )}
                <div>
                  <p className="text-xs text-body">Hosted by</p>
                  <p className="font-display text-lg text-heading">
                    {listing.owner?.name || 'Verified Owner'}
                  </p>
                </div>
              </div>
              <StarRating value={listing.owner?.trustScore || 0} showValue />
            </Card>

            {/* Location map */}
            <Card className="space-y-3">
              <h2 className="font-display text-xl text-heading">Neighborhood Pin</h2>
              <MapView
                center={[lat, lng]}
                zoom={15}
                markers={[
                  {
                    id: listing._id,
                    lat,
                    lng,
                    price: listing.rent,
                    title: listing.title,
                    active: true,
                  },
                ]}
                className="h-64"
              />
            </Card>

            {/* AI Risk Disclosures (Feature 2.1) */}
            {Array.isArray(listing.riskFlags) && listing.riskFlags.length > 0 && (
              <Card className="space-y-3">
                <h2 className="font-display text-xl text-heading">Space Condition &amp; Risk Notes</h2>
                <div className="space-y-2">
                  {listing.riskFlags.map((flag, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-lg border border-surface-alt bg-bg px-3 py-2 text-xs"
                    >
                      <Badge
                        variant={
                          flag.severity === 'high'
                            ? 'error'
                            : flag.severity === 'medium'
                              ? 'highlight'
                              : 'sage'
                        }
                        className="capitalize shrink-0"
                      >
                        {flag.type || 'note'} · {flag.severity || 'low'}
                      </Badge>
                      <span className="text-body">{flag.note || String(flag)}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Zip Trust Score & Verified Reviews (Feature 2.4) */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl text-heading">Zip Trust Score &amp; Reviews</h2>
                  <p className="text-xs text-body">
                    Verified post-booking ratings analyzed for cleanliness, security, communication &amp; punctuality.
                  </p>
                </div>
                <StarRating value={listing.trustScore || 0} showValue />
              </div>

              {(trustData?.reviewCount > 0 || reviews.length > 0) ? (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-5 flex justify-center">
                    <TrustScoreRadar
                      cleanliness={trustData?.cleanliness || 0}
                      security={trustData?.security || 0}
                      communication={trustData?.communication || 0}
                      punctuality={trustData?.punctuality || 0}
                      size={220}
                    />
                  </div>
                  <div className="md:col-span-7 space-y-3">
                    {reviews.map((rev) => (
                      <div key={rev._id} className="rounded-lg border border-surface-alt bg-bg p-3 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-heading">
                            {rev.reviewer?.name || 'Verified Brand'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {rev.aiAnalysis?.sentiment && (
                              <Badge
                                variant={rev.aiAnalysis.sentiment === 'positive' ? 'primary' : 'neutral'}
                                className="capitalize"
                              >
                                {rev.aiAnalysis.sentiment}
                              </Badge>
                            )}
                            <StarRating value={rev.overallRating} showValue />
                          </div>
                        </div>
                        <p className="text-xs text-body">{rev.comment}</p>
                        {rev.aiAnalysis?.themes?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {rev.aiAnalysis.themes.map((t) => (
                              <Badge key={t} variant="neutral" className="capitalize">
                                #{t}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-body">
                  No verified brand reviews yet. Complete a booking here to contribute to this space&apos;s Trust Score.
                </p>
              )}
            </Card>
          </div>

          {/* Right sticky booking card (Member 3 Tabassum) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <BookingRequestCard listing={listing} />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" onClick={handleToggleWishlist}>
                {savedInWishlist ? '♥ Saved in Wishlist' : '♡ Save to Wishlist'}
              </Button>
              <Link to={`/brand/courier-estimator?listingId=${listing._id}`} className="block">
                <Button variant="outline" size="sm" className="w-full">
                  Courier Cost Estimator
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
