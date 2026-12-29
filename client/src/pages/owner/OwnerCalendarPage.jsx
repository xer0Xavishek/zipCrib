import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Spinner,
  useToast,
} from '../../components';
import {
  createSlotApi,
  deleteSlotApi,
  disconnectCalendarApi,
  getCalendarStatusApi,
  getMySlotsApi,
  getUpcomingHandoversApi,
  rescheduleHandoverApi,
  updateSlotApi,
} from '../../api/calendar';
import { getMyListingsApi } from '../../api/listings';
import DashboardLayout from '../../layouts/DashboardLayout';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SLOT_TYPE_LABELS = {
  both: 'Drop-off & Pickup',
  drop_off: 'Drop-off Only',
  pickup: 'Pickup Only',
};

const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * OwnerCalendarPage (/owner/calendar) — Feature 3.1 (Sreema Roy).
 * Define recurring drop-off/pickup slots, connect Google Calendar OAuth,
 * and reschedule active/approved booking handovers with automatic calendar sync.
 */
export default function OwnerCalendarPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [calStatus, setCalStatus] = useState({ oauthConfigured: false, connected: false, connectedEmail: '' });
  const [listings, setListings] = useState([]);
  const [slots, setSlots] = useState([]);
  const [upcoming, setUpcoming] = useState([]);

  const [listingId, setListingId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState('0');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('13:00');
  const [slotType, setSlotType] = useState('both');
  const [note, setNote] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);

  const [editingBooking, setEditingBooking] = useState(null);
  const [reschedForm, setReschedForm] = useState({
    handoverDate: '',
    handoverStartTime: '10:00',
    handoverEndTime: '11:00',
    pickupDate: '',
    pickupStartTime: '15:00',
    pickupEndTime: '16:00',
  });
  const [rescheduling, setRescheduling] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, listingsRes, slotsRes, upcomingRes] = await Promise.all([
        getCalendarStatusApi(),
        getMyListingsApi(),
        getMySlotsApi(),
        getUpcomingHandoversApi(),
      ]);
      setCalStatus(statusRes.data || { oauthConfigured: false, connected: false, connectedEmail: '' });
      const owned = listingsRes.data?.listings || listingsRes.data?.items || [];
      setListings(owned);
      if (!listingId && owned.length > 0) {
        setListingId(owned[0]._id);
      }
      setSlots(slotsRes.data?.items || []);
      setUpcoming(upcomingRes.data?.items || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load calendar & slots');
    } finally {
      setLoading(false);
    }
  }, [listingId, toast]);

  useEffect(() => {
    const calFlag = searchParams.get('calendar');
    const calReason = searchParams.get('reason');
    if (calFlag) {
      if (calFlag === 'connected') toast.success('Google Calendar connected! Approved bookings will auto-sync.');
      else if (calFlag === 'not_configured') toast.info('Google Calendar OAuth client keys are not configured on the server yet.');
      else toast.error(calReason ? `Google Calendar failed: ${calReason}` : 'Google Calendar connection was cancelled or failed.');
      const next = new URLSearchParams(searchParams);
      next.delete('calendar');
      next.delete('reason');
      setSearchParams(next, { replace: true });
    }
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddSlot = async (e) => {
    e.preventDefault();
    if (!listingId) {
      toast.error('Create a space listing before adding availability slots.');
      return;
    }
    setSavingSlot(true);
    try {
      const res = await createSlotApi({
        listingId,
        dayOfWeek: Number(dayOfWeek),
        startTime,
        endTime,
        slotType,
        note,
      });
      setSlots((prev) => [...prev, res.data.slot]);
      setNote('');
      toast.success('Handover availability slot added');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add slot');
    } finally {
      setSavingSlot(false);
    }
  };

  const handleToggleBlock = async (slot) => {
    try {
      const res = await updateSlotApi(slot._id, { isBlocked: !slot.isBlocked });
      setSlots((prev) => prev.map((s) => (s._id === slot._id ? res.data.slot : s)));
      toast.success(res.data.slot.isBlocked ? 'Slot paused' : 'Slot active');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update slot');
    }
  };

  const handleDeleteSlot = async (slotId) => {
    try {
      await deleteSlotApi(slotId);
      setSlots((prev) => prev.filter((s) => s._id !== slotId));
      toast.success('Slot removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete slot');
    }
  };

  const handleDisconnectGoogle = async () => {
    try {
      await disconnectCalendarApi();
      setCalStatus((prev) => ({ ...prev, connected: false }));
      toast.info('Google Calendar disconnected');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to disconnect');
    }
  };

  const openReschedule = (b) => {
    const hDate = b.handoverSlot?.date || b.startDate;
    const pDate = b.pickupSlot?.date || b.endDate;
    setReschedForm({
      handoverDate: hDate ? new Date(hDate).toISOString().slice(0, 10) : '',
      handoverStartTime: b.handoverSlot?.startTime || '10:00',
      handoverEndTime: b.handoverSlot?.endTime || '11:00',
      pickupDate: pDate ? new Date(pDate).toISOString().slice(0, 10) : '',
      pickupStartTime: b.pickupSlot?.startTime || '15:00',
      pickupEndTime: b.pickupSlot?.endTime || '16:00',
    });
    setEditingBooking(b);
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!editingBooking) return;
    setRescheduling(true);
    try {
      const res = await rescheduleHandoverApi(editingBooking._id, reschedForm);
      setUpcoming((prev) =>
        prev.map((item) => (item._id === editingBooking._id ? res.data.booking : item))
      );
      const sync = res.data?.calendarSync || {};
      const hasError = Boolean(sync.ownerError || sync.brandError || sync.skippedReason);
      if (sync.ownerSynced || sync.brandSynced) {
        if (hasError) toast.error(res.message || 'Partially synced to Google Calendar');
        else toast.success(res.message || 'Handover schedule updated and synced to Google Calendar');
      } else if (hasError) {
        toast.error(res.message || 'Google Calendar sync failed');
      } else {
        toast.info(res.message || 'Handover schedule updated (connect Google Calendar to sync events)');
      }
      setEditingBooking(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not reschedule booking');
    } finally {
      setRescheduling(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout role="owner" title="Slots & Calendar">
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="owner" title="Slots & Calendar">
      <div className="space-y-5">
        <p className="text-sm text-body">
          Define weekly drop-off and pickup windows and sync approved bookings with Google Calendar.
        </p>

        <Card padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-sage-tint/25">
          <div>
            <p className="text-sm font-medium text-heading">Google Calendar Sync</p>
            <p className="text-xs text-body">
              {calStatus.connected
                ? `Connected${calStatus.connectedEmail ? `: ${calStatus.connectedEmail}` : ''} — auto-syncs handover events & reminders`
                : calStatus.oauthConfigured
                ? 'Ready to connect your Google account for automatic handover & pickup reminders.'
                : 'OAuth client ID/secret pending in server/.env'}
            </p>
          </div>
          <div className="flex justify-end shrink-0">
            {calStatus.connected ? (
              <Button variant="secondary" size="sm" onClick={handleDisconnectGoogle}>
                Disconnect
              </Button>
            ) : calStatus.oauthConfigured ? (
              <a href={`${API_BASE}/api/calendar/connect`}>
                <Button size="sm">Connect Google Calendar</Button>
              </a>
            ) : (
              <Button size="sm" disabled>
                Connect Google Calendar
              </Button>
            )}
          </div>
        </Card>

      {/* Create slot */}
      <Card>
        <h2 className="font-display text-xl text-heading mb-4">Add Handover Time Slot</h2>
        {listings.length === 0 ? (
          <p className="text-sm text-body">
            You do not have any space listings yet.{' '}
            <Link to="/owner/spaces/new" className="font-medium text-primary underline">
              Create your first listing
            </Link>{' '}
            to configure handover windows.
          </p>
        ) : (
          <form onSubmit={handleAddSlot} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Select
                label="Storage Space"
                required
                value={listingId}
                onChange={(e) => setListingId(e.target.value)}
                options={listings.map((l) => ({ value: l._id, label: `${l.title} (${l.area})` }))}
              />
              <Select
                label="Day"
                required
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(e.target.value)}
                options={DAY_NAMES.map((d, idx) => ({ value: String(idx), label: d }))}
              />
              <Select
                label="Window Type"
                required
                value={slotType}
                onChange={(e) => setSlotType(e.target.value)}
                options={[
                  { value: 'both', label: 'Drop-off & Pickup' },
                  { value: 'drop_off', label: 'Drop-off Only' },
                  { value: 'pickup', label: 'Pickup Only' },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <Input
                label="Start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
              <Input
                label="End"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
              <Input
                label="Gate / Access Note (optional)"
                placeholder="e.g. Gate 2 service lift open, call caretaker Rahim"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="flex justify-start pt-3 border-t border-surface-alt">
              <Button type="submit" loading={savingSlot}>
                Add Slot
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Defined Slots */}
      <Card>
        <h2 className="font-display text-xl text-heading mb-4">Weekly Handover Windows ({slots.length})</h2>
        {slots.length === 0 ? (
          <EmptyState
            title="No recurring handover slots defined"
            description="Add drop-off or pickup slots above so Brands know when your facility staff is ready."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-surface-alt text-xs uppercase text-body">
                  <th className="py-2 pr-4">Space</th>
                  <th className="py-2 pr-4">Day</th>
                  <th className="py-2 pr-4">Hours</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-alt">
                {slots.map((slot) => (
                  <tr key={slot._id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-heading">{slot.listing?.title || 'Space'}</p>
                      {slot.note && <p className="text-xs text-body">{slot.note}</p>}
                    </td>
                    <td className="py-3 pr-4 font-medium text-heading">{DAY_NAMES[slot.dayOfWeek]}</td>
                    <td className="py-3 pr-4 text-body">
                      {slot.startTime} – {slot.endTime}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="sage">{SLOT_TYPE_LABELS[slot.slotType] || slot.slotType}</Badge>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={slot.isBlocked ? 'neutral' : 'primary'}>
                        {slot.isBlocked ? 'Paused' : 'Active'}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => handleToggleBlock(slot)}>
                          {slot.isBlocked ? 'Activate' : 'Pause'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-error hover:bg-error/10"
                          onClick={() => handleDeleteSlot(slot._id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Upcoming Handovers & Reschedule */}
      <Card>
        <h2 className="font-display text-xl text-heading mb-4">
          Scheduled Booking Handovers &amp; Pickups ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <EmptyState
            title="No approved or active bookings scheduled"
            description="When you approve a booking request, its handover and check-out dates appear here."
          />
        ) : (
          <div className="space-y-3">
            {upcoming.map((b) => {
              const hDate = b.handoverSlot?.date || b.startDate;
              const pDate = b.pickupSlot?.date || b.endDate;
              const ownerSynced = Boolean(b.calendarEvents?.ownerHandoverEventId);
              const brandSynced = Boolean(b.calendarEvents?.brandHandoverEventId);
              const handoverLink = b.calendarEvents?.ownerHandoverLink || b.calendarEvents?.brandHandoverLink || '';
              const pickupLink = b.calendarEvents?.ownerPickupLink || b.calendarEvents?.brandPickupLink || '';
              return (
                <div
                  key={b._id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-surface-alt bg-bg/50 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/bookings/${b._id}`} className="font-medium text-heading hover:text-primary">
                        {b.listing?.title || 'Storage Booking'}
                      </Link>
                      <Badge variant={b.status === 'active' ? 'primary' : 'sage'}>{b.status}</Badge>
                      <Badge variant={ownerSynced ? 'highlight' : 'neutral'}>
                        {ownerSynced ? 'Owner Calendar Synced' : 'Owner Calendar Pending'}
                      </Badge>
                      <Badge variant={brandSynced ? 'highlight' : 'neutral'}>
                        {brandSynced ? 'Brand Calendar Synced' : 'Brand Calendar Pending'}
                      </Badge>
                    </div>
                    <p className="text-xs text-body">
                      Brand: <strong>{b.brand?.name}</strong> · {b.areaRequested} sq ft
                    </p>
                    <p className="text-xs text-body">
                      Drop-off: <strong>{new Date(hDate).toLocaleDateString()}</strong> ({b.handoverSlot?.startTime || '10:00'}–{b.handoverSlot?.endTime || '11:00'}) · Check-out: <strong>{new Date(pDate).toLocaleDateString()}</strong> ({b.pickupSlot?.startTime || '15:00'}–{b.pickupSlot?.endTime || '16:00'})
                    </p>
                    {(handoverLink || pickupLink) && (
                      <div className="flex flex-wrap gap-3 pt-0.5 text-xs">
                        {handoverLink && (
                          <a href={handoverLink} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
                            Open Drop-off Event →
                          </a>
                        )}
                        {pickupLink && (
                          <a href={pickupLink} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
                            Open Pickup Event →
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => openReschedule(b)}>
                      Reschedule
                    </Button>
                    <Link to={`/bookings/${b._id}`}>
                      <Button size="sm" variant="secondary">Open Booking</Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(editingBooking)}
        onClose={() => setEditingBooking(null)}
        title="Reschedule Handover & Pickup"
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Drop-off Date"
              type="date"
              required
              value={reschedForm.handoverDate}
              onChange={(e) => setReschedForm((p) => ({ ...p, handoverDate: e.target.value }))}
            />
            <Input
              label="Start Time"
              type="time"
              required
              value={reschedForm.handoverStartTime}
              onChange={(e) => setReschedForm((p) => ({ ...p, handoverStartTime: e.target.value }))}
            />
            <Input
              label="End Time"
              type="time"
              required
              value={reschedForm.handoverEndTime}
              onChange={(e) => setReschedForm((p) => ({ ...p, handoverEndTime: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Pickup / Check-out Date"
              type="date"
              required
              value={reschedForm.pickupDate}
              onChange={(e) => setReschedForm((p) => ({ ...p, pickupDate: e.target.value }))}
            />
            <Input
              label="Start Time"
              type="time"
              required
              value={reschedForm.pickupStartTime}
              onChange={(e) => setReschedForm((p) => ({ ...p, pickupStartTime: e.target.value }))}
            />
            <Input
              label="End Time"
              type="time"
              required
              value={reschedForm.pickupEndTime}
              onChange={(e) => setReschedForm((p) => ({ ...p, pickupEndTime: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditingBooking(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={rescheduling}>
              Save &amp; Sync Calendar
            </Button>
          </div>
        </form>
      </Modal>
      </div>
    </DashboardLayout>
  );
}
