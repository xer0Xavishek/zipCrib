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
  useToast,
} from '../../components';
import {
  archiveListingApi,
  deleteListingApi,
  getMyListingsApi,
} from '../../api/listings';
import DashboardLayout from '../../layouts/DashboardLayout';

const STATUS_VARIANTS = {
  published: 'primary',
  pending: 'highlight',
  draft: 'sage',
  paused: 'neutral',
  rejected: 'error',
  archived: 'neutral',
};

const UNIT_LABELS = {
  per_shelf: 'per shelf',
  per_sqft: 'per sq ft',
  per_day: 'per day',
  per_month: 'per month',
};

/**
 * MySpacesPage — Owner dashboard view listing all spaces owned by the user.
 */
export default function MySpacesPage() {
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadSpaces = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getMyListingsApi({ page, limit: 12 });
      setItems(res.data?.items || []);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load your spaces');
    } finally {
      setLoading(false);
    }
  }, [page, toast]);

  useEffect(() => {
    loadSpaces();
  }, [loadSpaces]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteListingApi(deleteTarget._id);
      setItems((prev) => prev.filter((item) => item._id !== deleteTarget._id));
      toast.success('Space deleted');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete listing');
    } finally {
      setDeleting(false);
    }
  };

  const handleArchive = async (listing) => {
    try {
      const res = await archiveListingApi(listing._id);
      setItems((prev) =>
        prev.map((item) => (item._id === listing._id ? res.data.listing : item))
      );
      toast.success('Space archived');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not archive listing');
    }
  };

  return (
    <DashboardLayout role="owner" title="My Spaces">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-body">
            Manage your ground-floor storage listings, photos, pricing, and availability.
          </p>
          <Link to="/owner/spaces/new">
            <Button>+ Add Space</Button>
          </Link>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" className="text-primary" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="You have not listed any spaces yet"
            description="Create your first ground-floor space listing with photos, map pin, and pricing in BDT."
            action={
              <Link to="/owner/spaces/new">
                <Button>Create your first listing</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((space) => {
              const photoUrl = space.photos?.[0]?.url;
              return (
                <Card key={space._id} padding="none" className="overflow-hidden flex flex-col">
                  <div className="relative aspect-[16/10] bg-surface-alt/60">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={space.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-body">
                        No photo yet
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex gap-1.5">
                      <Badge
                        variant={STATUS_VARIANTS[space.status] || 'sage'}
                        className="capitalize"
                      >
                        {space.status}
                      </Badge>
                      {space.returnsFriendly && (
                        <Badge variant="highlight">Returns-friendly</Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4 gap-3">
                    <div className="space-y-1">
                      <h2 className="font-display text-lg text-heading line-clamp-1">
                        {space.title}
                      </h2>
                      <p className="text-xs text-body line-clamp-1">
                        {space.area} · {space.address}
                      </p>
                      <p className="text-sm font-semibold text-heading pt-1">
                        ৳{Number(space.rent || 0).toLocaleString()}{' '}
                        <span className="text-xs font-normal text-body">
                          / {UNIT_LABELS[space.pricingUnit] || space.pricingUnit}
                        </span>
                      </p>
                      <p className="text-xs text-body">
                        {space.availableArea} / {space.totalArea} sq ft available
                      </p>
                      {space.status === 'rejected' && space.rejectionReason && (
                        <p className="text-xs text-error pt-1">
                          Rejected: {space.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-surface-alt pt-3">
                      <Link to={`/owner/spaces/${space._id}/edit`}>
                        <Button size="sm" variant="secondary">
                          Edit
                        </Button>
                      </Link>
                      <Link to={`/listings/${space._id}`}>
                        <Button size="sm" variant="ghost">
                          Preview
                        </Button>
                      </Link>
                      {space.status !== 'archived' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleArchive(space)}
                        >
                          Archive
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-error hover:bg-error/10 ml-auto"
                        onClick={() => setDeleteTarget(space)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Space Listing"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={deleting}
              className="bg-error hover:bg-error/90"
              onClick={handleConfirmDelete}
            >
              Delete listing
            </Button>
          </>
        }
      >
        <p>
          Are you sure you want to permanently delete{' '}
          <strong>{deleteTarget?.title}</strong>? Spaces with approved or active bookings cannot be
          deleted and must be archived instead.
        </p>
      </Modal>
    </DashboardLayout>
  );
}
