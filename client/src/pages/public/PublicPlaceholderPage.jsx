import { Link, useLocation } from 'react-router-dom';
import { Button, EmptyState } from '../../components';
import PublicLayout from '../../layouts/PublicLayout';

/**
 * PublicPlaceholderPage — temporary target for /explore, /matchmaker, and
 * /listings/:id until their dedicated Module 1/2 feature pages are built.
 */
export default function PublicPlaceholderPage({ title, owner, description }) {
  const { search } = useLocation();

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          title={`${title} — Ready for ${owner}`}
          description={
            search
              ? `${description} (Query received: ${search})`
              : description
          }
          action={
            <Link to="/">
              <Button variant="secondary">← Back to home</Button>
            </Link>
          }
        />
      </div>
    </PublicLayout>
  );
}
