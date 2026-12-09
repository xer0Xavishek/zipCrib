import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Spinner,
  useToast,
} from '../../components';
import { estimateCourierCostsApi } from '../../api/couriers';
import { searchListingsApi } from '../../api/listings';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';

/**
 * CourierEstimatorPage (/brand/courier-estimator) — Feature 3.3 (Mohammad Zubair Zaman).
 * Uses OpenStreetMap + OSRM distance/duration routing and the admin-maintained
 * Courier coverage & rate table to estimate pickup costs from any space to a Brand hub.
 */
export default function CourierEstimatorPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [listings, setListings] = useState([]);
  const [loadingListings, setLoadingListings] = useState(true);

  const [listingId, setListingId] = useState(searchParams.get('listingId') || '');
  const [destinationArea, setDestinationArea] = useState('Banani');
  const [parcelWeightKg, setParcelWeightKg] = useState('2');
  const [parcelCount, setParcelCount] = useState('25');

  const [estimating, setEstimating] = useState(false);
  const [estimateResult, setEstimateResult] = useState(null);

  useEffect(() => {
    async function load() {
      setLoadingListings(true);
      try {
        const res = await searchListingsApi({ limit: 50 });
        const items = res.data?.listings || res.data?.items || [];
        setListings(items);
        if (!listingId && items.length > 0) {
          setListingId(items[0]._id);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load published spaces');
      } finally {
        setLoadingListings(false);
      }
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEstimate = async (e) => {
    e.preventDefault();
    if (!listingId) {
      toast.error('Select a storage space first');
      return;
    }
    setEstimating(true);
    try {
      const res = await estimateCourierCostsApi({
        listingId,
        destinationArea,
        destinationQuery: destinationArea,
        parcelWeightKg: Number(parcelWeightKg) || 1,
        parcelCount: Number(parcelCount) || 1,
      });
      setEstimateResult(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to calculate courier pickup estimates');
    } finally {
      setEstimating(false);
    }
  };

  if (loadingListings) {
    return (
      <DashboardLayout role={user?.role || 'brand'} title="Courier Cost Estimator">
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role={user?.role || 'brand'} title="Courier Cost Estimator">
      <div className="space-y-5">
        <p className="text-sm text-body">
          Calculate OSRM road distance, travel duration, and live parcel tariffs across Bangladesh couriers from any storage space to your delivery hub or customer zone.
        </p>

      <Card>
        <form onSubmit={handleEstimate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div className="lg:col-span-2">
            <Select
              label="Storage Space Origin"
              value={listingId}
              onChange={(e) => setListingId(e.target.value)}
              options={listings.map((l) => ({
                value: l._id,
                label: `${l.title} (${l.area})`,
              }))}
            />
          </div>

          <Input
            label="Delivery Hub / Customer Area"
            required
            placeholder="e.g. Banani, Motijheel, Uttara"
            value={destinationArea}
            onChange={(e) => setDestinationArea(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Weight (kg)"
              type="number"
              step="0.5"
              min="0.5"
              max="100"
              required
              value={parcelWeightKg}
              onChange={(e) => setParcelWeightKg(e.target.value)}
            />
            <Input
              label="Parcels"
              type="number"
              min="1"
              max="5000"
              required
              value={parcelCount}
              onChange={(e) => setParcelCount(e.target.value)}
            />
          </div>

          <Button type="submit" loading={estimating}>
            Calculate Pickup Cost
          </Button>
        </form>
      </Card>

      {estimateResult ? (
        <div className="space-y-5">
          {/* Route summary */}
          <Card className="bg-sage-tint/40">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-body">OSRM Road Route Summary</p>
                <p className="mt-1 font-display text-xl text-heading">
                  {estimateResult.listing.area} → {estimateResult.destination.label}
                </p>
                <p className="text-xs text-body mt-0.5">
                  From: {estimateResult.listing.title} · {estimateResult.parcelCount} parcels @ {estimateResult.parcelWeightKg} kg each
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <div className="rounded-xl bg-white border border-surface-alt px-4 py-2 text-center">
                  <p className="text-[11px] text-body">Road Distance</p>
                  <p className="font-display text-xl text-heading">{estimateResult.route.distanceKm} km</p>
                </div>
                <div className="rounded-xl bg-white border border-surface-alt px-4 py-2 text-center">
                  <p className="text-[11px] text-body">Est. Drive Time</p>
                  <p className="font-display text-xl text-primary">{estimateResult.route.durationMin} min</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Quotes Table / Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(estimateResult.quotes || []).map((q) => (
              <Card key={q._id} className="flex h-full flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-xl text-heading">{q.name}</h3>
                      <p className="text-xs text-body">
                        Serves: {(q.areasServed || []).slice(0, 6).join(', ')}
                        {q.areasServed?.length > 6 ? ` +${q.areasServed.length - 6} more` : ''}
                      </p>
                    </div>
                    <Badge variant={q.isCovered ? 'primary' : 'neutral'}>
                      {q.isCovered ? 'Direct Zone Coverage' : 'Extended / Inter-zone'}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-4 gap-2 rounded-lg bg-bg p-2.5 text-xs">
                    <div>
                      <span className="text-body block">Base</span>
                      <strong className="text-heading">৳{q.baseFee}</strong>
                    </div>
                    <div>
                      <span className="text-body block">Per Extra Kg</span>
                      <strong className="text-heading">৳{q.perKgRate}</strong>
                    </div>
                    <div>
                      <span className="text-body block">Zone Fee</span>
                      <strong className="text-heading">৳{q.perZoneRate}</strong>
                    </div>
                    <div>
                      <span className="text-body block">Distance</span>
                      <strong className="text-heading">৳{q.distanceSurcharge}</strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-surface-alt pt-3">
                  <div>
                    <p className="text-xs text-body">Per Parcel Pickup</p>
                    <p className="font-display text-2xl text-primary">৳{q.perParcelCost}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-body">Batch ({estimateResult.parcelCount} parcels)</p>
                    <p className="font-display text-lg text-heading">
                      ৳{q.batchTotalCost.toLocaleString()}
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <EmptyState
          title="Enter your delivery destination"
          description="Pick a warehouse above and enter a Dhaka delivery hub to compare courier eligibility and pickup tariffs."
        />
      )}
      </div>
    </DashboardLayout>
  );
}
