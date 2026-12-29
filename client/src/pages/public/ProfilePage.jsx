import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Input,
  StarRating,
  TrustScoreRadar,
  useToast,
} from '../../components';
import { changePasswordApi, updateProfileApi } from '../../api/auth';
import { disconnectCalendarApi, getCalendarStatusApi } from '../../api/calendar';
import { getUserReviewsApi } from '../../api/reviews';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';

const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * ProfilePage — view/update name, phone, Cloudinary avatar, and password.
 */
export default function ProfilePage() {
  const { user, setUser, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [calStatus, setCalStatus] = useState({ oauthConfigured: false, connected: false });

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [trustBreakdown, setTrustBreakdown] = useState(null);
  const [receivedReviews, setReceivedReviews] = useState([]);

  useEffect(() => {
    const calFlag = searchParams.get('calendar');
    const calReason = searchParams.get('reason');
    if (calFlag) {
      if (calFlag === 'connected') toast.success('Google Calendar connected! Bookings will auto-sync.');
      else if (calFlag === 'not_configured') toast.info('Google Calendar OAuth credentials are missing on the server.');
      else toast.error(calReason ? `Google Calendar failed: ${calReason}` : 'Google Calendar connection cancelled or failed.');
      const next = new URLSearchParams(searchParams);
      next.delete('calendar');
      next.delete('reason');
      setSearchParams(next, { replace: true });
      refreshUser();
    }
    getCalendarStatusApi()
      .then((res) => setCalStatus(res.data || { oauthConfigured: false, connected: false }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDisconnectCalendar = async () => {
    try {
      await disconnectCalendarApi();
      setCalStatus((prev) => ({ ...prev, connected: false }));
      await refreshUser();
      toast.info('Google Calendar disconnected');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not disconnect Google Calendar');
    }
  };

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setAvatarPreview(user.avatarUrl || '');
      if (user._id) {
        getUserReviewsApi(user._id)
          .then((res) => {
            setTrustBreakdown(res.data?.trustBreakdown || user.trustBreakdown || null);
            setReceivedReviews(res.data?.reviews || []);
          })
          .catch(() => {});
      }
    }
  }, [user]);

  const handleAvatarFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Avatar image must be under 4 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarPreview(reader.result);
        setAvatarDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload = { name, phone };
      if (avatarDataUrl) payload.avatarDataUrl = avatarDataUrl;

      const res = await updateProfileApi(payload);
      setUser(res.data.user);
      setAvatarDataUrl('');
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changePasswordApi({
        currentPassword: user?.hasPassword ? currentPassword : '',
        newPassword,
      });
      if (res.data?.user) setUser(res.data.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update password');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <DashboardLayout role={user?.role || 'brand'} title="Profile Settings">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Account summary */}
        <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt={user?.name || 'User avatar'}
                className="h-16 w-16 rounded-full object-cover border border-surface-alt"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-sage-tint text-xl font-semibold text-heading">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-medium text-heading">{user?.name}</h2>
                <Badge variant="sage" className="capitalize">
                  {user?.role}
                </Badge>
                {user?.googleLinked && <Badge variant="neutral">Google linked</Badge>}
              </div>
              <p className="text-sm text-body">{user?.email}</p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-1">
            <span className="text-xs uppercase tracking-wider text-body">Trust Score</span>
            <StarRating value={user?.trustScore || 0} showValue />
          </div>
        </Card>

        {/* Google Calendar Sync (Feature 3.1 — available for both Owners & Brands) */}
        <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg text-heading">Google Calendar Handover Sync</h3>
              <Badge variant={calStatus.connected || user?.calendarConnected ? 'primary' : 'neutral'}>
                {calStatus.connected || user?.calendarConnected ? 'Connected' : 'Not Connected'}
              </Badge>
            </div>
            <p className="text-xs text-body">
              Automatically receive drop-off and pickup handover events with 24h email &amp; 1h reminders when bookings are approved or rescheduled.
            </p>
          </div>
          <div className="flex w-full sm:w-auto justify-end shrink-0">
            {calStatus.connected || user?.calendarConnected ? (
              <Button size="sm" variant="secondary" onClick={handleDisconnectCalendar}>
                Disconnect Calendar
              </Button>
            ) : calStatus.oauthConfigured ? (
              <a href={`${API_BASE}/api/calendar/connect?returnTo=${encodeURIComponent('/profile')}`}>
                <Button size="sm">Connect Google Calendar</Button>
              </a>
            ) : (
              <Button size="sm" disabled>
                Connect Google Calendar
              </Button>
            )}
          </div>
        </Card>

        {/* Profile details + Avatar upload */}
        <Card>
          <h3 className="font-display text-lg text-heading mb-4">Personal Information</h3>
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="avatar-upload" className="text-sm font-medium text-heading">
                Profile photo (uploaded via Cloudinary)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFile}
                  className="text-sm text-body file:mr-3 file:rounded-lg file:border file:border-sage-fill file:bg-sage-tint file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-heading hover:file:bg-sage-fill/40"
                />
                {avatarDataUrl && (
                  <span className="text-xs text-primary font-medium">
                    Ready to upload on save
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                label="Phone"
                type="tel"
                placeholder="017XXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={savingProfile}>
                Save profile
              </Button>
            </div>
          </form>
        </Card>

        {/* Password form */}
        <Card>
          <h3 className="font-display text-lg text-heading mb-1">
            {user?.hasPassword ? 'Change Password' : 'Set Local Password'}
          </h3>
          <p className="text-xs text-body mb-4">
            {user?.hasPassword
              ? 'Update the password used for email sign-in.'
              : 'You signed in with Google. Add a password if you also want to sign in with email.'}
          </p>

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            {user?.hasPassword && (
              <Input
                label="Current password"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="New password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Input
                label="Confirm new password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={savingPassword}>
                Update password
              </Button>
            </div>
          </form>
        </Card>

        {/* Zip Trust Score & Reviews Breakdown (Feature 2.4) */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg text-heading">Zip Trust Score Breakdown</h3>
              <p className="text-xs text-body">
                Based on {trustBreakdown?.reviewCount ?? user?.trustBreakdown?.reviewCount ?? 0} verified post-booking reviews.
              </p>
            </div>
            <StarRating value={user?.trustScore || 0} showValue />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5 flex justify-center">
              <TrustScoreRadar
                cleanliness={trustBreakdown?.cleanliness ?? user?.trustBreakdown?.cleanliness ?? 0}
                security={trustBreakdown?.security ?? user?.trustBreakdown?.security ?? 0}
                communication={trustBreakdown?.communication ?? user?.trustBreakdown?.communication ?? 0}
                punctuality={trustBreakdown?.punctuality ?? user?.trustBreakdown?.punctuality ?? 0}
                size={220}
              />
            </div>
            <div className="md:col-span-7 space-y-2">
              {receivedReviews.length === 0 ? (
                <p className="text-xs text-body">
                  No verified reviews yet. Completed bookings build your Zip Trust Score across all 4 axes.
                </p>
              ) : (
                receivedReviews.slice(0, 4).map((rev) => (
                  <div key={rev._id} className="rounded-lg border border-surface-alt bg-bg p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-heading">{rev.reviewer?.name}</span>
                      <StarRating value={rev.overallRating} showValue />
                    </div>
                    <p className="text-body">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
