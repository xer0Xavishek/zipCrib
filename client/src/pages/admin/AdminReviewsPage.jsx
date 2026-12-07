import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Pagination,
  Spinner,
  StarRating,
  Textarea,
  useToast,
} from '../../components';
import { getAdminReviewsApi, moderateAdminReviewApi } from '../../api/admin';
import DashboardLayout from '../../layouts/DashboardLayout';

const STATUS_TABS = [
  { value: 'flagged', label: 'Flagged Queue' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All Reviews' },
];

/**
 * AdminReviewsPage — Feature 2.4 (Mohammad Zubair Zaman).
 * Displays reviews flagged by Gemini abuse/suspicion detection so Admins can
 * approve (recomputing Zip Trust Score) or reject with an audit note.
 */
export default function AdminReviewsPage() {
  const toast = useToast();

  const [status, setStatus] = useState('flagged');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [flaggedCount, setFlaggedCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectNote, setRejectNote] = useState('');
  const [busyId, setBusyId] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminReviewsApi({
        status: status === 'all' ? '' : status,
        page,
        limit: 12,
      });
      setItems(res.data?.items || []);
      setFlaggedCount(res.data?.flaggedCount || 0);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load review queue');
    } finally {
      setLoading(false);
    }
  }, [status, page, toast]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleModerate = async (reviewId, action, note = '') => {
    setBusyId(reviewId);
    try {
      const res = await moderateAdminReviewApi(reviewId, { action, note });
      toast.success(res.message || `Review ${action}d`);
      await loadQueue();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Moderation failed');
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardLayout role="admin" title="Review & Abuse Moderation Queue">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatus(tab.value);
                  setPage(1);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  status === tab.value
                    ? 'bg-primary text-white'
                    : 'border border-surface-alt bg-white text-heading hover:bg-sage-tint/50'
                }`}
              >
                {tab.label}
                {tab.value === 'flagged' && flaggedCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-highlight px-1.5 py-0.5 text-[10px] text-white">
                    {flaggedCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" className="text-primary" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="Queue clear"
            description="No reviews match this moderation status."
          />
        ) : (
          <div className="space-y-4">
            {items.map((rev) => (
              <Card key={rev._id} className="space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-surface-alt pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg text-heading">
                        {rev.listing?.title || 'Storage Booking'}
                      </span>
                      <Badge
                        variant={
                          rev.moderationStatus === 'flagged'
                            ? 'highlight'
                            : rev.moderationStatus === 'approved'
                            ? 'primary'
                            : 'error'
                        }
                        className="capitalize"
                      >
                        {rev.moderationStatus}
                      </Badge>
                      {rev.aiAnalysis?.sentiment && (
                        <Badge variant="sage" className="capitalize">
                          Sentiment: {rev.aiAnalysis.sentiment}
                        </Badge>
                      )}
                      {rev.aiAnalysis?.isAbusive && <Badge variant="error">Abusive</Badge>}
                      {rev.aiAnalysis?.isSuspicious && <Badge variant="highlight">Suspicious</Badge>}
                    </div>
                    <p className="text-xs text-body">
                      From <strong>{rev.reviewer?.name}</strong> ({rev.reviewer?.role}) →{' '}
                      <strong>{rev.reviewee?.name}</strong> ({rev.reviewee?.role}) ·{' '}
                      {new Date(rev.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <StarRating value={rev.overallRating} showValue />
                </div>

                <p className="text-sm text-heading">{rev.comment}</p>

                {rev.aiAnalysis?.abuseReason && (
                  <div className="rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
                    <strong>Gemini Flag Reason:</strong> {rev.aiAnalysis.abuseReason}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <Badge variant="neutral">Cleanliness: {rev.categories?.cleanliness}/5</Badge>
                    <Badge variant="neutral">Security: {rev.categories?.security}/5</Badge>
                    <Badge variant="neutral">Comm: {rev.categories?.communication}/5</Badge>
                    <Badge variant="neutral">Punctuality: {rev.categories?.punctuality}/5</Badge>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {rev.moderationStatus !== 'approved' && (
                      <Button
                        size="sm"
                        loading={busyId === rev._id}
                        onClick={() => handleModerate(rev._id, 'approve')}
                      >
                        Approve &amp; Publish
                      </Button>
                    )}
                    {rev.moderationStatus !== 'rejected' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-error hover:bg-error/10"
                        loading={busyId === rev._id}
                        onClick={() => {
                          setRejectTarget(rev);
                          setRejectNote('');
                        }}
                      >
                        Reject &amp; Hide
                      </Button>
                    )}
                  </div>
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
        title="Reject Flagged Review"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={busyId === rejectTarget?._id}
              onClick={async () => {
                const targetId = rejectTarget._id;
                setRejectTarget(null);
                await handleModerate(targetId, 'reject', rejectNote);
              }}
            >
              Confirm Rejection
            </Button>
          </>
        }
      >
        <Textarea
          label="Moderation note (sent to reviewer)"
          placeholder="e.g. Violates community standards / includes off-platform phone solicitation."
          value={rejectNote}
          onChange={(e) => setRejectNote(e.target.value)}
          rows={3}
        />
      </Modal>
    </DashboardLayout>
  );
}
