import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Spinner,
  useToast,
} from '../../components';
import {
  getEarningsDashboardApi,
  getSeasonalSuggestionsApi,
  requestPayoutApi,
} from '../../api/earnings';
import { updateListingApi } from '../../api/listings';
import DashboardLayout from '../../layouts/DashboardLayout';

const PAYOUT_BADGE = {
  requested: 'highlight',
  processing: 'sage',
  paid: 'primary',
  rejected: 'error',
};

/**
 * OwnerEarningsPage (/owner/earnings) — Feature 3.2 (Sreema Roy).
 * Real-time earnings analytics, 6-month revenue chart, occupancy rate,
 * seasonal pricing suggestions with 1-click rent updates, and payout requests.
 */
export default function OwnerEarningsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [series, setSeries] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [events, setEvents] = useState([]);
  const [suggestions, setSuggestions] = useState([]);

  const [applyingId, setApplyingId] = useState('');
  const [payoutForm, setPayoutForm] = useState({
    amount: '',
    method: 'bkash',
    accountNumber: '',
    accountName: '',
    note: '',
  });
  const [submittingPayout, setSubmittingPayout] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, seasonRes] = await Promise.all([
        getEarningsDashboardApi(),
        getSeasonalSuggestionsApi(),
      ]);
      setSummary(dashRes.data?.summary || null);
      setSeries(dashRes.data?.monthlySeries || []);
      setPayouts(dashRes.data?.payouts || []);
      setEvents(seasonRes.data?.events || []);
      setSuggestions(seasonRes.data?.suggestions || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load earnings dashboard');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApplySuggestion = async (s) => {
    setApplyingId(s.listingId);
    try {
      await updateListingApi(s.listingId, { rent: s.suggestedRent });
      toast.success(`Updated rent for ${s.title} to ৳${s.suggestedRent.toLocaleString()}`);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not apply rent adjustment');
    } finally {
      setApplyingId('');
    }
  };

  const handlePayoutSubmit = async (e) => {
    e.preventDefault();
    setSubmittingPayout(true);
    try {
      const res = await requestPayoutApi({
        ...payoutForm,
        amount: Number(payoutForm.amount),
      });
      toast.success(res.message || 'Payout request submitted');
      setPayoutForm((p) => ({ ...p, amount: '', note: '' }));
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit payout request');
    } finally {
      setSubmittingPayout(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout role="owner" title="Earnings & Seasonal Pricing">
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  const maxChartValue = Math.max(1000, ...series.map((s) => s.earnings || 0));

  return (
    <DashboardLayout role="owner" title="Earnings & Seasonal Pricing">
      <div className="space-y-5">
        <p className="text-sm text-body">
          Live portfolio revenue, space occupancy, withdrawal requests, and Bangladesh peak-season pricing guidance.
        </p>

        {/* KPI Metrics */}
        {summary && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="flex flex-col justify-between min-h-[104px]">
              <p className="text-xs text-body">Net Earnings</p>
              <p className="mt-1 font-display text-2xl text-heading">
                ৳{(summary.netEarnings || 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-body">
                Gross ৳{(summary.grossRent || 0).toLocaleString()} · Fees ৳{(summary.platformFees || 0).toLocaleString()}
              </p>
            </Card>

            <Card className="flex flex-col justify-between min-h-[104px]">
              <p className="text-xs text-body">Available to Withdraw</p>
              <p className="mt-1 font-display text-2xl text-primary">
                ৳{(summary.availableBalance || 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-body">
                Pending payouts: ৳{(summary.pendingPayouts || 0).toLocaleString()}
              </p>
            </Card>

            <Card className="flex flex-col justify-between min-h-[104px]">
              <p className="text-xs text-body">Portfolio Occupancy</p>
              <p className="mt-1 font-display text-2xl text-heading">{summary.occupancyRate}%</p>
              <p className="mt-1 text-xs text-body">
                {summary.occupiedSqFt} / {summary.totalCapacitySqFt} sq ft active ({summary.activeBookingsCount} bookings)
              </p>
            </Card>

            <Card className="flex flex-col justify-between min-h-[104px]">
              <p className="text-xs text-body">Escrowed Deposits Held</p>
              <p className="mt-1 font-display text-2xl text-heading">
                ৳{(summary.heldDeposits || 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-body">Refundable upon check-out inspection</p>
            </Card>
          </div>
        )}

      {/* 6-Month Earnings Chart */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-xl text-heading">6-Month Net Earnings Trend</h2>
            <p className="text-xs text-body">Aggregated directly from confirmed Stripe payments and paid invoices.</p>
          </div>
          <Badge variant="sage">BDT (৳)</Badge>
        </div>
        <div className="grid grid-cols-6 gap-3 items-end h-40 pt-4 pb-2 px-2 rounded-xl border border-surface-alt bg-bg/50">
          {series.map((bucket) => {
            const pct = Math.max(4, Math.round(((bucket.earnings || 0) / maxChartValue) * 100));
            return (
              <div key={bucket.monthKey} className="flex flex-col items-center justify-end h-full gap-1.5">
                <span className="text-xs font-medium text-heading">
                  {bucket.earnings > 0 ? `৳${bucket.earnings.toLocaleString()}` : '৳0'}
                </span>
                <div className="w-full max-w-[44px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      bucket.earnings > 0 ? 'bg-primary' : 'bg-surface-alt'
                    }`}
                    style={{ height: `${bucket.earnings > 0 ? pct : 6}%` }}
                    title={`${bucket.label}: ৳${bucket.earnings.toLocaleString()} (${bucket.bookingsCount} payments)`}
                  />
                </div>
                <span className="text-xs text-body">{bucket.label}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Seasonal Pricing Suggestions */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-xl text-heading">Seasonal Pricing Recommendations</h2>
            <p className="text-xs text-body">
              Computed once from upcoming Bangladesh peak events and each space&apos;s historical occupancy (high occupancy applies full market uplift; newer spaces use a competitive scaled adjustment).
            </p>
          </div>
          {events[0] && (
            <Badge variant="highlight">
              Next Peak: {events[0].name} (+{events[0].upliftPercent}% market index)
            </Badge>
          )}
        </div>

        {events.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {events.map((ev) => (
              <span
                key={ev._id}
                className="rounded-lg border border-surface-alt bg-bg px-3 py-1.5 text-xs text-heading"
              >
                <strong>{ev.name}</strong> ({new Date(ev.startDate).toLocaleDateString()} –{' '}
                {new Date(ev.endDate).toLocaleDateString()}) · +{ev.upliftPercent}%
              </span>
            ))}
          </div>
        )}

        {suggestions.length === 0 ? (
          <EmptyState
            title="No listings to optimize yet"
            description="Publish a space listing to see seasonal rate recommendations."
          />
        ) : (
          <div className="space-y-3">
            {suggestions.map((s) => {
              const delta = s.suggestedRent - s.currentRent;
              return (
                <div
                  key={s.listingId}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-surface-alt p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-heading">{s.title}</span>
                      <Badge variant="neutral">{s.area}</Badge>
                      <Badge variant="sage">{s.pastOccupancyPct}% historical occupancy</Badge>
                    </div>
                    <p className="text-xs text-body">
                      {delta > 0
                        ? `Recommended adjustment: +৳${delta.toLocaleString()} (+${s.recommendedUpliftPercent}%) ahead of upcoming peak demand.`
                        : 'Current rent is already aligned with upcoming seasonal demand.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="text-xs text-body">Current: ৳{s.currentRent.toLocaleString()}</p>
                      <p className="font-display text-lg text-primary">
                        Suggested: ৳{s.suggestedRent.toLocaleString()}{' '}
                        {s.recommendedUpliftPercent > 0 && (
                          <span className="text-xs">(+{s.recommendedUpliftPercent}%)</span>
                        )}
                      </p>
                    </div>
                    {s.suggestedRent !== s.currentRent && (
                      <Button
                        loading={applyingId === s.listingId}
                        onClick={() => handleApplySuggestion(s)}
                        className="shrink-0"
                      >
                        Apply Rate
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Payout Request & History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h2 className="font-display text-xl text-heading mb-1">Request Payout</h2>
          <p className="text-xs text-body mb-4">
            Available balance: <strong>৳{(summary?.availableBalance || 0).toLocaleString()}</strong>
          </p>
          <form onSubmit={handlePayoutSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Amount (BDT ৳)"
                type="number"
                min="100"
                max={summary?.availableBalance || undefined}
                required
                placeholder="e.g. 5000"
                value={payoutForm.amount}
                onChange={(e) => setPayoutForm((p) => ({ ...p, amount: e.target.value }))}
              />
              <Select
                label="Payout Channel"
                value={payoutForm.method}
                onChange={(e) => setPayoutForm((p) => ({ ...p, method: e.target.value }))}
                options={[
                  { value: 'bkash', label: 'bKash Merchant / Personal' },
                  { value: 'nagad', label: 'Nagad' },
                  { value: 'bank', label: 'Bangladesh Bank / EFT' },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Account / Wallet Number"
                required
                placeholder="017XXXXXXXX or Bank A/C"
                value={payoutForm.accountNumber}
                onChange={(e) => setPayoutForm((p) => ({ ...p, accountNumber: e.target.value }))}
              />
              <Input
                label="Account Holder Name"
                required
                placeholder="Full beneficiary name"
                value={payoutForm.accountName}
                onChange={(e) => setPayoutForm((p) => ({ ...p, accountName: e.target.value }))}
              />
            </div>
            <Input
              label="Reference Note (optional)"
              placeholder="Branch name / routing no."
              value={payoutForm.note}
              onChange={(e) => setPayoutForm((p) => ({ ...p, note: e.target.value }))}
            />
            <Button
              type="submit"
              loading={submittingPayout}
              disabled={(summary?.availableBalance || 0) < 100}
            >
              Submit Payout Request
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="font-display text-xl text-heading mb-4">Payout Ledger ({payouts.length})</h2>
          {payouts.length === 0 ? (
            <EmptyState
              title="No payout requests yet"
              description="Submitted payout requests and settlement statuses appear here."
            />
          ) : (
            <div className="space-y-3">
              {payouts.map((p) => (
                <div
                  key={p._id}
                  className="flex items-center justify-between rounded-xl border border-surface-alt bg-bg/50 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-heading">
                      ৳{p.amount.toLocaleString()} via {p.method.toUpperCase()}
                    </p>
                    <p className="text-xs text-body">
                      {p.accountName} ({p.accountNumber}) · {new Date(p.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant={PAYOUT_BADGE[p.status] || 'neutral'}>{p.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      </div>
    </DashboardLayout>
  );
}
