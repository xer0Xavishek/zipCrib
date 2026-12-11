import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Spinner } from '../../components';
import { getBookingAgreementApi } from '../../api/agreements';
import { getBookingByIdApi } from '../../api/bookings';

/**
 * AgreementPrintPage (/bookings/:id/agreement/print) — Feature 3.5.
 * Clean, ink-friendly bilingual (English + বাংলা) print-to-PDF agreement view
 * displaying parties, rental terms, SHA-256 hash, and digital signature timestamps.
 */
export default function AgreementPrintPage() {
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(null);
  const [agreement, setAgreement] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [bRes, aRes] = await Promise.all([
          getBookingByIdApi(id),
          getBookingAgreementApi(id),
        ]);
        setBooking(bRes.data?.booking || null);
        setAgreement(aRes.data?.agreement || null);
      } catch (err) {
        setError(err.response?.data?.message || 'Could not load printable agreement');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !agreement) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center space-y-4">
        <p className="text-error">{error || 'No agreement exists for this booking yet.'}</p>
        <Link to={`/bookings/${id}?tab=agreement`}>
          <Button variant="outline">Back to Booking</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg print:bg-white py-8 px-4 print:p-0">
      {/* Screen-only toolbar */}
      <div className="mx-auto max-w-4xl mb-4 flex items-center justify-between print:hidden">
        <Link to={`/bookings/${id}?tab=agreement`}>
          <Button variant="outline" size="sm">← Back to Booking</Button>
        </Link>
        <Button size="sm" onClick={() => window.print()}>
          Print / Save as PDF
        </Button>
      </div>

      {/* Printable Document */}
      <article className="mx-auto max-w-4xl rounded-xl border border-surface-alt bg-white p-8 shadow-sm print:border-0 print:shadow-none space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-surface-alt pb-5">
          <div>
            <p className="font-display text-2xl font-semibold text-heading">ZipCrib Rental Agreement</p>
            <p className="font-bangla text-base text-body">{agreement.titleBn}</p>
            <p className="mt-1 text-xs text-body">
              Booking Reference: <span className="font-mono">{booking?._id}</span> · Status:{' '}
              <strong className="uppercase">{agreement.status}</strong>
            </p>
          </div>
          <div className="text-right text-xs text-body">
            <p>Generated: {new Date(agreement.updatedAt).toLocaleString()}</p>
            <p className="font-mono text-[10px] mt-1">SHA-256: {agreement.documentHash?.slice(0, 24)}...</p>
          </div>
        </header>

        {/* Parties & Space Summary */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-lg border border-surface-alt bg-bg/40 p-4 text-xs">
          <div>
            <p className="uppercase text-body">Space Owner (Licensor)</p>
            <p className="font-semibold text-heading mt-0.5">{agreement.owner?.name}</p>
            <p className="text-body">{agreement.owner?.email}</p>
            {agreement.owner?.phone && <p className="text-body">{agreement.owner.phone}</p>}
          </div>
          <div>
            <p className="uppercase text-body">Brand Tenant (Licensee)</p>
            <p className="font-semibold text-heading mt-0.5">{agreement.brand?.name}</p>
            <p className="text-body">{agreement.brand?.email}</p>
            {agreement.brand?.phone && <p className="text-body">{agreement.brand.phone}</p>}
          </div>
          <div>
            <p className="uppercase text-body">Premises &amp; Terms</p>
            <p className="font-semibold text-heading mt-0.5">{agreement.listing?.title}</p>
            <p className="text-body">{agreement.listing?.address}, {agreement.listing?.area}</p>
            <p className="text-body">
              {booking?.areaRequested} sq ft · Rent ৳{booking?.rentAmount?.toLocaleString()} · Deposit ৳
              {booking?.depositAmount?.toLocaleString()}
            </p>
          </div>
        </section>

        {/* English Clauses */}
        {agreement.contentEn && (
          <section className="space-y-2">
            <h2 className="font-display text-lg text-heading border-b border-surface-alt pb-1">
              {agreement.titleEn}
            </h2>
            <div className="whitespace-pre-wrap text-xs leading-relaxed text-heading">
              {agreement.contentEn}
            </div>
          </section>
        )}

        {/* Bangla Clauses */}
        {agreement.contentBn && (
          <section className="space-y-2">
            <h2 className="font-bangla text-lg font-semibold text-heading border-b border-surface-alt pb-1">
              {agreement.titleBn}
            </h2>
            <div className="whitespace-pre-wrap font-bangla text-xs leading-relaxed text-heading">
              {agreement.contentBn}
            </div>
          </section>
        )}

        {/* Digital Signatures */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-surface-alt pt-5 text-xs">
          <div className="rounded-lg border border-surface-alt p-4">
            <p className="uppercase text-body">Owner Digital Acceptance</p>
            <p className="mt-2 font-semibold text-heading">
              {agreement.ownerAcceptance?.accepted ? agreement.ownerAcceptance.name : 'Not Yet Signed'}
            </p>
            <p className="text-body mt-0.5">
              {agreement.ownerAcceptance?.at
                ? `Timestamp: ${new Date(agreement.ownerAcceptance.at).toISOString()}`
                : 'Awaiting signature'}
            </p>
          </div>

          <div className="rounded-lg border border-surface-alt p-4">
            <p className="uppercase text-body">Brand Digital Acceptance</p>
            <p className="mt-2 font-semibold text-heading">
              {agreement.brandAcceptance?.accepted ? agreement.brandAcceptance.name : 'Not Yet Signed'}
            </p>
            <p className="text-body mt-0.5">
              {agreement.brandAcceptance?.at
                ? `Timestamp: ${new Date(agreement.brandAcceptance.at).toISOString()}`
                : 'Awaiting signature'}
            </p>
          </div>
        </section>

        <footer className="border-t border-surface-alt pt-4 text-[11px] text-body space-y-1">
          <p>
            <strong>Document Integrity SHA-256:</strong> <span className="font-mono">{agreement.documentHash}</span>
          </p>
          <p>
            Working-Record Notice: Generated on ZipCrib for operational transparency. Legal non-judicial stamp paper execution or notarization under Bangladesh law remains the parties&apos; responsibility.
          </p>
        </footer>
      </article>
    </div>
  );
}
