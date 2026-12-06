import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Select,
  Spinner,
  StarRating,
  Textarea,
  useToast,
} from './index';
import { createReviewApi, getBookingReviewsApi } from '../api/reviews';
import { useAuth } from '../context/AuthContext';

const SENTIMENT_BADGE = {
  positive: 'primary',
  neutral: 'neutral',
  negative: 'error',
};

const RATING_OPTIONS = [
  { value: '5', label: '5 — Excellent' },
  { value: '4', label: '4 — Good' },
  { value: '3', label: '3 — Fair' },
  { value: '2', label: '2 — Poor' },
  { value: '1', label: '1 — Very poor' },
];

/**
 * ReviewSection — Feature 2.4 (Mohammad Zubair Zaman) inside BookingDetailPage.
 * Allows Brand and Owner to rate each other once a booking is completed,
 * immediately running Gemini sentiment, theme extraction, and abuse flagging.
 */
export default function ReviewSection({ booking }) {
  const { user } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState([]);
  const [canReview, setCanReview] = useState(false);

  const [overallRating, setOverallRating] = useState('5');
  const [cleanliness, setCleanliness] = useState('5');
  const [security, setSecurity] = useState('5');
  const [communication, setCommunication] = useState('5');
  const [punctuality, setPunctuality] = useState('5');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBookingReviewsApi(booking._id);
      setReviews(res.data?.reviews || []);
      setCanReview(Boolean(res.data?.canReview));
    } catch {
      // Non-fatal on overview load
    } finally {
      setLoading(false);
    }
  }, [booking._id]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await createReviewApi({
        bookingId: booking._id,
        overallRating: Number(overallRating),
        categories: {
          cleanliness: Number(cleanliness),
          security: Number(security),
          communication: Number(communication),
          punctuality: Number(punctuality),
        },
        comment,
      });
      toast.success(res.message || 'Review submitted');
      setComment('');
      await loadReviews();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit review');
    } finally {
      setSubmitting(false);
    }
  };

  if (booking?.status !== 'completed' && reviews.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {canReview && (
        <Card className="space-y-4 border-sage-fill bg-white">
          <div>
            <h3 className="font-display text-xl text-heading">
              Leave a Verified Review
            </h3>
            <p className="text-xs text-body">
              Share honest feedback about{' '}
              <strong>
                {user?._id === booking.brand?._id ? booking.owner?.name : booking.brand?.name}
              </strong>
              . Gemini AI extracts themes and updates the Zip Trust Score.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <Select
                label="Overall"
                value={overallRating}
                onChange={(e) => setOverallRating(e.target.value)}
                options={RATING_OPTIONS}
              />
              <Select
                label="Cleanliness"
                value={cleanliness}
                onChange={(e) => setCleanliness(e.target.value)}
                options={RATING_OPTIONS}
              />
              <Select
                label="Security"
                value={security}
                onChange={(e) => setSecurity(e.target.value)}
                options={RATING_OPTIONS}
              />
              <Select
                label="Communication"
                value={communication}
                onChange={(e) => setCommunication(e.target.value)}
                options={RATING_OPTIONS}
              />
              <Select
                label="Punctuality"
                value={punctuality}
                onChange={(e) => setPunctuality(e.target.value)}
                options={RATING_OPTIONS}
              />
            </div>

            <Textarea
              label="Review comment"
              required
              minLength={5}
              placeholder="Describe space hygiene, security during handovers, punctuality, and communication..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
            />

            <div className="flex justify-end">
              <Button type="submit" loading={submitting}>
                Submit Review
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-6">
          <Spinner size="sm" className="text-primary" />
        </div>
      ) : (
        reviews.length > 0 && (
          <Card className="space-y-3">
            <h3 className="font-display text-xl text-heading">Booking Reviews</h3>
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev._id}
                  className="rounded-lg border border-surface-alt bg-bg p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-heading">
                        {rev.reviewer?.name || 'Participant'}
                      </span>
                      <Badge variant="sage" className="capitalize">
                        {rev.direction === 'brand_to_owner' ? 'Brand → Owner' : 'Owner → Brand'}
                      </Badge>
                      {rev.aiAnalysis?.sentiment && (
                        <Badge
                          variant={SENTIMENT_BADGE[rev.aiAnalysis.sentiment] || 'neutral'}
                          className="capitalize"
                        >
                          Sentiment: {rev.aiAnalysis.sentiment}
                        </Badge>
                      )}
                      {rev.moderationStatus === 'flagged' && (
                        <Badge variant="error">Flagged for Admin Moderation</Badge>
                      )}
                      {rev.moderationStatus === 'rejected' && (
                        <Badge variant="error">Removed by Admin</Badge>
                      )}
                    </div>
                    <StarRating value={rev.overallRating} showValue />
                  </div>

                  <p className="text-sm text-body">{rev.comment}</p>

                  {rev.aiAnalysis?.themes?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {rev.aiAnalysis.themes.map((theme) => (
                        <Badge key={theme} variant="neutral" className="capitalize">
                          #{theme}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {rev.moderationStatus === 'flagged' && rev.aiAnalysis?.abuseReason && (
                    <p className="text-xs text-error">
                      Safety notice: {rev.aiAnalysis.abuseReason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )
      )}
    </div>
  );
}
