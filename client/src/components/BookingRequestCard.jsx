import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Input, Select, Textarea, useToast } from './index';
import { createBookingApi } from '../api/bookings';
import { getListingSlotsApi } from '../api/calendar';
import { useAuth } from '../context/AuthContext';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const UNIT_LABELS = {
  per_shelf: 'per shelf',
  per_sqft: 'per sq ft',
  per_day: 'per day',
  per_month: 'per month',
};

function computePreview(listing, startDate, endDate, areaRequested) {
  if (!startDate || !endDate) return null;
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return null;
  }

  const days = Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
  const area = Math.max(1, Number(areaRequested) || 1);

  let rentAmount = 0;
  if (listing.pricingUnit === 'per_day') {
    rentAmount = Math.round(listing.rent * days);
  } else if (listing.pricingUnit === 'per_sqft') {
    rentAmount = Math.round(listing.rent * area * (days / 30));
  } else {
    rentAmount = Math.round((listing.rent / 30) * days);
  }

  const depositAmount = Math.round(listing.deposit || 0);
  const platformFee = Math.round(rentAmount * 0.05);
  return {
    days,
    rentAmount,
    depositAmount,
    platformFee,
    total: rentAmount + depositAmount + platformFee,
  };
}

/**
 * BookingRequestCard — sticky card on ListingDetailPage allowing Brands to
 * pick dates, sq ft, and goods type, see a live fee breakdown, and submit.
 */
export default function BookingRequestCard({ listing }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultEnd = new Date(Date.now() + Math.max(30, listing.minDurationDays || 30) * 86400000)
    .toISOString()
    .slice(0, 10);

  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [areaRequested, setAreaRequested] = useState(
    String(Math.min(100, listing.availableArea || listing.totalArea || 50))
  );
  const [goodsType, setGoodsType] = useState(listing.allowedGoods?.[0] || '');
  const [notes, setNotes] = useState('');
  const [slots, setSlots] = useState([]);
  const [selectedHandoverSlotId, setSelectedHandoverSlotId] = useState('');
  const [selectedPickupSlotId, setSelectedPickupSlotId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    if (!listing?._id) return;
    getListingSlotsApi(listing._id)
      .then((res) => {
        if (active) setSlots(res.data?.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [listing?._id]);

  const dropOffSlots = useMemo(
    () => slots.filter((s) => s.slotType === 'drop_off' || s.slotType === 'both'),
    [slots]
  );
  const pickupSlots = useMemo(
    () => slots.filter((s) => s.slotType === 'pickup' || s.slotType === 'both'),
    [slots]
  );

  const preview = useMemo(
    () => computePreview(listing, startDate, endDate, areaRequested),
    [listing, startDate, endDate, areaRequested]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!preview) {
      setErrorMsg('End date must be after start date.');
      return;
    }

    setSubmitting(true);
    try {
      const hObj = dropOffSlots.find((s) => s._id === selectedHandoverSlotId);
      const pObj = pickupSlots.find((s) => s._id === selectedPickupSlotId);
      const res = await createBookingApi({
        listingId: listing._id,
        startDate,
        endDate,
        areaRequested: Number(areaRequested),
        goodsType,
        notes,
        ...(hObj
          ? { handoverSlot: { date: startDate, startTime: hObj.startTime, endTime: hObj.endTime } }
          : {}),
        ...(pObj
          ? { pickupSlot: { date: endDate, startTime: pObj.startTime, endTime: pObj.endTime } }
          : {}),
      });
      toast.success('Booking request sent to owner!');
      navigate(`/bookings/${res.data.booking._id}`);
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not submit booking request';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card padding="lg" className="space-y-4">
      <div className="flex items-baseline justify-between border-b border-surface-alt pb-4">
        <div>
          <span className="font-display text-3xl text-heading">
            ৳{Number(listing.rent || 0).toLocaleString()}
          </span>
          <span className="ml-1.5 text-sm text-body">
            / {UNIT_LABELS[listing.pricingUnit] || listing.pricingUnit}
          </span>
        </div>
        <Badge variant="sage">{listing.availableArea} sq ft free</Badge>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-error/40 bg-error/10 p-3 text-xs text-error">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start date"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="End date"
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        <Input
          label="Space needed (sq ft)"
          type="number"
          min="1"
          max={listing.totalArea}
          required
          value={areaRequested}
          onChange={(e) => setAreaRequested(e.target.value)}
          helperText={`Max ${listing.totalArea} sq ft total · Min ${listing.minDurationDays || 30} days`}
        />

        {listing.allowedGoods?.length > 0 ? (
          <Select
            label="Goods type"
            value={goodsType}
            onChange={(e) => setGoodsType(e.target.value)}
            options={listing.allowedGoods.map((g) => ({ value: g, label: g }))}
          />
        ) : (
          <Input
            label="Goods type"
            placeholder="e.g. Apparel, Books..."
            value={goodsType}
            onChange={(e) => setGoodsType(e.target.value)}
          />
        )}

        <Textarea
          label="Notes for owner (optional)"
          placeholder="Pickup frequency, shelf needs..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
        />

        {(dropOffSlots.length > 0 || pickupSlots.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {dropOffSlots.length > 0 && (
              <Select
                label="Drop-off Window"
                value={selectedHandoverSlotId}
                onChange={(e) => setSelectedHandoverSlotId(e.target.value)}
                options={[
                  { value: '', label: 'Default (10:00–11:00)' },
                  ...dropOffSlots.map((s) => ({
                    value: s._id,
                    label: `${DAY_NAMES[s.dayOfWeek]} ${s.startTime}–${s.endTime}`,
                  })),
                ]}
              />
            )}
            {pickupSlots.length > 0 && (
              <Select
                label="Check-out Window"
                value={selectedPickupSlotId}
                onChange={(e) => setSelectedPickupSlotId(e.target.value)}
                options={[
                  { value: '', label: 'Default (15:00–16:00)' },
                  ...pickupSlots.map((s) => ({
                    value: s._id,
                    label: `${DAY_NAMES[s.dayOfWeek]} ${s.startTime}–${s.endTime}`,
                  })),
                ]}
              />
            )}
          </div>
        )}

        {preview && (
          <div className="space-y-1.5 rounded-xl border border-surface-alt bg-bg/60 p-3.5 text-sm">
            <div className="flex justify-between text-body">
              <span>Rent ({preview.days} days)</span>
              <span className="font-medium text-heading">৳{preview.rentAmount.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-body">
              <span>Refundable deposit</span>
              <span className="font-medium text-heading">৳{preview.depositAmount.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-body">
              <span>Platform fee (5%)</span>
              <span className="font-medium text-heading">৳{preview.platformFee.toLocaleString()}</span>
            </div>
            <div className="flex justify-between border-t border-surface-alt pt-2 font-semibold text-heading">
              <span>Total</span>
              <span>৳{preview.total.toLocaleString()}</span>
            </div>
          </div>
        )}

        {!user ? (
          <Link to="/login" className="block">
            <Button type="button" className="w-full">
              Sign in as Brand to Book
            </Button>
          </Link>
        ) : user.role !== 'brand' ? (
          <p className="rounded-lg bg-surface-alt/60 p-2.5 text-center text-xs text-body">
            Signed in as <strong>{user.role}</strong>. Switch to a Brand account to request a booking.
          </p>
        ) : (
          <Button type="submit" loading={submitting} className="w-full">
            Request to Book
          </Button>
        )}
      </form>
    </Card>
  );
}
