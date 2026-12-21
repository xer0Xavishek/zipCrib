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
          <div className="flex flex-wrap gap-1.5">
            {TABS.map((tab) => (
              <button
                key={tab.value || 'all'}
                type="button"
                onClick={() => {
                  setStatus(tab.value);
                  setPage(1);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  status === tab.value
                    ? 'bg-primary text-white'
                    : 'border border-surface-alt bg-white text-heading hover:bg-sage-tint/60'
                }`}
              >
                {tab.label}
              </button>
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
                <div className="space-y-1">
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
                    <Badge variant={b.paymentStatus === 'paid' ? 'primary' : 'neutral'} className="capitalize">
                      {b.paymentStatus}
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

                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
