import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Spinner } from '../../components';
import { getInvoiceByIdApi } from '../../api/invoices';

const INV_BADGE = {
  paid: 'primary',
  unpaid: 'highlight',
  overdue: 'error',
  void: 'neutral',
};

/**
 * InvoicePrintPage (/invoices/:id/print) — Feature 3.6 (Tabassum Subah Upoma).
 * Official printable PDF Invoice & Payment Receipt with due date, late-fee breakdown,
 * and Stripe Checkout confirmation timestamp.
 */
export default function InvoicePrintPage() {
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await getInvoiceByIdApi(id);
        setInvoice(res.data?.invoice || null);
      } catch (err) {
        setError(err.response?.data?.message || 'Could not load invoice');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center space-y-4">
        <p className="text-error">{error || 'Invoice not found'}</p>
        <Link to="/brand/bookings">
          <Button variant="outline">Back to Bookings</Button>
        </Link>
      </div>
    );
  }

  const bookingId = invoice.booking?._id || invoice.booking;

  return (
    <div className="min-h-screen bg-bg print:bg-white py-8 px-4 print:p-0">
      <div className="mx-auto max-w-3xl mb-4 flex items-center justify-between print:hidden">
        <Link to={`/bookings/${bookingId}?tab=invoices`}>
          <Button variant="outline" size="sm">← Back to Booking Invoices</Button>
        </Link>
        <Button size="sm" onClick={() => window.print()}>
          Print / Save PDF Receipt
        </Button>
      </div>

      <article className="mx-auto max-w-3xl rounded-xl border border-surface-alt bg-white p-8 shadow-sm print:border-0 print:shadow-none space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-surface-alt pb-5">
          <div>
            <p className="font-display text-2xl font-semibold text-heading">
              {invoice.status === 'paid' ? 'ZipCrib Payment Receipt' : 'ZipCrib Monthly Tax Invoice'}
            </p>
            <p className="mt-1 font-mono text-sm text-heading">{invoice.invoiceNumber}</p>
          </div>
          <div className="text-right space-y-1">
            <Badge variant={INV_BADGE[invoice.status] || 'neutral'}>
              {invoice.status.toUpperCase()}
            </Badge>
            <p className="text-xs text-body">Billing Month: {invoice.billingMonth}</p>
            <p className="text-xs text-body">Due Date: {new Date(invoice.dueDate).toLocaleDateString()}</p>
          </div>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
          <div>
            <p className="uppercase text-body">Billed To (Brand)</p>
            <p className="mt-1 font-semibold text-heading">{invoice.brand?.name}</p>
            <p className="text-body">{invoice.brand?.email}</p>
            {invoice.brand?.phone && <p className="text-body">{invoice.brand.phone}</p>}
          </div>
          <div>
            <p className="uppercase text-body">Space Provider (Owner)</p>
            <p className="mt-1 font-semibold text-heading">{invoice.owner?.name}</p>
            <p className="text-body">{invoice.owner?.email}</p>
            {invoice.owner?.phone && <p className="text-body">{invoice.owner.phone}</p>}
          </div>
        </section>

        <section className="rounded-lg border border-surface-alt overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-bg/70 text-xs uppercase text-body">
              <tr>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Period</th>
                <th className="py-3 px-4 text-right">Amount (BDT)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-alt">
              <tr>
                <td className="py-3 px-4">
                  <p className="font-medium text-heading">
                    Monthly Storage Rent — {invoice.listing?.title}
                  </p>
                  <p className="text-xs text-body">
                    {invoice.listing?.address}, {invoice.listing?.area}
                    {invoice.booking?.areaRequested ? ` · ${invoice.booking.areaRequested} sq ft` : ''}
                  </p>
                </td>
                <td className="py-3 px-4 text-xs text-body">
                  {new Date(invoice.periodStart).toLocaleDateString()} –{' '}
                  {new Date(invoice.periodEnd).toLocaleDateString()}
                </td>
                <td className="py-3 px-4 text-right font-medium text-heading">
                  ৳{Number(invoice.baseRentAmount || 0).toLocaleString()}
                </td>
              </tr>
              {invoice.lateFeeAmount > 0 && (
                <tr>
                  <td className="py-3 px-4 text-error">
                    Overdue Late Fee ({invoice.lateFeeRule?.feePercent || 5}% after{' '}
                    {invoice.lateFeeRule?.graceDays ?? 3}d grace)
                  </td>
                  <td className="py-3 px-4 text-xs text-body">
                    Marked {invoice.overdueMarkedAt ? new Date(invoice.overdueMarkedAt).toLocaleDateString() : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-medium text-error">
                    ৳{Number(invoice.lateFeeAmount || 0).toLocaleString()}
                  </td>
                </tr>
              )}
              <tr className="bg-bg/50 font-semibold text-heading">
                <td colSpan={2} className="py-3 px-4 text-right">
                  Total {invoice.status === 'paid' ? 'Paid' : 'Amount Due'}
                </td>
                <td className="py-3 px-4 text-right text-lg text-primary">
                  ৳{Number(invoice.totalAmount || 0).toLocaleString()}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <footer className="border-t border-surface-alt pt-4 text-xs text-body space-y-1">
          {invoice.status === 'paid' ? (
            <p className="text-primary font-medium">
              ✓ Paid via Stripe Checkout on {new Date(invoice.paidAt).toLocaleString()}
              {invoice.stripePaymentIntentId ? ` (Payment Intent: ${invoice.stripePaymentIntentId})` : ''}
            </p>
          ) : (
            <p>
              Late-Fee Policy: {invoice.lateFeeRule?.graceDays ?? 3} day grace period after due date;{' '}
              {invoice.lateFeeRule?.feePercent ?? 5}% late surcharge thereafter.
            </p>
          )}
          <p className="text-[11px]">Issued electronically by ZipCrib Billing Engine.</p>
        </footer>
      </article>
    </div>
  );
}
