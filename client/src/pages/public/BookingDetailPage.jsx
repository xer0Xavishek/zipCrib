import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Spinner,
  Textarea,
  useToast,
} from '../../components';
import InventoryTab from '../../components/InventoryTab';
import PaymentsTab from '../../components/PaymentsTab';
import ReviewSection from '../../components/ReviewSection';
import {
  activateBookingApi,
  approveBookingApi,
  cancelBookingApi,
  completeBookingApi,
  getBookingByIdApi,
  rejectBookingApi,
} from '../../api/bookings';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';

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
  const { user } = useAuth();
  const toast = useToast();

  const initialTab = searchParams.get('tab');
  const validTabIds = new Set(TABS.map((t) => t.id));

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(validTabIds.has(initialTab) ? initialTab : 'overview');
  const [busy, setBusy] = useState(false);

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

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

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
      <div className="mx-auto max-w-5xl space-y-6">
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
                onClick={() => runAction(() => activateBookingApi(booking._id), 'Booking activated')}
              >
                Activate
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
          </div>
        )}

        {activeTab === 'inventory' && <InventoryTab booking={booking} />}

        {activeTab === 'chat' && (
          <EmptyState
            title="Booking Chat & Disputes — Ready for Avishek (Feature 3.8)"
            description="Persisted booking thread messages, image attachments, and AI dispute triage will render here."
          />
        )}

        {activeTab === 'invoices' && (
          <PaymentsTab booking={booking} onPaymentChange={loadBooking} />
        )}

        {activeTab === 'agreement' && (
          <EmptyState
            title="Bilingual AI Rental Agreement — Ready for Tabassum (Feature 3.5)"
            description="English/Bangla agreement preview, acceptance hashes, and PDF download will render here."
          />
        )}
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
    </DashboardLayout>
  );
}
