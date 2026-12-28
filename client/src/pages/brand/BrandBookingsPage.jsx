import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Pagination,
  Spinner,
  Textarea,
  useToast,
} from '../../components';
import { cancelBookingApi, getMyBookingsApi } from '../../api/bookings';
import { getCalendarStatusApi } from '../../api/calendar';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';

const API_BASE = import.meta.env.VITE_API_URL || '';

const STATUS_BADGE = {
  requested: 'highlight',
  approved: 'sage',
  active: 'primary',
  completed: 'neutral',
  cancelled: 'neutral',
  rejected: 'error',
  expired: 'neutral',
};

const TABS = [
  { value: '', label: 'All' },
  { value: 'requested', label: 'Requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

/**
 * BrandBookingsPage — Brand's "My bookings" dashboard with status filter & cancel.
 */
export default function BrandBookingsPage() {
  const { user, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [calStatus, setCalStatus] = useState({ oauthConfigured: false, connected: false });
  const [brokenThumbs, setBrokenThumbs] = useState(() => new Set());

  useEffect(() => {
    const calFlag = searchParams.get('calendar');
    const calReason = searchParams.get('reason');
    if (calFlag) {
      if (calFlag === 'connected') toast.success('Google Calendar connected! Approved bookings will sync to your calendar.');
      else if (calFlag === 'failed') toast.error(calReason ? `Google Calendar failed: ${calReason}` : 'Google Calendar connection failed.');
      const next = new URLSearchParams(searchParams);
      next.delete('calendar');
      next.delete('reason');
      setSearchParams(next, { replace: true });
      refreshUser();
    }
    getCalendarStatusApi()
      .then((res) => setCalStatus(res.data || { oauthConfigured: false, connected: false }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMyBookingsApi({ status, page, limit: 12 });
      setItems(res.data?.items || []);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [status, page, toast]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setSubmitting(true);
    try {
      const res = await cancelBookingApi(cancelTarget._id, cancelReason);
      setItems((prev) =>
        prev.map((b) => (b._id === cancelTarget._id ? { ...b, status: res.data.booking.status } : b))
      );
      toast.success('Booking cancelled');
      setCancelTarget(null);
      setCancelReason('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not cancel booking');
    } finally {
      setSubmitting(false);
    }
  };

  const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <DashboardLayout role="brand" title="My Bookings">
      <div className="space-y-5">
        {!(calStatus.connected || user?.calendarConnected) && calStatus.oauthConfigured && (
          <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3 bg-sage-tint/30">
            <p className="text-xs text-heading">
              Connect your Google Calendar so drop-off and pickup handover events appear automatically with reminders.
            </p>
            <a href={`${API_BASE}/api/calendar/connect?returnTo=${encodeURIComponent('/brand/bookings')}`}>
              <Button size="sm">Connect Google Calendar</Button>
            </a>
          </Card>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter bookings by status">
            {TABS.map((tab) => (
              <Button
                key={tab.value || 'all'}
                type="button"
                size="sm"
                variant={status === tab.value ? 'primary' : 'ghost'}
                aria-pressed={status === tab.value}
                onClick={() => {
                  setStatus(tab.value);
                  setPage(1);
                }}
              >
                {tab.label}
              </Button>
            ))}
          </div>
          <Link to="/explore">
            <Button size="sm" variant="secondary">
              Find storage spaces
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" className="text-primary" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No bookings yet"
            description="Browse verified ground-floor spaces in Dhaka and submit a booking request."
            action={
              <Link to="/explore">
                <Button>Explore spaces</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {items.map((b) => (
              <Card key={b._id} className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <Link
                    to={`/bookings/${b._id}`}
                    aria-label={`View booking for ${b.listing?.title || 'Storage Space'}`}
                    className="block h-20 w-24 sm:w-28 shrink-0 overflow-hidden rounded-xl border border-surface-alt bg-sage-tint/40"
                  >
                    {b.listing?.photos?.[0]?.url && !brokenThumbs.has(b._id) ? (
                      <img
                        src={b.listing.photos[0].url}
                        alt={`${b.listing?.title || 'Storage space'} thumbnail`}
                        loading="lazy"
                        onError={() => setBrokenThumbs((prev) => new Set(prev).add(b._id))}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-primary/60">
                        <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 4l9 6.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
                        </svg>
                      </div>
                    )}
                  </Link>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/bookings/${b._id}`}
                        className="font-display text-lg text-heading hover:text-primary"
                      >
                        {b.listing?.title || 'Storage Space'}
                      </Link>
                      <Badge variant={STATUS_BADGE[b.status] || 'sage'} className="capitalize">
                        {b.status}
                      </Badge>
                      <Badge
                        variant={b.paymentStatus === 'paid' ? 'neutral' : 'highlight'}
                        className="capitalize"
                      >
                        {b.paymentStatus === 'paid' ? 'Payment: Paid' : `Payment: ${b.paymentStatus}`}
                      </Badge>
                    </div>
                    <p className="text-sm text-body">
                      {b.listing?.area} · {fmtDate(b.startDate)} → {fmtDate(b.endDate)} ·{' '}
                      <strong>{b.areaRequested} sq ft</strong>
                    </p>
                    <p className="text-xs text-body">
                      Rent: ৳{Number(b.rentAmount).toLocaleString()} · Deposit: ৳
                      {Number(b.depositAmount).toLocaleString()} · Fee: ৳
                      {Number(b.platformFee || 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                  {['requested', 'approved'].includes(b.status) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-error hover:bg-error/10"
                      onClick={() => setCancelTarget(b)}
                    >
                      Cancel
                    </Button>
                  )}
                  {b.status === 'approved' && b.paymentStatus === 'unpaid' && (
                    <Link to={`/bookings/${b._id}?tab=invoices`}>
                      <Button size="sm">Pay Rent &amp; Deposit</Button>
                    </Link>
                  )}
                  <Link to={`/bookings/${b._id}`}>
                    <Button size="sm" variant="secondary">
                      Open Booking
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}

        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Booking Request"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelTarget(null)}>
              Keep booking
            </Button>
            <Button loading={submitting} onClick={handleConfirmCancel}>
              Confirm cancellation
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p>
            Are you sure you want to cancel your booking for{' '}
            <strong>{cancelTarget?.listing?.title}</strong>?
          </p>
          <Textarea
            label="Reason (optional)"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={2}
          />
        </div>
      </Modal>
    </DashboardLayout>
  );
}
