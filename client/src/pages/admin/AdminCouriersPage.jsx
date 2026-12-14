import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Spinner,
  useToast,
} from '../../components';
import {
  createAdminCourierApi,
  deleteAdminCourierApi,
  getAdminCouriersApi,
  updateAdminCourierApi,
} from '../../api/admin';
import DashboardLayout from '../../layouts/DashboardLayout';

/**
 * AdminCouriersPage (/admin/couriers) — Feature 3.3 (Mohammad Zubair Zaman).
 * Admin manages Bangladesh courier coverage zones & per-kg/zone pickup tariff rates.
 */
export default function AdminCouriersPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [couriers, setCouriers] = useState([]);

  const [form, setForm] = useState({
    name: '',
    areasServed: 'Mirpur, Dhanmondi, Banani, Gulshan, Uttara',
    baseFee: '60',
    perKgRate: '15',
    perZoneRate: '10',
  });
  const [saving, setSaving] = useState(false);

  const loadCouriers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminCouriersApi();
      setCouriers(res.data?.couriers || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load couriers');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadCouriers();
  }, [loadCouriers]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createAdminCourierApi({
        name: form.name,
        areasServed: form.areasServed
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        baseFee: Number(form.baseFee),
        perKgRate: Number(form.perKgRate),
        perZoneRate: Number(form.perZoneRate) || 0,
      });
      setCouriers((prev) => [...prev, res.data.courier]);
      setForm({
        name: '',
        areasServed: 'Mirpur, Dhanmondi, Banani, Gulshan, Uttara',
        baseFee: '60',
        perKgRate: '15',
        perZoneRate: '10',
      });
      toast.success(res.message || 'Courier added');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add courier');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (c) => {
    try {
      const res = await updateAdminCourierApi(c._id, { isActive: !c.isActive });
      setCouriers((prev) => prev.map((x) => (x._id === c._id ? res.data.courier : x)));
      toast.success(res.data.courier.isActive ? `${c.name} activated` : `${c.name} paused`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update courier');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAdminCourierApi(id);
      setCouriers((prev) => prev.filter((x) => x._id !== id));
      toast.info('Courier removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove courier');
    }
  };

  if (loading) {
    return (
      <DashboardLayout role="admin" title="Courier Coverage & Tariff Rates">
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="admin" title="Courier Coverage & Tariff Rates">
      <div className="space-y-5">
        <p className="text-sm text-body">
          Maintain the official pickup rate table powering Brand courier cost estimation.
        </p>

      <Card>
        <h2 className="font-display text-xl text-heading mb-4">Add Courier Partner</h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <Input
            label="Courier Name"
            required
            placeholder="e.g. eCourier"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          />
          <div className="lg:col-span-2">
            <Input
              label="Areas Served (comma-separated)"
              required
              value={form.areasServed}
              onChange={(e) => setForm((p) => ({ ...p, areasServed: e.target.value }))}
            />
          </div>
          <Input
            label="Base Fee (৳)"
            type="number"
            min="0"
            required
            value={form.baseFee}
            onChange={(e) => setForm((p) => ({ ...p, baseFee: e.target.value }))}
          />
          <Input
            label="Per Kg (৳)"
            type="number"
            min="0"
            required
            value={form.perKgRate}
            onChange={(e) => setForm((p) => ({ ...p, perKgRate: e.target.value }))}
          />
          <Button type="submit" loading={saving}>
            Add Courier
          </Button>
        </form>
      </Card>

      <Card>
        <h2 className="font-display text-xl text-heading mb-4">Configured Couriers ({couriers.length})</h2>
        {couriers.length === 0 ? (
          <EmptyState
            title="No couriers configured"
            description="Add Bangladesh delivery couriers above to enable Brand pickup cost quotes."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-surface-alt text-xs uppercase text-body">
                  <th className="py-2 pr-4">Courier</th>
                  <th className="py-2 pr-4">Areas Served</th>
                  <th className="py-2 pr-4">Base Fee</th>
                  <th className="py-2 pr-4">Per Extra Kg</th>
                  <th className="py-2 pr-4">Zone Fee</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-alt">
                {couriers.map((c) => (
                  <tr key={c._id}>
                    <td className="py-3 pr-4 font-medium text-heading">{c.name}</td>
                    <td className="py-3 pr-4 text-xs text-body max-w-xs">
                      {(c.areasServed || []).join(', ')}
                    </td>
                    <td className="py-3 pr-4 text-heading">৳{c.baseFee}</td>
                    <td className="py-3 pr-4 text-heading">৳{c.perKgRate}</td>
                    <td className="py-3 pr-4 text-heading">৳{c.perZoneRate || 0}</td>
                    <td className="py-3 pr-4">
                      <Badge variant={c.isActive ? 'primary' : 'neutral'}>
                        {c.isActive ? 'Active' : 'Paused'}
                      </Badge>
                    </td>
                    <td className="py-3 text-right space-x-2">
                      <Button size="sm" variant="outline" onClick={() => handleToggleActive(c)}>
                        {c.isActive ? 'Pause' : 'Activate'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(c._id)}>
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      </div>
    </DashboardLayout>
  );
}
