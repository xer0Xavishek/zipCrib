import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuthOptional } from '../context/AuthContext';

/**
 * PublicLayout — shared top navigation and footer for public-facing pages.
 *
 * Nav items follow the ZipCrib project plan: logo, Explore, List your space,
 * and Login/Account menu. Reads AuthContext automatically unless `user` or
 * `onLogout` is explicitly overridden (e.g. in the dev styleguide).
 *
 * @param {object} props
 * @param {object|null} [props.user] - Optional explicit user override.
 * @param {() => void} [props.onLogout] - Optional explicit logout override.
 * @param {React.ReactNode} props.children - Page content.
 */
export default function PublicLayout({ user: userProp, onLogout: onLogoutProp, children }) {
  const auth = useAuthOptional();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onOutside = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [accountMenuOpen]);

  const user = userProp !== undefined ? userProp : auth?.user || null;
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

  const dashboardPath =
    user?.role === 'admin'
      ? '/admin/users'
      : user?.role === 'owner'
      ? '/owner/spaces'
      : user?.role === 'brand'
      ? '/brand/bookings'
      : '/profile';

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors duration-150 ${
      isActive ? 'text-primary' : 'text-heading hover:text-primary'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-bg text-body">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-surface-alt bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 focus-visible:rounded-lg">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 4l9 6.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
              </svg>
            </span>
            <span className="font-display text-2xl font-semibold tracking-tight text-heading">
              ZipCrib
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            <NavLink to="/explore" className={navLinkClass}>
              Explore
            </NavLink>
            <NavLink to="/matchmaker" className={navLinkClass}>
              AI Matchmaker
            </NavLink>
            <NavLink to="/owner/spaces/new" className={navLinkClass}>
              List your space
            </NavLink>
          </nav>

          {/* Desktop Auth / Account Menu */}
          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Open account menu"
                  className="flex items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-sm font-medium text-heading hover:bg-surface-alt/70 transition-colors duration-150"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-sage-tint text-xs font-semibold text-heading"
                  >
                    {user.name?.charAt(0)?.toUpperCase() || 'U'}
                  </span>
                  <span>{user.role === 'admin' ? 'Account' : user.name || 'Account'}</span>
                  <svg className="h-4 w-4 text-body" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-48 rounded-card border border-surface-alt bg-white p-1.5 shadow-card"
                  >
                    <Link
                      to={dashboardPath}
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-heading hover:bg-sage-tint/50"
                    >
                      {user.role === 'admin' ? 'Admin Console' : 'Dashboard'}
                    </Link>
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm text-heading hover:bg-sage-tint/50"
                    >
                      Profile
                    </Link>
                    {(onLogoutProp || auth?.logout) && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          handleLogout();
                        }}
                        className="w-full text-left rounded-lg px-3 py-2 text-sm text-error hover:bg-error/10"
                      >
                        Log out
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium text-heading hover:bg-surface-alt/70 transition-colors duration-150"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover transition-colors duration-150"
                >
                  Get started
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden rounded-lg p-2 text-heading hover:bg-surface-alt/70"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              {mobileOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile dropdown */}
        {mobileOpen && (
          <div className="md:hidden border-t border-surface-alt bg-white px-4 py-3 space-y-2">
            <Link
              to="/explore"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium text-heading hover:bg-sage-tint/50"
            >
              Explore
            </Link>
            <Link
              to="/matchmaker"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium text-heading hover:bg-sage-tint/50"
            >
              AI Matchmaker
            </Link>
            <Link
              to="/owner/spaces/new"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm font-medium text-heading hover:bg-sage-tint/50"
            >
              List your space
            </Link>
            <div className="border-t border-surface-alt pt-2 flex flex-col gap-2">
              {user ? (
                <>
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-primary hover:bg-sage-tint/50"
                  >
                    Dashboard ({user.name || user.role})
                  </Link>
                  {(onLogoutProp || auth?.logout) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        handleLogout();
                      }}
                      className="text-left rounded-lg px-3 py-2 text-sm font-medium text-error hover:bg-error/10"
                    >
                      Log out
                    </button>
                  )}
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-heading hover:bg-surface-alt/60"
                  >
                    Login
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-lg bg-primary px-3 py-2 text-center text-sm font-medium text-white"
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="border-t border-surface-alt bg-surface-alt/50">
        <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
            <div>
              <span className="font-display text-xl font-semibold text-heading">ZipCrib</span>
              <p className="mt-2 text-sm text-body">
                Affordable ground-floor micro-warehousing in Dhaka for local e-commerce and f-commerce sellers.
              </p>
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-heading">
                Launch Areas
              </h2>
              <ul className="mt-2 space-y-1 text-sm text-body">
                <li>Mirpur</li>
                <li>Mohammadpur</li>
                <li>Uttara</li>
                <li>Dhanmondi</li>
              </ul>
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-heading">
                Platform
              </h2>
              <ul className="mt-2 space-y-1 text-sm">
                <li>
                  <Link to="/explore" className="text-body hover:text-primary transition-colors duration-150">
                    Explore spaces
                  </Link>
                </li>
                <li>
                  <Link to="/owner/spaces/new" className="text-body hover:text-primary transition-colors duration-150">
                    List your space
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="text-body hover:text-primary transition-colors duration-150">
                    Login
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-6 border-t border-surface-alt pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-body">
            <p>© {new Date().getFullYear()} ZipCrib. Built for Dhaka micro-logistics.</p>
            <p>Currency: BDT (৳)</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
