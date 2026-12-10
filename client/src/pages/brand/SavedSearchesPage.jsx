import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
  createSavedSearchApi,
  deleteSavedSearchApi,
  getSavedSearchesApi,
  updateSavedSearchApi,
} from '../../api/wishlist';
import DashboardLayout from '../../layouts/DashboardLayout';

/**
 * SavedSearchesPage (/brand/saved-searches) — Feature 3.4 (Mohammad Zubair Zaman).
 * Manage saved search filters; newly published spaces matching these filters
 * trigger automatic In-App & Email alerts.
 */
export default function SavedSearchesPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);

  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [minSize, setMinSize] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [goods, setGoods] = useState('');
  const [pricingUnit, setPricingUnit] = useState('');
  const [returnsFriendly, setReturnsFriendly] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadSearches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getSavedSearchesApi();
      setItems(res.data?.items || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load saved searches');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadSearches();
  }, [loadSearches]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createSavedSearchApi({
        name,
        filters: {
          area,
          minSize: minSize ? Number(minSize) : null,
          maxPrice: maxPrice ? Number(maxPrice) : null,
          goods,
          pricingUnit,
          returnsFriendly,
        },
        alertsEnabled: true,
      });
      setItems((prev) => [res.data.savedSearch, ...prev]);
      setName('');
      setArea('');
      setMinSize('');
      setMaxPrice('');
      setGoods('');
      setPricingUnit('');
      setReturnsFriendly(false);
      toast.success(res.message || 'Saved search created');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save search');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAlerts = async (item) => {
    try {
      const res = await updateSavedSearchApi(item._id, {
        alertsEnabled: !item.alertsEnabled,
      });
      setItems((prev) => prev.map((x) => (x._id === item._id ? res.data.savedSearch : x)));
      toast.success(res.data.savedSearch.alertsEnabled ? 'Alerts enabled' : 'Alerts paused');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update alert status');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteSavedSearchApi(id);
      setItems((prev) => prev.filter((x) => x._id !== id));
      toast.info('Saved search removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete saved search');
    }
  };

  const buildExploreUrl = (filters = {}) => {
    const p = new URLSearchParams();
    if (filters.area) p.set('area', filters.area);
    if (filters.minSize) p.set('minSize', filters.minSize);
    if (filters.maxPrice) p.set('maxPrice', filters.maxPrice);
    if (filters.goods) p.set('goods', filters.goods);
    if (filters.returnsFriendly) p.set('returnsFriendly', 'true');
    const qs = p.toString();
    return `/explore${qs ? `?${qs}` : ''}`;
  };

  if (loading) {
    return (
      <DashboardLayout role="brand" title="Saved Searches">
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="brand" title="Saved Searches">
      <div className="space-y-5">
        <p className="text-sm text-body">
          Subscribe to space criteria. Whenever an Owner or Admin publishes a matching storage space, ZipCrib notifies you immediately in-app and via email.
        </p>

      <Card>
        <h2 className="font-display text-xl text-heading mb-4">Create Saved Search Alert</h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Input
            label="Alert Name"
            required
            placeholder="e.g. Mirpur Apparel 150+ sqft"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="Preferred Neighborhood / Area"
            placeholder="e.g. Mirpur, Uttara, Dhanmondi"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
          <Input
            label="Goods Keyword"
            placeholder="e.g. Apparel, Cosmetics, Books"
            value={goods}
            onChange={(e) => setGoods(e.target.value)}
          />
          <Input
            label="Minimum Space (sq ft)"
            type="number"
            min="1"
            placeholder="e.g. 100"
            value={minSize}
            onChange={(e) => setMinSize(e.target.value)}
          />
          <Input
            label="Max Rent Budget (৳)"
            type="number"
            min="100"
            placeholder="e.g. 15000"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />
          <Select
            label="Pricing Unit"
            value={pricingUnit}
            onChange={(e) => setPricingUnit(e.target.value)}
            options={[
              { value: '', label: 'Any pricing unit' },
              { value: 'per_month', label: 'Per month' },
              { value: 'per_sqft', label: 'Per sq ft' },
              { value: 'per_day', label: 'Per day' },
              { value: 'per_shelf', label: 'Per shelf' },
            ]}
          />
          <div className="sm:col-span-2 flex items-center gap-2 pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-heading cursor-pointer">
              <input
                type="checkbox"
                checked={returnsFriendly}
                onChange={(e) => setReturnsFriendly(e.target.checked)}
                className="rounded border-surface-alt text-primary"
              />
              Must support returns processing
            </label>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              Save Search Alert
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="font-display text-xl text-heading mb-4">Your Saved Alerts ({items.length})</h2>
        {items.length === 0 ? (
          <EmptyState
            title="No saved searches yet"
            description="Create a search alert above or save filters directly from the Explore page."
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const f = item.filters || {};
              return (
                <div
                  key={item._id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-surface-alt bg-bg/50 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-heading">{item.name}</span>
                      <Badge variant={item.alertsEnabled ? 'primary' : 'neutral'}>
                        {item.alertsEnabled ? 'Alerts On' : 'Paused'}
                      </Badge>
                      {item.matchCount > 0 && (
                        <Badge variant="highlight">{item.matchCount} alert(s) triggered</Badge>
                      )}
                    </div>
                    <p className="text-xs text-body">
                      {[
                        f.area && `Area: ${f.area}`,
                        f.minSize && `Min: ${f.minSize} sq ft`,
                        f.maxPrice && `Max: ৳${Number(f.maxPrice).toLocaleString()}`,
                        f.goods && `Goods: ${f.goods}`,
                        f.pricingUnit && `Unit: ${f.pricingUnit.replace('_', ' ')}`,
                        f.returnsFriendly && 'Returns-friendly only',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Matches all published spaces'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={buildExploreUrl(f)}>
                      <Button size="sm" variant="outline">View Matches</Button>
                    </Link>
                    <Button size="sm" variant="ghost" onClick={() => handleToggleAlerts(item)}>
                      {item.alertsEnabled ? 'Pause' : 'Resume'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(item._id)}>
                      Delete
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
      </div>
    </DashboardLayout>
  );
}
