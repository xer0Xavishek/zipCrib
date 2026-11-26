import { EmptyState } from '../../components';
import DashboardLayout from '../../layouts/DashboardLayout';

/**
 * AdminPlaceholderPage — placeholder shell for admin queues built by feature owners.
 *
 * @param {object} props
 * @param {string} props.title - Section heading.
 * @param {string} props.owner - Teammate owning this feature.
 * @param {string} props.description - Short summary of what will live here.
 */
export default function AdminPlaceholderPage({ title, owner, description }) {
  return (
    <DashboardLayout role="admin" title={title}>
      <EmptyState
        title={`${title} — Ready for ${owner}`}
        description={description}
      />
    </DashboardLayout>
  );
}
