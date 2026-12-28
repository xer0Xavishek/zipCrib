import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Pagination,
  Select,
  Spinner,
  useToast,
} from '../../components';
import {
  getNotificationPreferencesApi,
  getNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  updateNotificationPreferencesApi,
} from '../../api/notifications';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';

const MODE_OPTIONS = [
  { value: 'both', label: 'In-App + Email' },
  { value: 'in_app', label: 'In-App Only' },
  { value: 'email', label: 'Email Only' },
  { value: 'none', label: 'Mute' },
];

/**
 * NotificationsPage (/notifications) — Feature 3.7 (Avishek Biswas).
 * Unified In-App Notification Center + Gmail SMTP Email Alert Preferences.
 */
export default function NotificationsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const [categories, setCategories] = useState([]);
  const [prefs, setPrefs] = useState({});
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [emailProvider, setEmailProvider] = useState('none');
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const [feedRes, prefRes] = await Promise.all([
        getNotificationsApi({ page, limit: 15, unreadOnly }),
        getNotificationPreferencesApi(),
      ]);
      setItems(feedRes.data?.items || []);
      setUnreadCount(feedRes.data?.unreadCount || 0);
      setTotalPages(feedRes.data?.totalPages || 1);
      setCategories(prefRes.data?.categories || []);
      setPrefs(prefRes.data?.preferences || {});
      setEmailConfigured(Boolean(prefRes.data?.emailConfigured));
      setEmailProvider(prefRes.data?.emailProvider || 'none');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly, toast]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleMarkRead = async (id) => {
    try {
      const res = await markNotificationReadApi(id);
      setItems((prev) => prev.map((n) => (n._id === id ? res.data.notification : n)));
      setUnreadCount(res.data.unreadCount);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update notification');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsReadApi();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark all as read');
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await updateNotificationPreferencesApi(prefs);
      setPrefs(res.data?.preferences || prefs);
      toast.success(res.message || 'Notification preferences saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save preferences');
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <DashboardLayout role={user?.role || 'brand'} title="Notification Center">
      <div className="space-y-5">
        <p className="text-sm text-body">
          Live activity alerts across bookings, Stripe payments, overdue invoices, expiring stays, and email alerts.
        </p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Notifications Feed */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2" role="group" aria-label="Filter notifications">
              <Button
                size="sm"
                variant={!unreadOnly ? 'primary' : 'ghost'}
                aria-pressed={!unreadOnly}
                onClick={() => {
                  setPage(1);
                  setUnreadOnly(false);
                }}
              >
                All Alerts
              </Button>
              <Button
                size="sm"
                variant={unreadOnly ? 'primary' : 'ghost'}
                aria-pressed={unreadOnly}
                onClick={() => {
                  setPage(1);
                  setUnreadOnly(true);
                }}
              >
                Unread Only
              </Button>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant={unreadCount > 0 ? 'highlight' : 'sage'}>
                {unreadCount} unread
              </Badge>
              {unreadCount > 0 && (
                <Button size="sm" variant="ghost" onClick={handleMarkAllRead}>
                  Mark All Read
                </Button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <Spinner size="md" />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
              description="Booking approvals, recurring invoice reminders, saved-search matches, and disputes will appear here."
            />
          ) : (
            <Card padding="none" className="divide-y divide-surface-alt overflow-hidden">
              {items.map((n) => (
                <div
                  key={n._id}
                  className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                    !n.read ? 'bg-sage-tint/25' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-heading">{n.title}</span>
                      {!n.read && <Badge variant="highlight">New</Badge>}
                      {n.emailSent && <Badge variant="sage">Email Sent</Badge>}
                    </div>
                    <p className="text-xs text-body">{n.body}</p>
                    <p className="text-xs text-body">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0 self-end sm:self-start">
                    {!n.read && (
                      <Button size="sm" variant="ghost" onClick={() => handleMarkRead(n._id)}>
                        Mark Read
                      </Button>
                    )}
                    {n.link && (
                      <Link to={n.link}>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="bg-white border-primary/30 text-heading hover:bg-sage-tint"
                        >
                          Open
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </Card>
          )}

          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          )}
        </div>

        {/* Email & Notification Channel Preferences */}
        <Card className="h-fit">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <h2 className="font-display text-xl text-heading">Alert Preferences</h2>
            <Badge variant={emailConfigured ? 'primary' : 'neutral'} className="shrink-0">
              {emailProvider === 'gmail_smtp' || emailConfigured
                ? 'Gmail SMTP Active'
                : 'In-App'}
            </Badge>
          </div>
          <p className="text-xs text-body mb-4">
            Choose which ZipCrib events notify you inside the app, by email, or both.
          </p>

          <form onSubmit={handleSavePreferences} className="space-y-3">
            {categories.map((cat) => (
              <Select
                key={cat.key}
                label={cat.label}
                value={prefs[cat.key] || cat.defaultMode}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, [cat.key]: e.target.value }))
                }
                options={MODE_OPTIONS}
              />
            ))}
            <div className="pt-2">
              <Button type="submit" loading={savingPrefs} className="w-full">
                Save Alert Preferences
              </Button>
            </div>
          </form>
        </Card>
      </div>
      </div>
    </DashboardLayout>
  );
}
