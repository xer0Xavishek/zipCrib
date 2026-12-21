import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
import {
  activateBookingApi,
  approveBookingApi,
  completeBookingApi,
  getMyBookingsApi,
  rejectBookingApi,
} from '../../api/bookings';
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
  { value: '', label: 'All' },
  { value: 'requested', label: 'Pending Action' },
  { value: 'approved', label: 'Approved' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' },
];

/**
 * OwnerRequestsPage — Space Owner's incoming booking requests and lifecycle actions.
 */
export default function OwnerRequestsPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [busyId, setBusyId] = useState('');

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMyBookingsApi({ status, page, limit: 12 });
      setItems(res.data?.items || []);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load requests');
    } finally {
      setLoading(false);
    }
  }, [status, page, toast]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleApprove = async (booking) => {
    setBusyId(booking._id);
    try {
      const res = await approveBookingApi(booking._id);
      setItems((prev) =>
        prev.map((b) => (b._id === booking._id ? { ...b, status: 'approved' } : b))
      );
      const sync = res.data?.calendarSync;
      const syncedBoth = sync?.ownerSynced || sync?.brandSynced;
      toast.success(
        syncedBoth
          ? 'Booking approved and Google Calendar events created'
          : 'Booking approved and brand notified'
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not approve booking');
    } finally {
      setBusyId('');
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectTarget) return;
    setBusyId(rejectTarget._id);
    try {
      await rejectBookingApi(rejectTarget._id, rejectReason);
      setItems((prev) =>
        prev.map((b) =>
          b._id === rejectTarget._id
            ? { ...b, status: 'rejected', rejectionReason: rejectReason }
            : b
        )
      );
      toast.success('Booking rejected');
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not reject booking');
    } finally {
      setBusyId('');
    }
  };

  const handleComplete = async (booking) => {
    setBusyId(booking._id);
    try {
      await completeBookingApi(booking._id);
      setItems((prev) =>
        prev.map((b) => (b._id === booking._id ? { ...b, status: 'completed' } : b))
      );
      toast.success('Booking marked completed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not complete booking');
    } finally {
      setBusyId('');
    }
  };

  const handleActivate = async (booking) => {
    setBusyId(booking._id);
    try {
      await activateBookingApi(booking._id);
      setItems((prev) =>
        prev.map((b) => (b._id === booking._id ? { ...b, status: 'active' } : b))
      );
      toast.success('Booking activated — you can now manage recurring invoices');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not activate booking');
    } finally {
      setBusyId('');
    }
  };

  const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <DashboardLayout role="owner" title="Booking Requests">
      <div className="space-y-6">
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

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" className="text-primary" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No booking requests found"
            description="When e-commerce brands request to rent your space, their requests will appear here."
          />
        ) : (
          <div className="space-y-3">
            {items.map((b) => (
              <Card key={b._id} className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/bookings/${b._id}`}
                      className="font-display text-lg text-heading hover:text-primary"
                    >
                      {b.listing?.title || 'Your Space'}
                    </Link>
                    <Badge variant={STATUS_BADGE[b.status] || 'sage'} className="capitalize">
                      {b.status}
                    </Badge>
                    <Badge variant={b.paymentStatus === 'paid' ? 'primary' : 'neutral'} className="capitalize">
                      {b.paymentStatus}
                    </Badge>
                  </div>
                  <p className="text-sm text-body">
                    Brand: <strong>{b.brand?.name || 'Brand'}</strong> ({b.brand?.email}) ·{' '}
                    <strong>{b.areaRequested} sq ft</strong> · {fmtDate(b.startDate)} →{' '}
                    {fmtDate(b.endDate)}
                  </p>
                  <p className="text-xs text-body">
                    Rent: ৳{Number(b.rentAmount).toLocaleString()} · Deposit: ৳
                    {Number(b.depositAmount).toLocaleString()}
                    {b.goodsType ? ` · Goods: ${b.goodsType}` : ''}
                  </p>
                  {b.notes && <p className="text-xs text-heading">Note: {b.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {b.status === 'requested' && (
                    <>
                      <Button
                        size="sm"
                        loading={busyId === b._id}
                        onClick={() => handleApprove(b)}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-error hover:bg-error/10"
                        onClick={() => setRejectTarget(b)}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  {b.status === 'approved' && b.paymentStatus === 'paid' && (
                    <Button
                      size="sm"
                      loading={busyId === b._id}
                      onClick={() => handleActivate(b)}
                    >
                      Activate
                    </Button>
                  )}
                  {b.status === 'active' && (
                    <Button
                      size="sm"
                      loading={busyId === b._id}
                      onClick={() => handleComplete(b)}
                    >
                      Mark Completed
                    </Button>
                  )}
                  <Link to={`/bookings/${b._id}`}>
                    <Button size="sm" variant="secondary">
                      Manage / Inventory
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
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Booking Request"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button loading={busyId === rejectTarget?._id} onClick={handleRejectConfirm}>
              Confirm rejection
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p>
            Let <strong>{rejectTarget?.brand?.name}</strong> know why this request cannot be accepted.
          </p>
          <Textarea
            label="Reason"
            placeholder="e.g. Dates conflict with family renovation."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
        </div>
      </Modal>
    </DashboardLayout>
  );
}
