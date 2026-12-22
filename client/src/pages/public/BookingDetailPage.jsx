import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Spinner,
  Textarea,
  useToast,
} from '../../components';
import InventoryTab from '../../components/InventoryTab';
import PaymentsTab from '../../components/PaymentsTab';
import AgreementTab from '../../components/AgreementTab';
import BookingChatTab from '../../components/BookingChatTab';
import ReviewSection from '../../components/ReviewSection';
import {
  activateBookingApi,
  approveBookingApi,
  cancelBookingApi,
  completeBookingApi,
  getBookingByIdApi,
  rejectBookingApi,
} from '../../api/bookings';
import {
  getCalendarStatusApi,
  rescheduleHandoverApi,
  syncBookingCalendarApi,
} from '../../api/calendar';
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
  { id: 'overview', label: 'Overview' },
  { id: 'inventory', label: 'Inventory & Returns' },
  { id: 'chat', label: 'Chat' },
  { id: 'invoices', label: 'Payments & Invoices' },
  { id: 'agreement', label: 'Agreement' },
];

export default function BookingDetailPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const initialTab = searchParams.get('tab');
  const validTabIds = new Set(TABS.map((t) => t.id));

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(validTabIds.has(initialTab) ? initialTab : 'overview');
  const [busy, setBusy] = useState(false);
  const [calStatus, setCalStatus] = useState({ oauthConfigured: false, connected: false, connectedEmail: '' });
  const [syncingCal, setSyncingCal] = useState(false);
  const [reschedOpen, setReschedOpen] = useState(false);
  const [reschedForm, setReschedForm] = useState({
    handoverDate: '',
    handoverStartTime: '10:00',
    handoverEndTime: '11:00',
    pickupDate: '',
    pickupStartTime: '15:00',
    pickupEndTime: '16:00',
  });

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tabId);
    setSearchParams(next, { replace: true });
  };

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const loadBooking = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBookingByIdApi(id);
      setBooking(res.data?.booking || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load booking');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  const handledCalRef = useRef(false);

  useEffect(() => {
    const calFlag = searchParams.get('calendar');
    const calReason = searchParams.get('reason');
    const calSynced = searchParams.get('synced');
    if (calFlag && !handledCalRef.current) {
      handledCalRef.current = true;
      if (calFlag === 'connected') {
        toast.success(
          calSynced === '1'
            ? 'Google Calendar connected and booking events synced!'
            : 'Google Calendar connected! Click Sync Calendar Now to add events.'
        );
      } else if (calFlag === 'failed') {
        toast.error(calReason ? `Google Calendar failed: ${calReason}` : 'Google Calendar connection failed.');
      }
      const next = new URLSearchParams(searchParams);
      next.delete('calendar');
      next.delete('reason');
      next.delete('synced');
      setSearchParams(next, { replace: true });
      refreshUser();
    }
    getCalendarStatusApi()
      .then((res) => setCalStatus(res.data || { oauthConfigured: false, connected: false, connectedEmail: '' }))
      .catch(() => {});
    loadBooking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const openRescheduleModal = () => {
    if (!booking) return;
    const hDate = booking.handoverSlot?.date || booking.startDate;
    const pDate = booking.pickupSlot?.date || booking.endDate;
    setReschedForm({
      handoverDate: hDate ? new Date(hDate).toISOString().slice(0, 10) : '',
      handoverStartTime: booking.handoverSlot?.startTime || '10:00',
      handoverEndTime: booking.handoverSlot?.endTime || '11:00',
      pickupDate: pDate ? new Date(pDate).toISOString().slice(0, 10) : '',
      pickupStartTime: booking.pickupSlot?.startTime || '15:00',
      pickupEndTime: booking.pickupSlot?.endTime || '16:00',
    });
    setReschedOpen(true);
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await rescheduleHandoverApi(booking._id, reschedForm);
      const sync = res.data?.calendarSync || {};
      const hasError = Boolean(sync.ownerError || sync.brandError || sync.skippedReason);
      if (sync.ownerSynced || sync.brandSynced) {
        if (hasError) toast.error(res.message || 'Partially synced to Google Calendar');
        else toast.success(res.message || 'Handover schedule updated and synced to Google Calendar');
      } else if (hasError) {
        toast.error(res.message || 'Google Calendar sync failed');
      } else {
        toast.info(res.message || 'Handover schedule updated (connect Google Calendar to sync events)');
      }
      setReschedOpen(false);
      await loadBooking();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not reschedule handover');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncCalendarNow = async () => {
    setSyncingCal(true);
    try {
      const res = await syncBookingCalendarApi(booking._id);
      toast.success(res.message || 'Calendar sync finished');
      await loadBooking();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Calendar sync failed');
    } finally {
      setSyncingCal(false);
    }
  };

  const runAction = async (fn, successMsg) => {
    setBusy(true);
    try {
      await fn();
      toast.success(successMsg);
      await loadBooking();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout role={user?.role || 'brand'} title="Booking Detail">
        <div className="flex justify-center py-20">
          <Spinner size="lg" className="text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (!booking) {
    return (
      <DashboardLayout role={user?.role || 'brand'} title="Booking Not Found">
        <EmptyState
          title="Booking unavailable"
          description="This booking does not exist or you are not a participant."
          action={
            <Link to={user?.role === 'owner' ? '/owner/bookings' : '/brand/bookings'}>
              <Button variant="secondary">Back to bookings</Button>
            </Link>
          }
        />
      </DashboardLayout>
    );
  }

  const isOwner = booking.owner?._id === user?._id;
  const isBrand = booking.brand?._id === user?._id;

  return (
    <DashboardLayout role={user?.role || 'brand'} title={booking.listing?.title || 'Booking'}>
      <div className="space-y-5">
        <Link
          to={isOwner ? '/owner/bookings' : '/brand/bookings'}
          className="text-xs font-medium text-primary hover:underline"
        >
          ← Back to {isOwner ? 'Booking Requests' : 'My Bookings'}
        </Link>

        {/* Booking summary card */}
        <Card className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl text-heading">
                {booking.listing?.title}
              </h2>
              <Badge variant={STATUS_BADGE[booking.status] || 'sage'} className="capitalize">
                {booking.status}
              </Badge>
              <Badge variant={booking.paymentStatus === 'paid' ? 'primary' : 'neutral'} className="capitalize">
                Payment: {booking.paymentStatus}
              </Badge>
            </div>
            <p className="text-sm text-body">
              {booking.listing?.area} · {new Date(booking.startDate).toLocaleDateString()} →{' '}
              {new Date(booking.endDate).toLocaleDateString()} ·{' '}
              <strong>{booking.areaRequested} sq ft</strong>
            </p>
            <p className="text-xs text-body">
              Rent: ৳{Number(booking.rentAmount).toLocaleString()} · Deposit: ৳
              {Number(booking.depositAmount).toLocaleString()} · Platform Fee: ৳
              {Number(booking.platformFee || 0).toLocaleString()}
            </p>
            {booking.rejectionReason && (
              <p className="text-xs text-error">Rejection reason: {booking.rejectionReason}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {isBrand && booking.status === 'approved' && booking.paymentStatus === 'unpaid' && (
              <Button
                size="sm"
                onClick={() => handleTabChange('invoices')}
              >
                Pay Rent &amp; Deposit
              </Button>
            )}
            {isOwner && booking.status === 'requested' && (
              <>
                <Button
                  size="sm"
                  loading={busy}
                  onClick={() => runAction(() => approveBookingApi(booking._id), 'Booking approved')}
                >
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-error hover:bg-error/10"
                  onClick={() => setRejectOpen(true)}
                >
                  Reject
                </Button>
              </>
            )}
            {isOwner && booking.status === 'approved' && (
              <Button
                size="sm"
                variant="secondary"
                loading={busy}
                disabled={booking.paymentStatus !== 'paid'}
                title={
                  booking.paymentStatus !== 'paid'
                    ? 'Awaiting Brand Stripe payment before activation'
                    : 'Activate booking to begin recurring billing'
                }
                onClick={() =>
                  runAction(
                    () => activateBookingApi(booking._id),
                    'Booking activated — Payments & Invoices unlocked'
                  )
                }
              >
                {booking.paymentStatus === 'paid' ? 'Activate Booking' : 'Awaiting Payment'}
              </Button>
            )}
            {isOwner && booking.status === 'active' && (
              <Button
                size="sm"
                loading={busy}
                onClick={() => runAction(() => completeBookingApi(booking._id), 'Booking completed')}
              >
                Mark Completed
              </Button>
            )}
            {(isBrand || isOwner) && ['requested', 'approved'].includes(booking.status) && (
              <Button
                size="sm"
                variant="ghost"
                className="text-error hover:bg-error/10"
                loading={busy}
                onClick={() => runAction(() => cancelBookingApi(booking._id), 'Booking cancelled')}
              >
                Cancel
              </Button>
            )}
          </div>
        </Card>

        {/* Tab navigation */}
        <div role="tablist" className="flex flex-wrap gap-2 border-b border-surface-alt pb-3">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-primary text-white'
                  : 'bg-white border border-surface-alt text-heading hover:bg-sage-tint/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="space-y-3">
                <h3 className="font-display text-xl text-heading">Parties &amp; Space</h3>
                <p className="text-sm text-body">
                  <strong>Brand:</strong> {booking.brand?.name} ({booking.brand?.email})
                </p>
                <p className="text-sm text-body">
                  <strong>Owner:</strong> {booking.owner?.name} ({booking.owner?.email})
                </p>
                <p className="text-sm text-body">
                  <strong>Address:</strong> {booking.listing?.address}
                </p>
                {booking.goodsType && (
                  <p className="text-sm text-body">
                    <strong>Goods:</strong> {booking.goodsType}
                  </p>
                )}
              </Card>

              <Card className="space-y-3">
                <h3 className="font-display text-xl text-heading">Status Timeline</h3>
                <ul className="space-y-2 text-xs">
                  {(booking.statusHistory || []).map((entry, idx) => (
                    <li key={idx} className="flex items-center justify-between border-b border-surface-alt pb-1.5">
                      <span className="font-medium capitalize text-heading">
                        {entry.status} {entry.note ? `— ${entry.note}` : ''}
                      </span>
                      <span className="text-body">
                        {new Date(entry.at).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>

            <ReviewSection booking={booking} />

            {/* Handover Schedule & Google Calendar Sync (Feature 3.1) */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl text-heading">
                    Handover &amp; Pickup Schedule (Google Calendar)
                  </h3>
                  <p className="text-xs text-body">
                    Approved bookings add drop-off &amp; pickup events with 24h email and 1h popup reminders to connected Google Calendars.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={booking.calendarEvents?.ownerHandoverEventId ? 'primary' : 'neutral'}>
                    {booking.calendarEvents?.ownerHandoverEventId ? 'Owner Calendar Synced' : 'Owner Calendar Pending'}
                  </Badge>
                  <Badge variant={booking.calendarEvents?.brandHandoverEventId ? 'primary' : 'neutral'}>
                    {booking.calendarEvents?.brandHandoverEventId ? 'Brand Calendar Synced' : 'Brand Calendar Pending'}
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="rounded-lg border border-surface-alt bg-bg/50 p-3">
                  <p className="text-xs uppercase text-body">Drop-off / Check-in Window</p>
                  <p className="mt-1 font-medium text-heading">
                    {new Date(booking.handoverSlot?.date || booking.startDate).toLocaleDateString()} ·{' '}
                    {booking.handoverSlot?.startTime || '10:00'} – {booking.handoverSlot?.endTime || '11:00'}
                  </p>
                  {(isOwner
                    ? booking.calendarEvents?.ownerHandoverLink || booking.calendarEvents?.brandHandoverLink
                    : booking.calendarEvents?.brandHandoverLink || booking.calendarEvents?.ownerHandoverLink) && (
                    <a
                      href={
                        isOwner
                          ? booking.calendarEvents?.ownerHandoverLink || booking.calendarEvents?.brandHandoverLink
                          : booking.calendarEvents?.brandHandoverLink || booking.calendarEvents?.ownerHandoverLink
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-block text-xs font-medium text-primary underline"
                    >
                      Open Drop-off in Google Calendar →
                    </a>
                  )}
                </div>
                <div className="rounded-lg border border-surface-alt bg-bg/50 p-3">
                  <p className="text-xs uppercase text-body">Final Pickup / Check-out Window</p>
                  <p className="mt-1 font-medium text-heading">
                    {new Date(booking.pickupSlot?.date || booking.endDate).toLocaleDateString()} ·{' '}
                    {booking.pickupSlot?.startTime || '15:00'} – {booking.pickupSlot?.endTime || '16:00'}
                  </p>
                  {(isOwner
                    ? booking.calendarEvents?.ownerPickupLink || booking.calendarEvents?.brandPickupLink
                    : booking.calendarEvents?.brandPickupLink || booking.calendarEvents?.ownerPickupLink) && (
                    <a
                      href={
                        isOwner
                          ? booking.calendarEvents?.ownerPickupLink || booking.calendarEvents?.brandPickupLink
                          : booking.calendarEvents?.brandPickupLink || booking.calendarEvents?.ownerPickupLink
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-block text-xs font-medium text-primary underline"
                    >
                      Open Pickup in Google Calendar →
                    </a>
                  )}
                </div>
              </div>

              {(calStatus.connected || user?.calendarConnected) && (
                <p className="text-xs text-body">
                  Your Google Calendar:{' '}
                  <strong className="text-heading">
                    {calStatus.connectedEmail || 'Connected'}
                  </strong>
                  {booking.calendarEvents?.lastSyncedAt && (
                    <> · Last synced {new Date(booking.calendarEvents.lastSyncedAt).toLocaleString()}</>
                  )}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {calStatus.oauthConfigured && (
                  <a href={`${API_BASE}/api/calendar/connect?returnTo=${encodeURIComponent(`/bookings/${booking._id}`)}`}>
                    <Button size="sm" variant={calStatus.connected || user?.calendarConnected ? 'ghost' : 'primary'}>
                      {calStatus.connected || user?.calendarConnected
                        ? 'Reconnect Google Calendar'
                        : 'Connect My Google Calendar'}
                    </Button>
                  </a>
                )}
                {['approved', 'active'].includes(booking.status) && (
                  <Button size="sm" variant="outline" loading={syncingCal} onClick={handleSyncCalendarNow}>
                    Sync Calendar Now
                  </Button>
                )}
                {['requested', 'approved', 'active'].includes(booking.status) && (
                  <Button size="sm" variant="secondary" onClick={openRescheduleModal}>
                    Reschedule Handover
                  </Button>
                )}
              </div>
            </Card>
          </div>
        )}

        {activeTab === 'inventory' && <InventoryTab booking={booking} />}

        {activeTab === 'chat' && <BookingChatTab booking={booking} />}

        {activeTab === 'invoices' && (
          <PaymentsTab booking={booking} onPaymentChange={loadBooking} />
        )}

        {activeTab === 'agreement' && <AgreementTab booking={booking} />}
      </div>

      <Modal
        isOpen={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject Booking Request"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={() => {
                setRejectOpen(false);
                runAction(() => rejectBookingApi(booking._id, rejectReason), 'Booking rejected');
              }}
            >
              Confirm rejection
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          rows={3}
        />
      </Modal>

      <Modal
        isOpen={reschedOpen}
        onClose={() => setReschedOpen(false)}
        title="Reschedule Handover & Pickup"
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Drop-off Date"
              type="date"
              required
              value={reschedForm.handoverDate}
              onChange={(e) => setReschedForm((p) => ({ ...p, handoverDate: e.target.value }))}
            />
            <Input
              label="Start"
              type="time"
              required
              value={reschedForm.handoverStartTime}
              onChange={(e) => setReschedForm((p) => ({ ...p, handoverStartTime: e.target.value }))}
            />
            <Input
              label="End"
              type="time"
              required
              value={reschedForm.handoverEndTime}
              onChange={(e) => setReschedForm((p) => ({ ...p, handoverEndTime: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Pickup Date"
              type="date"
              required
              value={reschedForm.pickupDate}
              onChange={(e) => setReschedForm((p) => ({ ...p, pickupDate: e.target.value }))}
            />
            <Input
              label="Start"
              type="time"
              required
              value={reschedForm.pickupStartTime}
              onChange={(e) => setReschedForm((p) => ({ ...p, pickupStartTime: e.target.value }))}
            />
            <Input
              label="End"
              type="time"
              required
              value={reschedForm.pickupEndTime}
              onChange={(e) => setReschedForm((p) => ({ ...p, pickupEndTime: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReschedOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Save &amp; Sync Calendar
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
