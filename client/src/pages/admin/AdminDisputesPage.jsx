import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Pagination,
  Select,
  Spinner,
  Textarea,
  useToast,
} from '../../components';
import { getAdminDisputesApi, resolveAdminDisputeApi } from '../../api/admin';
import DashboardLayout from '../../layouts/DashboardLayout';

const SEVERITY_BADGE = {
  low: 'neutral',
  medium: 'highlight',
  high: 'error',
  critical: 'error',
};

const STATUS_BADGE = {
  open: 'highlight',
  under_review: 'sage',
  resolved: 'primary',
  dismissed: 'neutral',
};

/**
 * AdminDisputesPage (/admin/disputes) — Feature 3.8 (Avishek Biswas).
 * Admin review & resolution queue displaying Gemini AI bilingual triage summaries,
 * severity ratings, recommended next steps, and evidence photos.
 */
export default function AdminDisputesPage() {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [openCount, setOpenCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [selected, setSelected] = useState(null);
  const [resolutionStatus, setResolutionStatus] = useState('resolved');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolving, setResolving] = useState(false);
  const requestSeqRef = useRef(0);

  const loadDisputes = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const res = await getAdminDisputesApi({
        status: statusFilter,
        severity: severityFilter,
        page,
        limit: 12,
      });
      if (seq !== requestSeqRef.current) return;
      setItems(res.data?.items || []);
      setOpenCount(res.data?.openCount || 0);
      setTotalPages(res.data?.totalPages || 1);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      toast.error(err.response?.data?.message || 'Failed to load dispute queue');
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [page, severityFilter, statusFilter, toast]);

  useEffect(() => {
    loadDisputes();
  }, [loadDisputes]);

  const openModal = (item) => {
    setSelected(item);
    setResolutionStatus(item.status === 'open' ? 'resolved' : item.status);
    setResolutionNote(item.resolutionNote || '');
  };

  const handleResolve = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setResolving(true);
    try {
      const res = await resolveAdminDisputeApi(selected._id, {
        status: resolutionStatus,
        resolutionNote,
      });
      setItems((prev) =>
        prev.map((x) => (x._id === selected._id ? res.data.incident : x))
      );
      toast.success(res.message || 'Dispute updated');
      setSelected(null);
      loadDisputes();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not resolve dispute');
    } finally {
      setResolving(false);
    }
  };

  return (
    <DashboardLayout role="admin" title="Dispute Triage & Resolution">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-body">
            Review booking incidents triaged by Gemini AI (EN/BN summaries, severity &amp; next steps) and issue resolutions.
          </p>
          <Badge variant={openCount > 0 ? 'error' : 'sage'}>
            {openCount} open / under review
          </Badge>
        </div>

      <Card padding="sm" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Select
          label="Status Filter"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          options={[
            { value: '', label: 'All Statuses' },
            { value: 'open', label: 'Open' },
            { value: 'under_review', label: 'Under Review' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'dismissed', label: 'Dismissed' },
          ]}
        />
        <Select
          label="AI Severity Filter"
          value={severityFilter}
          onChange={(e) => {
            setPage(1);
            setSeverityFilter(e.target.value);
          }}
          options={[
            { value: '', label: 'All Severities' },
            { value: 'critical', label: 'Critical' },
            { value: 'high', label: 'High' },
            { value: 'medium', label: 'Medium' },
            { value: 'low', label: 'Low' },
          ]}
        />
      </Card>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No disputes matching these filters"
          description="Booking incidents submitted by Owners or Brands will appear here with Gemini AI triage details."
        />
      ) : (
        <div className="space-y-4">
          {items.map((inc) => (
            <Card key={inc._id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl text-heading">{inc.title}</h2>
                    <Badge variant={SEVERITY_BADGE[inc.aiTriage?.severity] || 'neutral'}>
                      {inc.aiTriage?.severity || 'medium'} severity
                    </Badge>
                    <Badge variant={STATUS_BADGE[inc.status] || 'neutral'}>
                      {inc.status.replace('_', ' ')}
                    </Badge>
                  </div>
                  <p className="text-xs text-body mt-1">
                    Reported by <strong>{inc.reportedBy?.name}</strong> ({inc.reportedBy?.role}) against{' '}
                    <strong>{inc.againstUser?.name}</strong> · Space:{' '}
                    <strong>{inc.listing?.title || 'Listing'}</strong> ·{' '}
                    {new Date(inc.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Link to={`/bookings/${inc.booking?._id || inc.booking}?tab=chat`}>
                    <Button size="sm" variant="outline">View Booking</Button>
                  </Link>
                  <Button size="sm" onClick={() => openModal(inc)}>
                    Resolve / Update
                  </Button>
                </div>
              </div>

              <p className="text-sm text-heading">{inc.description}</p>

              {(inc.aiTriage?.summaryEn || inc.aiTriage?.summaryBn) && (
                <div className="rounded-xl border border-surface-alt bg-bg/60 p-3 text-xs space-y-1.5">
                  <p className="font-semibold text-primary">Gemini AI Triage Summary &amp; Next Steps</p>
                  {inc.aiTriage.summaryEn && <p className="text-heading">{inc.aiTriage.summaryEn}</p>}
                  {inc.aiTriage.summaryBn && <p className="font-bangla text-body">{inc.aiTriage.summaryBn}</p>}
                  {inc.aiTriage.suggestedSteps?.length > 0 && (
                    <ul className="list-disc pl-4 text-body">
                      {inc.aiTriage.suggestedSteps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {inc.photos?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {inc.photos.map((p, idx) => (
                    <a key={idx} href={p.url} target="_blank" rel="noreferrer">
                      <img src={p.url} alt="Evidence" className="h-16 w-16 rounded object-cover border" />
                    </a>
                  ))}
                </div>
              )}

              {inc.resolutionNote && (
                <p className="text-xs text-primary font-medium">
                  Resolution Note ({inc.resolvedBy?.name || 'Admin'}): {inc.resolutionNote}
                </p>
              )}
            </Card>
          ))}

          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          )}
        </div>
      )}

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Resolve Booking Dispute"
      >
        <form onSubmit={handleResolve} className="space-y-4">
          <Select
            label="Resolution Status"
            value={resolutionStatus}
            onChange={(e) => setResolutionStatus(e.target.value)}
            options={[
              { value: 'under_review', label: 'Under Review' },
              { value: 'resolved', label: 'Resolved' },
              { value: 'dismissed', label: 'Dismissed' },
            ]}
          />
          <Textarea
            label="Admin Resolution Note"
            required
            rows={3}
            placeholder="Record decision on security deposit deduction, repair responsibility, or warning..."
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={resolving}>
              Save Decision &amp; Notify Parties
            </Button>
          </div>
        </form>
      </Modal>
      </div>
    </DashboardLayout>
  );
}
