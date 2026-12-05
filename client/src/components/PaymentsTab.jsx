import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Input,
  Spinner,
  Textarea,
  useToast,
} from './index';
import {
  createCheckoutSessionApi,
  getBookingPaymentApi,
  settleDepositApi,
  verifyPaymentSessionApi,
} from '../api/payments';
import { useAuth } from '../context/AuthContext';

const DEPOSIT_BADGE = {
  none: 'neutral',
  held: 'highlight',
  refunded: 'primary',
  partially_refunded: 'sage',
  forfeited: 'error',
};

/**
 * PaymentsTab — Feature 2.3 (Tabassum Subah Upoma).
 * Handles Stripe Checkout payment (first rent + refundable deposit + fee)
 * and post-checkout Owner inspection deposit refund / deduction settlement.
 */
export default function PaymentsTab({ booking, onPaymentChange }) {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const isBrand = booking?.brand?._id === user?._id || booking?.brand === user?._id;
  const isOwner = booking?.owner?._id === user?._id || booking?.owner === user?._id;

  const [loading, setLoading] = useState(true);
  const [payment, setPayment] = useState(null);
  const [checkoutEligible, setCheckoutEligible] = useState(false);
  const [canSettleDeposit, setCanSettleDeposit] = useState(false);

  const [paying, setPaying] = useState(false);
  const [settling, setSettling] = useState(false);
  const [settlementMode, setSettlementMode] = useState('full'); // 'full' | 'partial'
  const [deductionAmount, setDeductionAmount] = useState('0');
  const [inspectionNote, setInspectionNote] = useState('');

  const loadPayment = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBookingPaymentApi(booking._id);
      setPayment(res.data?.payment || null);
      setCheckoutEligible(Boolean(res.data?.checkoutEligible));
      setCanSettleDeposit(Boolean(res.data?.canSettleDeposit));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load payment details');
    } finally {
      setLoading(false);
    }
  }, [booking._id, toast]);

  useEffect(() => {
    const paymentResult = searchParams.get('payment');
    const sessionId = searchParams.get('session_id');

    async function handleReturnOrLoad() {
      if (paymentResult === 'success' && sessionId) {
        setLoading(true);
        try {
          await verifyPaymentSessionApi(sessionId);
          toast.success('Stripe payment confirmed! Security deposit is now held securely.');
          const cleaned = new URLSearchParams(searchParams);
          cleaned.delete('payment');
          cleaned.delete('session_id');
          setSearchParams(cleaned, { replace: true });
          if (onPaymentChange) await onPaymentChange();
        } catch (err) {
          toast.error(err.response?.data?.message || 'Could not verify Stripe session');
        }
      } else if (paymentResult === 'cancelled') {
        toast.info('Stripe Checkout was cancelled. You can complete payment anytime.');
        const cleaned = new URLSearchParams(searchParams);
        cleaned.delete('payment');
        setSearchParams(cleaned, { replace: true });
      }
      await loadPayment();
    }

    handleReturnOrLoad();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking._id]);

  const handleCheckout = async () => {
    setPaying(true);
    try {
      const res = await createCheckoutSessionApi(booking._id);
      const url = res.data?.checkoutUrl;
      if (!url) throw new Error('Stripe Checkout URL missing');
      window.location.href = url;
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not start Stripe Checkout');
      setPaying(false);
    }
  };

  const handleSettle = async (e) => {
    e.preventDefault();
    const deduction = settlementMode === 'full' ? 0 : Math.round(Number(deductionAmount) || 0);
    setSettling(true);
    try {
      const res = await settleDepositApi(booking._id, {
        deductionAmount: deduction,
        inspectionNote,
      });
      toast.success(res.message || 'Security deposit settled');
      await loadPayment();
      if (onPaymentChange) await onPaymentChange();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to settle deposit');
    } finally {
      setSettling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="md" className="text-primary" />
      </div>
    );
  }

  const rentAmount = Number(payment?.rentAmount ?? booking.rentAmount ?? 0);
  const depositAmount = Number(payment?.depositAmount ?? booking.depositAmount ?? 0);
  const platformFee = Number(payment?.platformFee ?? booking.platformFee ?? 0);
  const totalAmount = rentAmount + depositAmount + platformFee;
  const maxDeduction = depositAmount;
  const previewRefund =
    settlementMode === 'full'
      ? depositAmount
      : Math.max(0, depositAmount - (Math.round(Number(deductionAmount) || 0)));

  return (
    <div className="space-y-6">
      {/* Payment Breakdown Card */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-surface-alt pb-4">
          <div>
            <h3 className="font-display text-xl text-heading">Rent &amp; Security Deposit Summary</h3>
            <p className="text-xs text-body">
              First rent period + refundable security deposit processed via Stripe Checkout (Test Mode).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge
              variant={
                booking.paymentStatus === 'paid' || booking.paymentStatus === 'refunded'
                  ? 'primary'
                  : booking.paymentStatus === 'partially_refunded'
                  ? 'sage'
                  : 'neutral'
              }
              className="capitalize"
            >
              Payment: {(payment?.status || booking.paymentStatus || 'unpaid').replace(/_/g, ' ')}
            </Badge>
            {depositAmount > 0 && (
              <Badge
                variant={DEPOSIT_BADGE[payment?.depositStatus || 'none'] || 'neutral'}
                className="capitalize"
              >
                Deposit: {(payment?.depositStatus || (booking.paymentStatus === 'paid' ? 'held' : 'unpaid')).replace(/_/g, ' ')}
              </Badge>
            )}
          </div>
        </div>

        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-body">First rent period ({booking.areaRequested} sq ft)</dt>
            <dd className="font-medium text-heading">৳{rentAmount.toLocaleString()}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-body">Refundable security deposit</dt>
            <dd className="font-medium text-heading">৳{depositAmount.toLocaleString()}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-body">Platform service fee (5%)</dt>
            <dd className="font-medium text-heading">৳{platformFee.toLocaleString()}</dd>
          </div>
          <div className="flex justify-between border-t border-surface-alt pt-2 text-base font-semibold text-heading">
            <dt>Total payable</dt>
            <dd>৳{totalAmount.toLocaleString()}</dd>
          </div>
        </dl>

        {/* Brand pay action */}
        {isBrand && booking.status === 'approved' && booking.paymentStatus === 'unpaid' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-sage-fill bg-sage-tint/30 p-4">
            <p className="text-xs text-heading">
              Your booking is approved! Pay rent and refundable deposit via Stripe Checkout to unlock activation.
            </p>
            <Button loading={paying} onClick={handleCheckout} className="shrink-0">
              Pay ৳{totalAmount.toLocaleString()} with Stripe
            </Button>
          </div>
        )}

        {isBrand && booking.status === 'requested' && (
          <p className="text-xs text-body">
            Payment will unlock as soon as the space owner approves your booking request.
          </p>
        )}

        {/* Confirmation & refund metadata */}
        {payment?.paidAt && (
          <div className="rounded-lg border border-surface-alt bg-bg p-3 text-xs space-y-1">
            <p className="text-heading font-medium">
              Paid on {new Date(payment.paidAt).toLocaleString()}
            </p>
            {payment.stripeSessionId && (
              <p className="text-body font-mono truncate">Session: {payment.stripeSessionId}</p>
            )}
            {payment.settledAt && (
              <div className="border-t border-surface-alt pt-2 mt-2 space-y-1">
                <p className="text-primary font-semibold">
                  Deposit settled on {new Date(payment.settledAt).toLocaleString()}: ৳
                  {Number(payment.depositRefundedAmount || 0).toLocaleString()} refunded · ৳
                  {Number(payment.deductionAmount || 0).toLocaleString()} deducted
                </p>
                {payment.inspectionNote && (
                  <p className="text-body">Inspection note: {payment.inspectionNote}</p>
                )}
                {payment.stripeRefundId && (
                  <p className="text-body font-mono">Refund ID: {payment.stripeRefundId}</p>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Owner Deposit Inspection Settlement Card */}
      {(isOwner || user?.role === 'admin') &&
        payment?.status === 'paid' &&
        depositAmount > 0 &&
        payment?.depositStatus === 'held' && (
          <Card className="space-y-4">
            <div>
              <h3 className="font-display text-xl text-heading">
                Post-Checkout Security Deposit Inspection
              </h3>
              <p className="text-xs text-body">
                Refund the full ৳{depositAmount.toLocaleString()} security deposit or deduct verified
                damage/late-clearance costs after inspecting check-out inventory.
              </p>
            </div>

            {!canSettleDeposit ? (
              <div className="rounded-lg border border-surface-alt bg-bg p-3 text-xs text-body">
                Deposit settlement unlocks once an owner-confirmed <strong>check-out</strong> log
                is recorded in Inventory &amp; Returns, or when the booking is marked{' '}
                <strong>completed</strong>.
                {!checkoutEligible && ' Currently awaiting check-out or completion.'}
              </div>
            ) : (
              <form onSubmit={handleSettle} className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSettlementMode('full');
                      setDeductionAmount('0');
                    }}
                    className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                      settlementMode === 'full'
                        ? 'border-primary bg-primary text-white'
                        : 'border-surface-alt bg-white text-heading hover:bg-sage-tint/40'
                    }`}
                  >
                    Full Refund (৳{depositAmount.toLocaleString()})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettlementMode('partial')}
                    className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                      settlementMode === 'partial'
                        ? 'border-primary bg-primary text-white'
                        : 'border-surface-alt bg-white text-heading hover:bg-sage-tint/40'
                    }`}
                  >
                    Partial Deduction
                  </button>
                </div>

                {settlementMode === 'partial' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label={`Deduction amount (BDT ৳0 – ৳${maxDeduction})`}
                      type="number"
                      min="0"
                      max={maxDeduction}
                      required
                      value={deductionAmount}
                      onChange={(e) => setDeductionAmount(e.target.value)}
                    />
                    <div className="flex flex-col justify-end pb-2 text-xs text-heading">
                      Refund to Brand via Stripe:{' '}
                      <strong className="text-base text-primary">
                        ৳{previewRefund.toLocaleString()}
                      </strong>
                    </div>
                  </div>
                )}

                <Textarea
                  label={
                    settlementMode === 'partial'
                      ? 'Inspection note (required for deductions)'
                      : 'Inspection note (optional)'
                  }
                  required={settlementMode === 'partial'}
                  placeholder="Describe shelf condition, cleanliness, or any missing/damaged items..."
                  value={inspectionNote}
                  onChange={(e) => setInspectionNote(e.target.value)}
                  rows={2}
                />

                <div className="flex justify-end">
                  <Button type="submit" loading={settling}>
                    {settlementMode === 'full'
                      ? `Refund Full Deposit (৳${depositAmount.toLocaleString()})`
                      : `Settle Deposit (Refund ৳${previewRefund.toLocaleString()})`}
                  </Button>
                </div>
              </form>
            )}
          </Card>
        )}
    </div>
  );
}
