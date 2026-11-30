import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Spinner,
  Textarea,
  useToast,
} from './index';
import QrCodeSvg from './QrCodeSvg';
import {
  confirmInventoryLogApi,
  createInventoryLogApi,
  createReturnParcelApi,
  getBookingInventoryApi,
  updateReturnStatusApi,
  uploadInventoryPhotoApi,
} from '../api/inventory';
import { useAuth } from '../context/AuthContext';

const RETURN_STEPS = [
  { key: 'received', label: 'Received' },
  { key: 'condition_checked', label: 'Condition Checked' },
  { key: 'handed_back', label: 'Handed Back' },
];

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * InventoryTab — Feature 1.4 (Zubair) inside BookingDetailPage.
 * Covers SKU check-in/check-out logs with photos, owner confirmation + QR receipt,
 * check-in vs check-out difference report, and failed-delivery returns stepper.
 */
export default function InventoryTab({ booking }) {
  const { user } = useAuth();
  const toast = useToast();

  const isBrand = booking?.brand?._id === user?._id || booking?.brand === user?._id;
  const isOwner = booking?.owner?._id === user?._id || booking?.owner === user?._id;

  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState([]);
  const [returns, setReturns] = useState([]);
  const [ledger, setLedger] = useState([]);

  // New log form (Brand)
  const [logType, setLogType] = useState('check_in');
  const [items, setItems] = useState([
    { sku: '', name: '', quantity: 1, conditionNote: '', file: null },
  ]);
  const [submittingLog, setSubmittingLog] = useState(false);

  // QR modal & Mismatch modal
  const [qrReceiptLog, setQrReceiptLog] = useState(null);
  const [mismatchLog, setMismatchLog] = useState(null);
  const [mismatchNote, setMismatchNote] = useState('');

  // Returns form
  const [courier, setCourier] = useState('Steadfast');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [orderReference, setOrderReference] = useState('');
  const [returnNotes, setReturnNotes] = useState('');
  const [returnFile, setReturnFile] = useState(null);
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBookingInventoryApi(booking._id);
      setLogs(res.data?.logs || []);
      setReturns(res.data?.returns || []);
      setLedger(res.data?.ledger || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load inventory logs');
    } finally {
      setLoading(false);
    }
  }, [booking._id, toast]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const updateItemRow = (idx, field, val) => {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };

  const handleLogSubmit = async (e) => {
    e.preventDefault();
    setSubmittingLog(true);
    try {
      const prepared = [];
      for (const row of items) {
        const photos = [];
        if (row.file) {
          const dataUrl = await readFileAsDataUrl(row.file);
          const up = await uploadInventoryPhotoApi(dataUrl);
          photos.push(up.data);
        }
        prepared.push({
          sku: row.sku.trim(),
          name: row.name.trim(),
          quantity: Number(row.quantity),
          conditionNote: row.conditionNote.trim(),
          photos,
        });
      }

      const res = await createInventoryLogApi(booking._id, { type: logType, items: prepared });
      toast.success(res.message || 'Inventory log submitted');
      setItems([{ sku: '', name: '', quantity: 1, conditionNote: '', file: null }]);
      await loadInventory();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit inventory log');
    } finally {
      setSubmittingLog(false);
    }
  };

  const handleConfirmLog = async (logId) => {
    try {
      const res = await confirmInventoryLogApi(logId, { mismatchFlagged: false });
      toast.success(res.message || 'Handover confirmed');
      await loadInventory();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not confirm handover');
    }
  };

  const handleFlagMismatch = async () => {
    if (!mismatchLog) return;
    try {
      await confirmInventoryLogApi(mismatchLog._id, {
        mismatchFlagged: true,
        mismatchNote,
      });
      toast.warning('Mismatch flagged');
      setMismatchLog(null);
      setMismatchNote('');
      await loadInventory();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not flag mismatch');
    }
  };

  const handleCreateReturn = async (e) => {
    e.preventDefault();
    setSubmittingReturn(true);
    try {
      const conditionPhotos = [];
      if (returnFile) {
        const dataUrl = await readFileAsDataUrl(returnFile);
        const up = await uploadInventoryPhotoApi(dataUrl);
        conditionPhotos.push(up.data);
      }

      await createReturnParcelApi(booking._id, {
        courier,
        trackingNumber,
        orderReference,
        notes: returnNotes,
        conditionPhotos,
      });
      toast.success('Return parcel logged');
      setTrackingNumber('');
      setOrderReference('');
      setReturnNotes('');
      setReturnFile(null);
      await loadInventory();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not log return parcel');
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleAdvanceReturn = async (parcel, nextStatus) => {
    try {
      await updateReturnStatusApi(parcel._id, { status: nextStatus });
      toast.success(`Parcel updated to ${nextStatus.replace('_', ' ')}`);
      await loadInventory();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update parcel status');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" className="text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* 1. Running Ledger & Difference Report */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-xl text-heading">
              Check-In vs Check-Out Difference Report
            </h3>
            <p className="text-xs text-body">
              Compares owner-confirmed check-in and check-out quantities per SKU.
            </p>
          </div>
          <Badge variant="sage">{ledger.length} SKUs tracked</Badge>
        </div>

        {ledger.length === 0 ? (
          <EmptyState
            title="No confirmed SKU movements yet"
            description="Once the brand submits a check-in log and the owner confirms it, SKU balances appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-alt bg-bg/60 text-xs uppercase text-body">
                <tr>
                  <th className="px-3 py-2">SKU</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Checked In</th>
                  <th className="px-3 py-2">Checked Out</th>
                  <th className="px-3 py-2">Difference / Remaining</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-alt">
                {ledger.map((row) => (
                  <tr
                    key={row.sku}
                    className={row.hasDifference ? 'bg-highlight/5' : ''}
                  >
                    <td className="px-3 py-2 font-mono text-xs text-heading">{row.sku}</td>
                    <td className="px-3 py-2 font-medium text-heading">{row.name}</td>
                    <td className="px-3 py-2">{row.checkInQty}</td>
                    <td className="px-3 py-2">{row.checkOutQty}</td>
                    <td className="px-3 py-2 font-semibold text-heading">
                      {row.remainingQty > 0 ? `+${row.remainingQty}` : row.remainingQty}
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          row.status === 'balanced'
                            ? 'primary'
                            : row.status === 'in_storage'
                            ? 'highlight'
                            : 'error'
                        }
                      >
                        {row.status === 'balanced'
                          ? 'Balanced (0)'
                          : row.status === 'in_storage'
                          ? `${row.remainingQty} in storage`
                          : 'Excess check-out'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 2. Brand Check-in / Check-out Form */}
      {isBrand && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-xl text-heading">Log Inventory Handover</h3>
            <Select
              aria-label="Handover type"
              value={logType}
              onChange={(e) => setLogType(e.target.value)}
              options={[
                { value: 'check_in', label: 'Check-In (Stock In)' },
                { value: 'check_out', label: 'Check-Out (Partial / Final Pickup)' },
              ]}
            />
          </div>

          <form onSubmit={handleLogSubmit} className="space-y-3">
            {items.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl border border-surface-alt bg-bg/40 p-3 items-end"
              >
                <Input
                  label="SKU"
                  required
                  placeholder="SKU-101"
                  value={row.sku}
                  onChange={(e) => updateItemRow(idx, 'sku', e.target.value)}
                  wrapperClassName="sm:col-span-2"
                />
                <Input
                  label="Item name"
                  required
                  placeholder="Cotton Kurtis"
                  value={row.name}
                  onChange={(e) => updateItemRow(idx, 'name', e.target.value)}
                  wrapperClassName="sm:col-span-3"
                />
                <Input
                  label="Qty"
                  type="number"
                  min="1"
                  required
                  value={row.quantity}
                  onChange={(e) => updateItemRow(idx, 'quantity', e.target.value)}
                  wrapperClassName="sm:col-span-2"
                />
                <Input
                  label="Condition note"
                  placeholder="Sealed carton"
                  value={row.conditionNote}
                  onChange={(e) => updateItemRow(idx, 'conditionNote', e.target.value)}
                  wrapperClassName="sm:col-span-3"
                />
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label className="text-xs font-medium text-heading">Photo (opt)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => updateItemRow(idx, 'file', e.target.files?.[0] || null)}
                    className="text-xs text-body"
                  />
                </div>
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    { sku: '', name: '', quantity: 1, conditionNote: '', file: null },
                  ])
                }
              >
                + Add another SKU row
              </Button>
              <Button type="submit" loading={submittingLog}>
                Submit {logType === 'check_in' ? 'Check-In' : 'Check-Out'} Log
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* 3. Handover Logs + Owner Confirm + QR Receipt */}
      <div className="space-y-3">
        <h3 className="font-display text-xl text-heading">Handover History</h3>
        {logs.length === 0 ? (
          <EmptyState
            title="No inventory handover logs yet"
            description="Brands submit check-in and check-out item lists here; owners confirm them to mint a QR receipt."
          />
        ) : (
          logs.map((log) => (
            <Card key={log._id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={log.type === 'check_in' ? 'sage' : 'neutral'}>
                    {log.type === 'check_in' ? 'Check-In' : 'Check-Out'}
                  </Badge>
                  {log.confirmedByOwner ? (
                    <Badge variant="primary">Confirmed · QR Ready</Badge>
                  ) : log.mismatchFlagged ? (
                    <Badge variant="error">Mismatch Flagged</Badge>
                  ) : (
                    <Badge variant="highlight">Awaiting Owner Confirmation</Badge>
                  )}
                  <span className="text-xs text-body">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {isOwner && !log.confirmedByOwner && (
                    <>
                      <Button size="sm" onClick={() => handleConfirmLog(log._id)}>
                        Confirm &amp; Generate QR
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-error"
                        onClick={() => setMismatchLog(log)}
                      >
                        Flag Mismatch
                      </Button>
                    </>
                  )}
                  {log.confirmedByOwner && log.qrToken && (
                    <Button size="sm" variant="secondary" onClick={() => setQrReceiptLog(log)}>
                      View / Print QR Receipt
                    </Button>
                  )}
                </div>
              </div>

              {log.mismatchFlagged && log.mismatchNote && (
                <p className="text-xs text-error">Owner note: {log.mismatchNote}</p>
              )}

              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {(log.items || []).map((it, idx) => (
                  <li
                    key={`${it.sku}-${idx}`}
                    className="flex items-center justify-between rounded-lg border border-surface-alt px-3 py-2"
                  >
                    <div>
                      <span className="font-mono text-body">{it.sku}</span> ·{' '}
                      <strong className="text-heading">{it.name}</strong>
                      {it.conditionNote && (
                        <p className="text-body">{it.conditionNote}</p>
                      )}
                    </div>
                    <span className="font-semibold text-heading">×{it.quantity}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))
        )}
      </div>

      {/* 4. Failed-Delivery Returns Log + Status Stepper */}
      <Card className="space-y-5">
        <h3 className="font-display text-xl text-heading">Failed-Delivery Returns Log</h3>

        <form onSubmit={handleCreateReturn} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <Input
            label="Courier"
            required
            value={courier}
            onChange={(e) => setCourier(e.target.value)}
          />
          <Input
            label="Tracking #"
            required
            placeholder="SF-99281"
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
          />
          <Input
            label="Order Ref"
            placeholder="ORD-402"
            value={orderReference}
            onChange={(e) => setOrderReference(e.target.value)}
          />
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-heading">Condition photo</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setReturnFile(e.target.files?.[0] || null)}
              className="text-xs text-body"
            />
          </div>
          <Button type="submit" loading={submittingReturn}>
            Log Return
          </Button>
        </form>

        {returns.length === 0 ? (
          <p className="text-sm text-body">No return parcels logged for this booking yet.</p>
        ) : (
          <div className="space-y-3">
            {returns.map((parcel) => {
              const stepIndex = RETURN_STEPS.findIndex((s) => s.key === parcel.status);
              const nextStep = RETURN_STEPS[stepIndex + 1];
              return (
                <div
                  key={parcel._id}
                  className="rounded-xl border border-surface-alt bg-bg/40 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-heading">
                        {parcel.courier} · {parcel.trackingNumber}
                      </p>
                      <p className="text-xs text-body">
                        {parcel.orderReference ? `Order ${parcel.orderReference} · ` : ''}
                        Received {new Date(parcel.receivedAt).toLocaleString()}
                      </p>
                    </div>
                    {nextStep && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleAdvanceReturn(parcel, nextStep.key)}
                      >
                        Mark {nextStep.label}
                      </Button>
                    )}
                  </div>

                  {/* Visual 3-step status stepper */}
                  <ol className="grid grid-cols-3 gap-2 text-xs">
                    {RETURN_STEPS.map((st, idx) => {
                      const done = idx <= stepIndex;
                      return (
                        <li
                          key={st.key}
                          className={`rounded-lg border px-2.5 py-1.5 text-center font-medium ${
                            done
                              ? 'border-primary bg-sage-tint text-heading'
                              : 'border-surface-alt bg-white text-body'
                          }`}
                        >
                          {idx + 1}. {st.label}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* QR Receipt Modal */}
      <Modal
        isOpen={Boolean(qrReceiptLog)}
        onClose={() => setQrReceiptLog(null)}
        title="Handover QR Receipt"
        footer={
          <>
            <Link
              to={`/verify/inventory/${qrReceiptLog?.qrToken}`}
              className="text-xs font-medium text-primary hover:underline mr-auto"
            >
              Open verification page →
            </Link>
            <Button variant="secondary" onClick={() => window.print()}>
              Print Receipt
            </Button>
            <Button variant="ghost" onClick={() => setQrReceiptLog(null)}>
              Close
            </Button>
          </>
        }
      >
        {qrReceiptLog && (
          <div className="flex flex-col items-center text-center space-y-3">
            <QrCodeSvg
              value={`${window.location.origin}/verify/inventory/${qrReceiptLog.qrToken}`}
              size={190}
            />
            <p className="text-xs font-mono text-heading">
              Token: {qrReceiptLog.qrToken}
            </p>
            <p className="text-xs text-body">
              Scan this QR code to verify confirmed{' '}
              <strong>{qrReceiptLog.type.replace('_', '-')}</strong> items for this booking.
            </p>
          </div>
        )}
      </Modal>

      {/* Mismatch Modal */}
      <Modal
        isOpen={Boolean(mismatchLog)}
        onClose={() => setMismatchLog(null)}
        title="Flag Inventory Mismatch"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMismatchLog(null)}>
              Cancel
            </Button>
            <Button onClick={handleFlagMismatch}>Submit Flag</Button>
          </>
        }
      >
        <Textarea
          label="Describe the mismatch"
          placeholder="e.g. Received 18 cartons instead of 20 listed."
          value={mismatchNote}
          onChange={(e) => setMismatchNote(e.target.value)}
          rows={3}
        />
      </Modal>
    </div>
  );
}
