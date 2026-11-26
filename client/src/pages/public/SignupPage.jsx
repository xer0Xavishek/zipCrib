import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Input, useToast } from '../../components';
import { getGoogleAuthUrl } from '../../api/auth';
import { useAuth } from '../../context/AuthContext';
import PublicLayout from '../../layouts/PublicLayout';

/**
 * SignupPage — register as either a Brand (renter) or a Space Owner.
 */
export default function SignupPage() {
  const { user, signup } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [role, setRole] = useState('brand');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' ? '/admin/users' : '/profile', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const created = await signup({ name, email, phone, password, role });
      toast.success(`Account created! Welcome to ZipCrib, ${created.name}.`);
      navigate('/profile', { replace: true });
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not create account');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
        <Card padding="lg" className="space-y-6">
          <div className="text-center">
            <h1 className="font-display text-3xl text-heading">Join ZipCrib</h1>
            <p className="mt-1 text-sm text-body">
              Choose whether you are renting storage or listing an idle space.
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

          {/* Role selector cards */}
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account role">
            {[
              {
                value: 'brand',
                title: 'Brand / Seller',
                desc: 'I need storage near Dhaka hubs',
              },
              {
                value: 'owner',
                title: 'Space Owner',
                desc: 'I have ground-floor space to rent',
              },
            ].map((opt) => {
              const active = role === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRole(opt.value)}
                  className={`rounded-xl border p-3 text-left transition-colors duration-150 ${
                    active
                      ? 'border-primary bg-sage-tint/70'
                      : 'border-surface-alt bg-white hover:border-sage-fill'
                  }`}
                >
                  <p className="text-sm font-semibold text-heading">{opt.title}</p>
                  <p className="mt-0.5 text-xs text-body">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Full name"
              required
              autoComplete="name"
              placeholder="e.g. Ayesha Rahman"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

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
              label="Phone (Bangladesh)"
              type="tel"
              autoComplete="tel"
              placeholder="017XXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />

            <Input
              label="Password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <Button type="submit" loading={submitting} className="w-full">
              Create {role === 'owner' ? 'Owner' : 'Brand'} account
            </Button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-surface-alt" />
            <span className="mx-3 text-xs uppercase tracking-wider text-body">or</span>
            <div className="flex-grow border-t border-surface-alt" />
          </div>

          <a
            href={getGoogleAuthUrl(role)}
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
            <span>Continue with Google as {role === 'owner' ? 'Owner' : 'Brand'}</span>
          </a>

          <p className="text-center text-sm text-body">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-primary hover:text-primary-hover underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </PublicLayout>
  );
}
