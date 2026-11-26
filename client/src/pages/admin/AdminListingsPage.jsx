import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Pagination,
  Select,
  Spinner,
  Textarea,
  useToast,
} from '../../components';
import { getAdminListingsApi, updateAdminListingStatusApi } from '../../api/admin';
import DashboardLayout from '../../layouts/DashboardLayout';

const STATUS_BADGE = {
  published: 'primary',
  pending: 'highlight',
  paused: 'neutral',
  rejected: 'error',
  draft: 'sage',
  archived: 'neutral',
};

/**
 * AdminListingsPage — list, search, approve, reject, or pause listings.
 */
export default function AdminListingsPage() {
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submittingId, setSubmittingId] = useState('');

  const loadListings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminListingsApi({ search, status, page, limit: 12 });
      setItems(res.data?.items || []);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load listings');
    } finally {
      setLoading(false);
    }
  }, [search, status, page, toast]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const changeStatus = async (listingId, nextStatus, reason = '') => {
    setSubmittingId(listingId);
    try {
      const res = await updateAdminListingStatusApi(listingId, {
        status: nextStatus,
        rejectionReason: reason,
      });
      setItems((prev) =>
        prev.map((item) => (item._id === listingId ? res.data.listing : item))
      );
      toast.success(res.message || `Listing ${nextStatus}`);
      setRejectTarget(null);
      setRejectionReason('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update listing status');
    } finally {
      setSubmittingId('');
    }
  };

  return (
    <DashboardLayout role="admin" title="Listings Moderation">
      <div className="space-y-6">
        <Card className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Search listings"
            placeholder="Title, area, or address..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Select
            label="Listing status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'pending', label: 'Pending Review' },
              { value: 'published', label: 'Published' },
              { value: 'paused', label: 'Paused' },
              { value: 'rejected', label: 'Rejected' },
              { value: 'draft', label: 'Draft' },
            ]}
          />
        </Card>

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" className="text-primary" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No listings found"
            description="When space owners submit listings, they appear here for review and moderation."
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <Card key={item._id} className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg text-heading">{item.title}</h2>
                    <Badge variant={STATUS_BADGE[item.status] || 'sage'} className="capitalize">
                      {item.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-body">
                    {item.area} · {item.address} · {item.totalArea} sq ft · ৳{item.rent} ({item.pricingUnit})
                  </p>
                  <p className="text-xs text-body">
                    Owner: <strong>{item.owner?.name || 'Unknown'}</strong> ({item.owner?.email || '—'})
                  </p>
                  {item.rejectionReason && (
                    <p className="text-xs text-error">Reason: {item.rejectionReason}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.status !== 'published' && (
                    <Button
                      size="sm"
                      loading={submittingId === item._id}
                      onClick={() => changeStatus(item._id, 'published')}
                    >
                      Approve
                    </Button>
                  )}
                  {item.status !== 'paused' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={submittingId === item._id}
                      onClick={() => changeStatus(item._id, 'paused')}
                    >
                      Pause
                    </Button>
                  )}
                  {item.status !== 'rejected' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-error hover:bg-error/10"
                      onClick={() => {
                        setRejectTarget(item);
                        setRejectionReason(item.rejectionReason || '');
                      }}
                    >
                      Reject
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}

        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      {/* Reject modal with optional reason */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Listing"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={submittingId === rejectTarget?._id}
              onClick={() => changeStatus(rejectTarget._id, 'rejected', rejectionReason)}
            >
              Confirm rejection
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p>
            Rejecting <strong>{rejectTarget?.title}</strong> will hide it from search results.
          </p>
          <Textarea
            label="Reason for owner"
            placeholder="e.g. Please upload clearer photos of ground-floor access."
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            rows={3}
          />
        </div>
      </Modal>
    </DashboardLayout>
  );
}
