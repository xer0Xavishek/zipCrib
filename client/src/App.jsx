import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute, Spinner, ToastProvider, ToastViewport } from './components';
import { AuthProvider } from './context/AuthContext';
import PublicLayout from './layouts/PublicLayout';
import HomePage from './pages/public/HomePage';
import ExplorePage from './pages/public/ExplorePage';
import MatchmakerPage from './pages/public/MatchmakerPage';
import ListingDetailPage from './pages/public/ListingDetailPage';
import PublicPlaceholderPage from './pages/public/PublicPlaceholderPage';
import LoginPage from './pages/public/LoginPage';
import SignupPage from './pages/public/SignupPage';
import ProfilePage from './pages/public/ProfilePage';
import MySpacesPage from './pages/owner/MySpacesPage';
import ListingEditorPage from './pages/owner/ListingEditorPage';
import OwnerRequestsPage from './pages/owner/OwnerRequestsPage';
import BrandBookingsPage from './pages/brand/BrandBookingsPage';
import BookingDetailPage from './pages/public/BookingDetailPage';
import QrReceiptPage from './pages/public/QrReceiptPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminListingsPage from './pages/admin/AdminListingsPage';
import AdminReviewsPage from './pages/admin/AdminReviewsPage';
import AdminCouriersPage from './pages/admin/AdminCouriersPage';
import AdminDisputesPage from './pages/admin/AdminDisputesPage';
import OwnerCalendarPage from './pages/owner/OwnerCalendarPage';
import OwnerEarningsPage from './pages/owner/OwnerEarningsPage';
import CourierEstimatorPage from './pages/brand/CourierEstimatorPage';
import WishlistComparePage from './pages/brand/WishlistComparePage';
import SavedSearchesPage from './pages/brand/SavedSearchesPage';
import NotificationsPage from './pages/public/NotificationsPage';
import AgreementPrintPage from './pages/public/AgreementPrintPage';
import InvoicePrintPage from './pages/public/InvoicePrintPage';

// Lazy-load Styleguide only in development so it is excluded from production bundles.
const Styleguide = import.meta.env.DEV
  ? lazy(() => import('./pages/public/Styleguide'))
  : null;

/**
 * App — root router.
 *
 * Why: wraps the router with AuthProvider (httpOnly session hydration) and
 * ToastProvider so every public and protected page shares auth and feedback state.
 */
export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* ── Public ────────────────────────────────────────────────── */}
            <Route path="/" element={<HomePage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/matchmaker" element={<MatchmakerPage />} />
            <Route path="/listings/:id" element={<ListingDetailPage />} />
            <Route path="/verify/inventory/:qrToken" element={<QrReceiptPage />} />

            {/* ── Brand Workspace (brand role only) ────────────────────── */}
            <Route
              path="/brand"
              element={
                <ProtectedRoute roles={['brand']}>
                  <Navigate to="/brand/bookings" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/brand/bookings"
              element={
                <ProtectedRoute roles={['brand']}>
                  <BrandBookingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/brand/wishlist"
              element={
                <ProtectedRoute roles={['brand', 'owner', 'admin']}>
                  <WishlistComparePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/brand/saved-searches"
              element={
                <ProtectedRoute roles={['brand']}>
                  <SavedSearchesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/brand/courier-estimator"
              element={
                <ProtectedRoute roles={['brand', 'owner', 'admin']}>
                  <CourierEstimatorPage />
                </ProtectedRoute>
              }
            />

            {/* ── Owner Workspace (owner role only) ────────────────────── */}
            <Route
              path="/owner"
              element={
                <ProtectedRoute roles={['owner']}>
                  <Navigate to="/owner/spaces" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/spaces"
              element={
                <ProtectedRoute roles={['owner']}>
                  <MySpacesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/bookings"
              element={
                <ProtectedRoute roles={['owner']}>
                  <OwnerRequestsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/calendar"
              element={
                <ProtectedRoute roles={['owner']}>
                  <OwnerCalendarPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/earnings"
              element={
                <ProtectedRoute roles={['owner']}>
                  <OwnerEarningsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/spaces/new"
              element={
                <ProtectedRoute roles={['owner']}>
                  <ListingEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/owner/spaces/:id/edit"
              element={
                <ProtectedRoute roles={['owner']}>
                  <ListingEditorPage />
                </ProtectedRoute>
              }
            />

            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />

            {/* ── Authenticated Profile & Booking Detail ───────────────── */}
            <Route
              path="/bookings/:id"
              element={
                <ProtectedRoute roles={['brand', 'owner', 'admin']}>
                  <BookingDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bookings/:id/agreement/print"
              element={
                <ProtectedRoute roles={['brand', 'owner', 'admin']}>
                  <AgreementPrintPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/invoices/:id/print"
              element={
                <ProtectedRoute roles={['brand', 'owner', 'admin']}>
                  <InvoicePrintPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            {/* ── Admin Shell (admin role only) ────────────────────────── */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute roles={['admin']}>
                  <Navigate to="/admin/users" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/listings"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminListingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/couriers"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminCouriersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/reviews"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminReviewsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/disputes"
              element={
                <ProtectedRoute roles={['admin']}>
                  <AdminDisputesPage />
                </ProtectedRoute>
              }
            />

            {/* ── Development-only UI Styleguide ───────────────────────── */}
            {import.meta.env.DEV && Styleguide && (
              <Route
                path="/styleguide"
                element={
                  <Suspense
                    fallback={
                      <div className="min-h-screen flex items-center justify-center bg-bg">
                        <Spinner size="lg" className="text-primary" />
                      </div>
                    }
                  >
                    <Styleguide />
                  </Suspense>
                }
              />
            )}

            {/* ── Catch-all 404 ─────────────────────────────────────────── */}
            <Route
              path="*"
              element={
                <PublicLayout>
                  <div className="py-24 flex items-center justify-center">
                    <p className="font-sans text-body text-xl">404 — Page not found</p>
                  </div>
                </PublicLayout>
              }
            />
          </Routes>
        </BrowserRouter>
        <ToastViewport />
      </AuthProvider>
    </ToastProvider>
  );
}
