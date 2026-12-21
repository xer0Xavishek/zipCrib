import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Spinner,
  Textarea,
  useToast,
} from './index';
import {
  acceptAgreementApi,
  generateAgreementApi,
  getBookingAgreementApi,
  updateAgreementDraftApi,
} from '../api/agreements';
import { useAuth } from '../context/AuthContext';

const STATUS_BADGE = {
  draft: 'neutral',
  pending_signatures: 'highlight',
  executed: 'primary',
};

/**
 * AgreementTab — Feature 3.5 (Tabassum Subah Upoma).
 * Bilingual (EN/BN) AI Rental Agreement generator, clause editor,
 * dual digital signature acceptance, and PDF export link.
 */
export default function AgreementTab({ booking }) {
  const { user } = useAuth();
  const toast = useToast();

  const isOwner = booking?.owner?._id === user?._id || booking?.owner === user?._id;
  const isBrand = booking?.brand?._id === user?._id || booking?.brand === user?._id;

  const [loading, setLoading] = useState(true);
  const [agreement, setAgreement] = useState(null);
  const [languageMode, setLanguageMode] = useState('both');
  const [generating, setGenerating] = useState(false);
  const [accepting, setAccepting] = useState(false);

  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [draftForm, setDraftForm] = useState({
    titleEn: '',
    titleBn: '',
    contentEn: '',
    contentBn: '',
    liabilityClause: '',
    terminationNoticeDays: 15,
  });

  const loadAgreement = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getBookingAgreementApi(booking._id);
      const doc = res.data?.agreement || null;
      setAgreement(doc);
      if (doc) {
        setDraftForm({
          titleEn: doc.titleEn || '',
          titleBn: doc.titleBn || '',
          contentEn: doc.contentEn || '',
          contentBn: doc.contentBn || '',
          liabilityClause: doc.liabilityClause || '',
          terminationNoticeDays: doc.terminationNoticeDays || 15,
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load rental agreement');
    } finally {
      setLoading(false);
    }
  }, [booking._id, toast]);

  useEffect(() => {
    loadAgreement();
  }, [loadAgreement]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await generateAgreementApi(booking._id, languageMode);
      const doc = res.data?.agreement;
      setAgreement(doc);
      if (doc) {
        setDraftForm({
          titleEn: doc.titleEn || '',
          titleBn: doc.titleBn || '',
          contentEn: doc.contentEn || '',
          contentBn: doc.contentBn || '',
          liabilityClause: doc.liabilityClause || '',
          terminationNoticeDays: doc.terminationNoticeDays || 15,
        });
      }
      setEditing(false);
      toast.success(res.message || 'Bilingual rental agreement drafted with Gemini AI');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate rental agreement');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const res = await updateAgreementDraftApi(booking._id, {
        ...draftForm,
        terminationNoticeDays: Number(draftForm.terminationNoticeDays) || 15,
      });
      setAgreement(res.data.agreement);
      setEditing(false);
      toast.success(res.message || 'Agreement terms updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save edits');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAccept = async () => {
    setAccepting(true);
    try {
      const res = await acceptAgreementApi(booking._id);
      const updated = res.data?.agreement;
      if (updated) {
        setAgreement({ ...updated });
      }
      toast.success(res.message || 'Digital acceptance recorded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not accept agreement');
    } finally {
      setAccepting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="md" />
      </div>
    );
  }

  const myAccepted = isOwner
    ? Boolean(agreement?.ownerAcceptance?.accepted)
    : isBrand
    ? Boolean(agreement?.brandAcceptance?.accepted)
    : false;

  const isTerminal = ['cancelled', 'rejected', 'expired'].includes(booking.status);

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xl text-heading">AI Bilingual Rental Agreement</h2>
              {agreement && (
                <Badge variant={STATUS_BADGE[agreement.status] || 'neutral'}>
                  {agreement.status === 'executed' ? 'Executed (Both Signed)' : 'Pending Signatures'}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-body">
              Generated from live booking terms using Gemini AI. Legal non-judicial stamping or notarization remains the parties&apos; responsibility.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            {(!agreement || agreement.status !== 'executed') && !isTerminal && (
              <>
                <Select
                  label="Language"
                  value={languageMode}
                  onChange={(e) => setLanguageMode(e.target.value)}
                  options={[
                    { value: 'both', label: 'English + বাংলা' },
                    { value: 'en', label: 'English Only' },
                    { value: 'bn', label: 'বাংলা Only' },
                  ]}
                />
                <Button size="sm" loading={generating} onClick={handleGenerate}>
                  {agreement ? 'Regenerate with AI' : 'Generate Agreement'}
                </Button>
              </>
            )}

            {agreement && (
              <Link to={`/bookings/${booking._id}/agreement/print`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline">
                  Export / Print PDF
                </Button>
              </Link>
            )}
          </div>
        </div>
      </Card>

      {!agreement ? (
        <EmptyState
          title="No agreement drafted yet"
          description="Click 'Generate Agreement' above to draft bilingual English and Bangla storage terms from this booking."
        />
      ) : (
        <>
          {/* Acceptance Status & Digital Signature */}
          <Card className="bg-sage-tint/30">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                <div
                  className={`rounded-lg border p-3 ${
                    agreement.ownerAcceptance?.accepted
                      ? 'border-primary/40 bg-white'
                      : 'border-surface-alt bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] uppercase text-body">Space Owner Signature</p>
                    <Badge variant={agreement.ownerAcceptance?.accepted ? 'primary' : 'neutral'}>
                      {agreement.ownerAcceptance?.accepted ? 'Accepted' : 'Pending'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-medium text-heading">
                    {agreement.owner?.name || booking.owner?.name}
                  </p>
                  {agreement.ownerAcceptance?.accepted ? (
                    <p className="mt-1 text-xs text-primary">
                      ✓ Accepted on {new Date(agreement.ownerAcceptance.at).toLocaleString()}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-body">Pending owner acceptance</p>
                  )}
                </div>

                <div
                  className={`rounded-lg border p-3 ${
                    agreement.brandAcceptance?.accepted
                      ? 'border-primary/40 bg-white'
                      : 'border-surface-alt bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] uppercase text-body">Brand Tenant Signature</p>
                    <Badge variant={agreement.brandAcceptance?.accepted ? 'primary' : 'neutral'}>
                      {agreement.brandAcceptance?.accepted ? 'Accepted' : 'Pending'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-medium text-heading">
                    {agreement.brand?.name || booking.brand?.name}
                  </p>
                  {agreement.brandAcceptance?.accepted ? (
                    <p className="mt-1 text-xs text-primary">
                      ✓ Accepted on {new Date(agreement.brandAcceptance.at).toLocaleString()}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-body">Pending brand acceptance</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {agreement.status !== 'executed' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditing((v) => !v)}
                  >
                    {editing ? 'Close Editor' : 'Edit Clauses'}
                  </Button>
                )}

                {(isOwner || isBrand) && !myAccepted && !isTerminal && (
                  <Button size="sm" loading={accepting} onClick={handleAccept}>
                    Digitally Accept &amp; Sign
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {/* Clause Editor */}
          {editing ? (
            <Card>
              <h3 className="font-display text-lg text-heading mb-1">Edit Agreement Clauses</h3>
              <p className="text-xs text-body mb-4">
                Saving edits will clear existing signatures so both parties review the updated wording.
              </p>
              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input
                    label="English Title"
                    value={draftForm.titleEn}
                    onChange={(e) => setDraftForm((p) => ({ ...p, titleEn: e.target.value }))}
                  />
                  <Input
                    label="Bangla Title"
                    className="font-bangla"
                    value={draftForm.titleBn}
                    onChange={(e) => setDraftForm((p) => ({ ...p, titleBn: e.target.value }))}
                  />
                </div>
                <Textarea
                  label="English Terms"
                  rows={8}
                  value={draftForm.contentEn}
                  onChange={(e) => setDraftForm((p) => ({ ...p, contentEn: e.target.value }))}
                />
                <Textarea
                  label="বাংলা শর্তাবলী (Bangla Terms)"
                  className="font-bangla"
                  rows={8}
                  value={draftForm.contentBn}
                  onChange={(e) => setDraftForm((p) => ({ ...p, contentBn: e.target.value }))}
                />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <Textarea
                      label="Liability & Prohibited Goods Clause"
                      rows={2}
                      value={draftForm.liabilityClause}
                      onChange={(e) => setDraftForm((p) => ({ ...p, liabilityClause: e.target.value }))}
                    />
                  </div>
                  <Input
                    label="Termination Notice (Days)"
                    type="number"
                    min="1"
                    max="180"
                    value={draftForm.terminationNoticeDays}
                    onChange={(e) => setDraftForm((p) => ({ ...p, terminationNoticeDays: e.target.value }))}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" loading={savingEdit}>
                    Save Agreement Changes
                  </Button>
                </div>
              </form>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {agreement.contentEn && (
                <Card className="space-y-3">
                  <div className="border-b border-surface-alt pb-2">
                    <Badge variant="neutral">English Version</Badge>
                    <h3 className="mt-1 font-display text-xl text-heading">{agreement.titleEn}</h3>
                  </div>
                  <div className="whitespace-pre-wrap text-sm leading-relaxed text-body">
                    {agreement.contentEn}
                  </div>
                </Card>
              )}

              {agreement.contentBn && (
                <Card className="space-y-3">
                  <div className="border-b border-surface-alt pb-2">
                    <Badge variant="sage">বাংলা সংস্করণ (Bangla)</Badge>
                    <h3 className="mt-1 font-bangla text-xl font-semibold text-heading">
                      {agreement.titleBn}
                    </h3>
                  </div>
                  <div className="whitespace-pre-wrap font-bangla text-sm leading-relaxed text-body">
                    {agreement.contentBn}
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* Liability & Integrity Hash Footer */}
          <Card className="text-xs text-body space-y-1.5">
            {agreement.liabilityClause && (
              <p>
                <strong className="text-heading">Liability Summary:</strong> {agreement.liabilityClause}
              </p>
            )}
            <p>
              <strong className="text-heading">Termination Notice Period:</strong>{' '}
              {agreement.terminationNoticeDays} days ·{' '}
              <strong className="text-heading">SHA-256 Digest:</strong>{' '}
              <code className="font-mono text-[11px]">{agreement.documentHash}</code>
            </p>
            <p className="italic">
              Notice: This digital agreement is a ZipCrib working record. Non-judicial stamp paper or notarization under Bangladeshi law remains the parties&apos; own responsibility if required.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
