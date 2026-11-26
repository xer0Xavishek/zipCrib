import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuthOptional } from '../context/AuthContext';

const DEFAULT_NAV_BY_ROLE = {
  brand: [
    { to: '/brand/bookings', label: 'Bookings' },
    { to: '/brand/wishlist', label: 'Wishlist' },
    { to: '/brand/saved-searches', label: 'Saved Searches' },
    { to: '/brand/courier-estimator', label: 'Courier Estimator' },
    { to: '/notifications', label: 'Notifications' },
  ],
  owner: [
    { to: '/owner/spaces', label: 'My Spaces' },
    { to: '/owner/bookings', label: 'Booking Requests' },
    { to: '/owner/calendar', label: 'Slots & Calendar' },
    { to: '/owner/earnings', label: 'Earnings' },
    { to: '/notifications', label: 'Notifications' },
  ],
  admin: [
    { to: '/admin/users', label: 'Users & Listings' },
    { to: '/admin/couriers', label: 'Couriers' },
    { to: '/admin/reviews', label: 'Review Queue' },
    { to: '/admin/disputes', label: 'Dispute Queue' },
  ],
};

/**
 * DashboardLayout — authenticated shell for Brand, Space Owner, and Admin pages.
 *
 * Desktop: persistent left sidebar.
 * Mobile: compact top bar + sticky bottom nav for primary links + slide-over
 * drawer so all navigation items stay reachable on narrow screens.
 *
 * @param {object} props
 * @param {'brand'|'owner'|'admin'} [props.role='brand'] - Selects default navigation links.
 * @param {Array<{to: string, label: string, icon?: React.ReactNode}>} [props.navItems] - Custom link list.
 * @param {object|null} [props.user=null] - Current user ({ name, role, email }).
 * @param {() => void} [props.onLogout] - Optional logout handler.
 * @param {string} [props.title] - Optional current view heading in the top bar.
 * @param {React.ReactNode} props.children - Dashboard page content.
 */
export default function DashboardLayout({
  role = 'brand',
  navItems,
  user: userProp,
  onLogout: onLogoutProp,
  title,
  children,
}) {
  const auth = useAuthOptional();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const user = userProp !== undefined ? userProp : auth?.user || null;
  const effectiveRole = user?.role || role;
  const links = navItems || DEFAULT_NAV_BY_ROLE[effectiveRole] || DEFAULT_NAV_BY_ROLE.brand;
  const mobileBottomLinks = links.slice(0, 4);

  const canLogout = Boolean(onLogoutProp || auth?.logout);
  const handleLogout = async () => {
    if (onLogoutProp) {
      await onLogoutProp();
      return;
    }
    if (auth?.logout) {
      await auth.logout();
      navigate('/login');
    }
  };

  const linkClass = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-sage-tint text-heading'
        : 'text-body hover:bg-surface-alt/60 hover:text-heading'
    }`;

  const renderNavLinks = (onSelect) => (
    <nav aria-label="Dashboard navigation" className="flex flex-col gap-1">
      {links.map((item) => (
        <NavLink key={item.to} to={item.to} onClick={onSelect} className={linkClass}>
          {item.icon || (
            <span className="h-1.5 w-1.5 rounded-full bg-sage-fill" aria-hidden="true" />
          )}
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-bg text-body">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:shrink-0 border-r border-surface-alt bg-white">
        <div className="flex h-16 items-center justify-between border-b border-surface-alt px-5">
          <Link to="/" className="font-display text-2xl font-semibold text-heading">
            ZipCrib
          </Link>
          <span className="rounded-full bg-sage-tint px-2.5 py-0.5 text-xs font-medium capitalize text-heading">
            {effectiveRole}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4">{renderNavLinks()}</div>

        {/* Footer area in sidebar */}
        <div className="border-t border-surface-alt p-4 space-y-2">
          {user && (
            <div className="px-2 py-1">
              <p className="truncate text-sm font-medium text-heading">{user.name}</p>
              {user.email && <p className="truncate text-xs text-body">{user.email}</p>}
            </div>
          )}
          <Link
            to="/profile"
            className="block rounded-lg px-3 py-2 text-sm text-body hover:bg-surface-alt/60 hover:text-heading"
          >
            Profile settings
          </Link>
          <Link
            to="/explore"
            className="block rounded-lg px-3 py-2 text-sm text-body hover:bg-surface-alt/60 hover:text-heading"
          >
            Explore public spaces
          </Link>
          {canLogout && (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full text-left rounded-lg px-3 py-2 text-sm font-medium text-error hover:bg-error/10 transition-colors duration-150"
            >
              Log out
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-surface-alt bg-bg/95 px-4 sm:px-6 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open sidebar menu"
              className="md:hidden rounded-lg p-2 text-heading hover:bg-surface-alt/70"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="font-display text-xl font-medium text-heading truncate">
              {title || `${effectiveRole.charAt(0).toUpperCase() + effectiveRole.slice(1)} Workspace`}
            </h1>
          </div>

          <Link
            to="/explore"
            className="hidden sm:inline-flex text-xs font-medium text-primary hover:text-primary-hover"
          >
            ← Back to Explore
          </Link>
        </header>

        {/* Page body (extra bottom padding on mobile for sticky bottom bar) */}
        <main className="flex-1 p-4 pb-24 sm:p-6 md:pb-8">{children}</main>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden bg-heading/40"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-full w-72 flex-col bg-white border-r border-surface-alt p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-surface-alt">
              <Link
                to="/"
                onClick={() => setDrawerOpen(false)}
                className="font-display text-2xl font-semibold text-heading"
              >
                ZipCrib
              </Link>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation drawer"
                className="rounded-lg p-1.5 text-body hover:bg-surface-alt/70"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4">
              {renderNavLinks(() => setDrawerOpen(false))}
            </div>
            {canLogout && (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  handleLogout();
                }}
                className="rounded-lg px-3 py-2 text-left text-sm font-medium text-error hover:bg-error/10"
              >
                Log out
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 inset-x-0 z-40 flex md:hidden items-center justify-around border-t border-surface-alt bg-white px-2 py-2"
      >
        {mobileBottomLinks.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                isActive ? 'text-primary bg-sage-tint/60' : 'text-body'
              }`
            }
          >
            <span className="truncate max-w-[72px]">{item.label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-heading"
        >
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
