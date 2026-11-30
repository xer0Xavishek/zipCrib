import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Spinner } from '../../components';
import QrCodeSvg from '../../components/QrCodeSvg';
import { verifyQrReceiptApi } from '../../api/inventory';
import PublicLayout from '../../layouts/PublicLayout';

/**
 * QrReceiptPage — public verification page opened when scanning an
 * inventory handover QR code (`/verify/inventory/:qrToken`).
 */
export default function QrReceiptPage() {
  const { qrToken } = useParams();
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    verifyQrReceiptApi(qrToken)
      .then((res) => {
        if (active) setReceipt(res.data?.receipt || null);
      })
      .catch((err) => {
        if (active) setErrorMsg(err.response?.data?.message || 'Receipt not found');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [qrToken]);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-12">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" className="text-primary" />
          </div>
        ) : !receipt || errorMsg ? (
          <EmptyState
            title="Verification failed"
            description={errorMsg || 'This QR handover receipt could not be verified.'}
            action={
              <Link to="/">
                <Button variant="secondary">Return Home</Button>
              </Link>
            }
          />
        ) : (
          <Card padding="lg" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-alt pb-4">
              <div>
                <Badge variant="primary">Verified Handover Receipt</Badge>
                <h1 className="mt-2 font-display text-2xl text-heading">
                  {receipt.booking?.listing?.title || 'ZipCrib Storage'}
                </h1>
                <p className="text-xs text-body">
                  {receipt.booking?.listing?.area} · {receipt.booking?.listing?.address}
                </p>
              </div>
              <QrCodeSvg value={window.location.href} size={110} />
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-body">Handover Type</p>
                <p className="font-semibold capitalize text-heading">
                  {receipt.type.replace('_', '-')}
                </p>
              </div>
              <div>
                <p className="text-xs text-body">Confirmed At</p>
                <p className="font-medium text-heading">
                  {new Date(receipt.confirmedAt).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-body">Submitted By (Brand)</p>
                <p className="font-medium text-heading">{receipt.createdBy?.name}</p>
              </div>
              <div>
                <p className="text-xs text-body">Confirmed By (Owner)</p>
                <p className="font-medium text-heading">{receipt.confirmedBy?.name}</p>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-body">
                Confirmed Items
              </h2>
              <ul className="divide-y divide-surface-alt rounded-xl border border-surface-alt">
                {(receipt.items || []).map((it, idx) => (
                  <li key={`${it.sku}-${idx}`} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <span className="font-mono text-xs text-body">{it.sku}</span> ·{' '}
                      <strong className="text-heading">{it.name}</strong>
                      {it.conditionNote && (
                        <p className="text-xs text-body">{it.conditionNote}</p>
                      )}
                    </div>
                    <span className="font-semibold text-heading">×{it.quantity}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <Button variant="secondary" onClick={() => window.print()}>
                Print Receipt
              </Button>
            </div>
          </Card>
        )}
      </div>
    </PublicLayout>
  );
}
