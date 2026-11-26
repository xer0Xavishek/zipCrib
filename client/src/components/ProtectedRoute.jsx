import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PublicLayout from '../layouts/PublicLayout';
import Card from './Card';
import Spinner from './Spinner';

/**
 * ProtectedRoute — guards routes by authentication and optional allowed roles.
 *
 * Why: waits for AuthContext's initial `/api/auth/me` check (`loading`) before
 * redirecting to /login so page refreshes don't flash a login redirect.
 *
 * @param {object} props
 * @param {string[]} [props.roles] - Allowed roles (e.g. ['admin'] or ['owner']).
 * @param {React.ReactNode} props.children - Protected page or layout.
 */
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <Spinner size="lg" label="Checking session" className="text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    const homeForRole = user.role === 'admin' ? '/admin/users' : '/profile';
    return (
      <PublicLayout>
        <div className="mx-auto max-w-md px-4 py-20">
          <Card className="text-center space-y-3">
            <h1 className="font-display text-2xl text-heading">Access denied</h1>
            <p className="text-sm text-body">
              Your account role (<strong>{user.role}</strong>) does not have permission to view this page.
            </p>
            <div className="pt-2">
              <Link
                to={homeForRole}
                className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
              >
                Go to my workspace
              </Link>
            </div>
          </Card>
        </div>
      </PublicLayout>
    );
  }

  return children;
}
