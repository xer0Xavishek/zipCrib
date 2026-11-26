import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, Input, useToast } from '../../components';
import { getGoogleAuthUrl } from '../../api/auth';
import { useAuth } from '../../context/AuthContext';
import PublicLayout from '../../layouts/PublicLayout';

const OAUTH_ERRORS = {
  oauth_not_configured: 'Google Sign-In is not configured on the server yet.',
  google_auth_failed: 'Google Sign-In was cancelled or failed. Please try again.',
  google_token_failed: 'Could not verify your Google session. Please try again.',
  google_email_unverified: 'Your Google account email is not verified.',
  account_suspended: 'This account has been suspended. Please contact support.',
};

/**
 * LoginPage — email/password login and Google OAuth sign-in.
 */
export default function LoginPage() {
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const oauthErr = searchParams.get('error');
    if (oauthErr) {
      setErrorMsg(OAUTH_ERRORS[oauthErr] || 'Sign-in failed. Please try again.');
    }
  }, [searchParams]);

  // Redirect away if already logged in
  useEffect(() => {
    if (user) {
      const from = location.state?.from?.pathname;
      const fallback = user.role === 'admin' ? '/admin/users' : '/profile';
      navigate(from || fallback, { replace: true });
    }
  }, [user, navigate, location.state]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const loggedInUser = await login({ email, password });
      toast.success(`Welcome back, ${loggedInUser.name}!`);
      const from = location.state?.from?.pathname;
      const fallback = loggedInUser.role === 'admin' ? '/admin/users' : '/profile';
      navigate(from || fallback, { replace: true });
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
        <Card padding="lg" className="space-y-6">
          <div className="text-center">
            <h1 className="font-display text-3xl text-heading">Welcome back</h1>
            <p className="mt-1 text-sm text-body">
              Sign in to manage your spaces, bookings, and inventory.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-error/40 bg-error/10 px-3.5 py-2.5 text-sm text-error"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <Button type="submit" loading={submitting} className="w-full">
              Sign in
            </Button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-surface-alt" />
            <span className="mx-3 text-xs uppercase tracking-wider text-body">or</span>
            <div className="flex-grow border-t border-surface-alt" />
          </div>

          <a
            href={getGoogleAuthUrl('brand')}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-surface-alt bg-white px-4 py-2.5 text-sm font-medium text-heading hover:bg-sage-tint/40 transition-colors duration-150"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            <span>Continue with Google</span>
          </a>

          <p className="text-center text-sm text-body">
            New to ZipCrib?{' '}
            <Link to="/signup" className="font-medium text-primary hover:text-primary-hover underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </PublicLayout>
  );
}
