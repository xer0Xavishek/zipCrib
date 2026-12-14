import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Spinner,
  useToast,
} from '../../components';
import {
  compareListingsApi,
  getWishlistApi,
  removeWishlistApi,
} from '../../api/wishlist';
import { searchPlacesApi } from '../../api/geo';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';

/**
 * WishlistComparePage (/brand/wishlist) — Feature 3.4 (Mohammad Zubair Zaman).
 * Persistent saved spaces + side-by-side comparison of up to 3 spaces
 * (price, size, distance from reference hub, Zip Trust Score, features).
 */
export default function WishlistComparePage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [compared, setCompared] = useState([]);
  const [comparing, setComparing] = useState(false);

  const [hubQuery, setHubQuery] = useState('Gulshan, Dhaka');
  const [hubCoords, setHubCoords] = useState({ lat: 23.7925, lng: 90.4078 });

  const runCompare = useCallback(
    async (ids, coords = hubCoords) => {
      if (!ids || ids.length === 0) {
        setCompared([]);
        return;
      }
      setComparing(true);
      try {
        const res = await compareListingsApi(ids, coords);
        setCompared(res.data?.items || []);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Comparison failed');
      } finally {
        setComparing(false);
      }
    },
    [hubCoords, toast]
  );

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const res = await getWishlistApi();
        const items = res.data?.items || [];
        setWishlistItems(items);

        const paramIds = String(searchParams.get('compare') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 3);

        const initialIds =
          paramIds.length > 0
            ? paramIds
            : items.slice(0, 3).map((w) => w.listing._id);

        setSelectedIds(initialIds);
        if (initialIds.length > 0) {
          await runCompare(initialIds, { lat: 23.7925, lng: 90.4078 });
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load wishlist');
      } finally {
        setLoading(false);
      }
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        toast.info('You can compare up to 3 listings side by side');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleRemove = async (listingId) => {
    try {
      await removeWishlistApi(listingId);
      setWishlistItems((prev) => prev.filter((w) => w.listing._id !== listingId));
      setSelectedIds((prev) => prev.filter((id) => id !== listingId));
      setCompared((prev) => prev.filter((l) => l._id !== listingId));
      toast.info('Removed from wishlist');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove item');
    }
  };

  const handleHubGeocodeAndCompare = async (e) => {
    e.preventDefault();
    let coords = hubCoords;
    if (hubQuery.trim()) {
      try {
        const res = await searchPlacesApi(hubQuery.trim());
        const hit = res.data?.places?.[0] || res.data?.results?.[0] || res.data?.items?.[0];
        if (hit) {
          coords = { lat: hit.lat, lng: hit.lng };
          setHubCoords(coords);
        }
      } catch {
        // use existing coords
      }
    }
    await runCompare(selectedIds, coords);
  };

  if (loading) {
    return (
      <DashboardLayout role={user?.role || 'brand'} title="Wishlist & Compare">
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role={user?.role || 'brand'} title="Wishlist & Compare">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-body">
            Review your saved spaces and compare up to 3 warehouses side by side.
          </p>
          <Link to="/explore">
            <Button size="sm" variant="outline">Browse More Spaces</Button>
          </Link>
        </div>

      {/* Saved spaces strip */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-display text-xl text-heading">
            Saved Spaces ({wishlistItems.length})
          </h2>
          <Button
            size="sm"
            loading={comparing}
            disabled={selectedIds.length === 0}
            onClick={() => runCompare(selectedIds)}
          >
            Compare Selected ({selectedIds.length}/3)
          </Button>
        </div>

        {wishlistItems.length === 0 ? (
          <EmptyState
            title="Your wishlist is empty"
            description="Click the heart icon on any storage listing card to save it here for quick comparison."
            action={
              <Link to="/explore">
                <Button>Explore Storage Spaces</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {wishlistItems.map(({ listing }) => {
              const checked = selectedIds.includes(listing._id);
              return (
                <div
                  key={listing._id}
                  className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                    checked ? 'border-primary bg-sage-tint/30' : 'border-surface-alt bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/listings/${listing._id}`}
                      className="font-medium text-heading hover:text-primary"
                    >
                      {listing.title}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemove(listing._id)}
                      className="text-xs text-body hover:text-error"
                    >
                      Remove
                    </button>
                  </div>
                  <p className="text-xs text-body mt-1">
                    {listing.area} · {listing.availableArea} sq ft free · ৳{listing.rent?.toLocaleString()}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-heading cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(listing._id)}
                        className="rounded border-surface-alt text-primary"
                      />
                      Include in Compare
                    </label>
                    <Link to={`/listings/${listing._id}`} className="text-xs text-primary underline">
                      View Details
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Side-by-Side Comparison Matrix */}
      {compared.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-xl text-heading">Side-by-Side Comparison Matrix</h2>
              <p className="text-xs text-body">Comparing {compared.length} selected space(s)</p>
            </div>
            <form onSubmit={handleHubGeocodeAndCompare} className="flex items-end gap-2">
              <Input
                label="Distance From Your Hub"
                value={hubQuery}
                onChange={(e) => setHubQuery(e.target.value)}
                placeholder="e.g. Mirpur 10, Dhaka"
              />
              <Button type="submit" size="sm" variant="outline" loading={comparing}>
                Update Distance
              </Button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-surface-alt">
                  <th className="py-3 pr-4 text-xs uppercase text-body w-44">Metric</th>
                  {compared.map((l) => (
                    <th key={l._id} className="py-3 px-4">
                      <Link to={`/listings/${l._id}`} className="font-display text-lg text-heading hover:text-primary">
                        {l.title}
                      </Link>
                      <p className="text-xs font-normal text-body">{l.area}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-alt">
                <tr>
                  <td className="py-3 pr-4 font-medium text-heading">Rent Rate</td>
                  {compared.map((l) => (
                    <td key={l._id} className="py-3 px-4 font-semibold text-primary">
                      ৳{Number(l.rent || 0).toLocaleString()} ({l.pricingUnit?.replace('_', ' ')})
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-heading">Space Capacity</td>
                  {compared.map((l) => (
                    <td key={l._id} className="py-3 px-4 text-body">
                      {l.availableArea} free / {l.totalArea} total sq ft
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-heading">Distance to Hub</td>
                  {compared.map((l) => (
                    <td key={l._id} className="py-3 px-4 text-heading">
                      {l.distanceKm !== null && l.distanceKm !== undefined ? `${l.distanceKm} km` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-heading">Zip Trust Score</td>
                  {compared.map((l) => (
                    <td key={l._id} className="py-3 px-4">
                      {l.trustScore > 0 ? (
                        <Badge variant="highlight">★ {l.trustScore.toFixed(1)} / 5</Badge>
                      ) : (
                        <span className="text-xs text-body">New listing</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-heading">Returns Processing</td>
                  {compared.map((l) => (
                    <td key={l._id} className="py-3 px-4">
                      <Badge variant={l.returnsFriendly ? 'sage' : 'neutral'}>
                        {l.returnsFriendly ? 'Returns Friendly' : 'Storage Only'}
                      </Badge>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-heading">Access Hours</td>
                  {compared.map((l) => (
                    <td key={l._id} className="py-3 px-4 text-xs text-body">
                      {l.accessHours || 'Standard daytime hours'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-heading">Allowed Goods</td>
                  {compared.map((l) => (
                    <td key={l._id} className="py-3 px-4 text-xs text-body">
                      {(l.allowedGoods || []).join(', ') || 'General dry goods'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-heading">Action</td>
                  {compared.map((l) => (
                    <td key={l._id} className="py-3 px-4">
                      <Link to={`/listings/${l._id}`}>
                        <Button size="sm">Book Space</Button>
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}
      </div>
    </DashboardLayout>
  );
}
