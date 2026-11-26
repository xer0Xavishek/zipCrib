import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ImageUploader,
  Input,
  LocationPicker,
  MapView,
  Modal,
  Pagination,
  Select,
  Spinner,
  StarRating,
  Textarea,
  TrustScoreRadar,
  useToast,
} from '../../components';
import PublicLayout from '../../layouts/PublicLayout';
import DashboardLayout from '../../layouts/DashboardLayout';

/**
 * Styleguide — development-only catalog showing every shared UI component
 * and layout with interactive sample props.
 *
 * Why: mounted only when `import.meta.env.DEV` is true so teammates can verify
 * Solarized/sage tokens, Bangla font rendering, and component states without
 * shipping a test page in production builds.
 */
export default function Styleguide() {
  const toast = useToast();

  // Interactive demo state
  const [layoutMode, setLayoutMode] = useState('public');
  const [sampleUser, setSampleUser] = useState(null);
  const [area, setArea] = useState('mirpur');
  const [notes, setNotes] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [page, setPage] = useState(2);
  const [rating, setRating] = useState(4);
  const [uploads, setUploads] = useState([]);
  const [pickedLocation, setPickedLocation] = useState({
    lat: 23.8103,
    lng: 90.4125,
    address: 'Dhaka, Bangladesh',
    area: 'Mirpur',
  });
  const [radarScores, setRadarScores] = useState({
    cleanliness: 4.7,
    security: 4.5,
    communication: 4.9,
    punctuality: 4.2,
  });

  const content = (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      {/* Header & layout switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-surface-alt pb-6">
        <div>
          <Badge variant="highlight">Dev Only · Styleguide</Badge>
          <h1 className="mt-2 font-display text-4xl font-normal text-heading">
            ZipCrib UI System
          </h1>
          <p className="mt-1 text-sm text-body">
            Solarized light + sage green tokens, typography (Newsreader, Inter,{' '}
            <span className="font-bangla">নোটো স্যান্স বাংলা</span>), and shared components.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={layoutMode === 'public' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setLayoutMode('public')}
          >
            Preview PublicLayout
          </Button>
          <Button
            variant={layoutMode === 'dashboard' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setLayoutMode('dashboard')}
          >
            Preview DashboardLayout
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setSampleUser((prev) =>
                prev
                  ? null
                  : { name: 'Sreema Roy', role: 'owner', email: 'sreema@zipcrib.demo' }
              )
            }
          >
            {sampleUser ? 'Switch to Guest Nav' : 'Simulate Logged-in Owner'}
          </Button>
        </div>
      </div>

      {/* Color Tokens */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl text-heading">1. Palette & Typography</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
          {[
            { name: 'bg', hex: '#FDF6E3', cls: 'bg-bg border border-surface-alt' },
            { name: 'surface-alt', hex: '#EEE8D5', cls: 'bg-surface-alt' },
            { name: 'heading', hex: '#073642', cls: 'bg-heading text-white' },
            { name: 'body', hex: '#586E75', cls: 'bg-body text-white' },
            { name: 'primary', hex: '#4F6F4B', cls: 'bg-primary text-white' },
            { name: 'primary-hover', hex: '#3F5B3A', cls: 'bg-primary-hover text-white' },
            { name: 'sage-fill', hex: '#9CAF88', cls: 'bg-sage-fill text-heading' },
            { name: 'sage-tint', hex: '#E3EAD9', cls: 'bg-sage-tint text-heading' },
            { name: 'highlight', hex: '#CB4B16', cls: 'bg-highlight text-white' },
            { name: 'error', hex: '#DC322F', cls: 'bg-error text-white' },
          ].map((token) => (
            <div key={token.name} className="rounded-card border border-surface-alt bg-white p-2.5">
              <div className={`h-12 w-full rounded-lg ${token.cls}`} />
              <p className="mt-2 text-xs font-semibold text-heading">{token.name}</p>
              <p className="text-[11px] text-body">{token.hex}</p>
            </div>
          ))}
        </div>
        <Card>
          <p className="font-display text-2xl text-heading">
            Newsreader Display — Affordable ground-floor warehousing in Dhaka
          </p>
          <p className="mt-2 font-sans text-sm text-body">
            Inter Body — Pricing in BDT (৳). Designed for clear 4px spacing rhythm and AA contrast.
          </p>
          <p className="mt-2 font-bangla text-base text-heading">
            নোটো স্যান্স বাংলা — মিরপুর ও উত্তরায় নিরাপদ ও শুষ্ক গ্রাউন্ড-ফ্লোর স্টোরেজ খুঁজুন।
          </p>
        </Card>
      </section>

      {/* Buttons & Spinners & Badges */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <h2 className="font-display text-xl text-heading">2. Button & Spinner</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="primary" loading>
              Saving...
            </Button>
            <Button variant="secondary" disabled>
              Disabled
            </Button>
          </div>
          <div className="flex items-center gap-4 pt-2 border-t border-surface-alt">
            <span className="text-xs text-body">Spinners:</span>
            <Spinner size="sm" className="text-primary" />
            <Spinner size="md" className="text-primary" />
            <Spinner size="lg" className="text-heading" />
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-display text-xl text-heading">3. Badge</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="sage">Dry &amp; Flood-safe</Badge>
            <Badge variant="primary">Published</Badge>
            <Badge variant="neutral">Mirpur 10</Badge>
            <Badge variant="highlight">Eid Peak +10%</Badge>
            <Badge variant="highlight">Available now</Badge>
            <Badge variant="error">Rejected</Badge>
          </div>
        </Card>
      </section>

      {/* Form Controls */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl text-heading">4. Form Inputs</h2>
        <Card className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Input
            label="Space Title"
            placeholder="e.g. Mirpur 10 Ground Floor Rack Zone"
            helperText="Clear titles help brands recognize accessibility."
            required
          />
          <Input
            label="Monthly Rent (BDT ৳)"
            type="number"
            defaultValue="8500"
            error="Rent must be at least ৳500."
          />
          <Select
            label="Neighborhood (Thana)"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            options={[
              { value: 'mirpur', label: 'Mirpur' },
              { value: 'mohammadpur', label: 'Mohammadpur' },
              { value: 'uttara', label: 'Uttara' },
              { value: 'dhanmondi', label: 'Dhanmondi' },
            ]}
          />
          <Textarea
            label="House Rules & Access Hours"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Courier pickup allowed 9 AM – 8 PM daily..."
            rows={3}
          />
        </Card>
      </section>

      {/* Interactive Feedback: Modal, Toast, Pagination, StarRating */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <h2 className="font-display text-xl text-heading">5. Modal & Toast</h2>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setModalOpen(true)}>Open Modal</Button>
            <Button
              variant="secondary"
              onClick={() =>
                toast.success('Listing draft saved to MongoDB.', { title: 'Saved' })
              }
            >
              Success Toast
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                toast.warning('Eid peak demand starts in 14 days.', { title: 'Seasonal Alert' })
              }
            >
              Warning Toast
            </Button>
            <Button
              variant="ghost"
              onClick={() => toast.error('Could not upload image. Try again.')}
            >
              Error Toast
            </Button>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-display text-xl text-heading">6. StarRating & Pagination</h2>
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-body">Read-only:</span>
              <StarRating value={4.6} showValue count={18} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-body">Interactive ({rating}/5):</span>
              <StarRating value={rating} onChange={setRating} size="lg" />
            </div>
          </div>
          <div className="pt-3 border-t border-surface-alt">
            <Pagination page={page} totalPages={8} onPageChange={setPage} />
          </div>
        </Card>
      </section>

      {/* TrustScoreRadar & EmptyState */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="flex flex-col items-center gap-4">
          <div className="w-full flex items-center justify-between">
            <h2 className="font-display text-xl text-heading">7. TrustScoreRadar</h2>
            <Badge variant="sage">4 Axes · 0–5</Badge>
          </div>
          <TrustScoreRadar {...radarScores} />
          <div className="w-full grid grid-cols-2 gap-3 text-xs">
            {Object.entries(radarScores).map(([key, val]) => (
              <label key={key} className="flex flex-col gap-1 capitalize text-heading">
                <span>
                  {key}: <strong>{val.toFixed(1)}</strong>
                </span>
                <input
                  type="range"
                  min="0"
                  max="5"
                  step="0.1"
                  value={val}
                  onChange={(e) =>
                    setRadarScores((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                  }
                  className="accent-primary"
                />
              </label>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <h2 className="font-display text-xl text-heading">8. EmptyState</h2>
          <EmptyState
            title="No spaces found in this radius"
            description="Try widening your search radius to 5 km or describe your needs in the Banglish AI Matchmaker."
            action={
              <Button variant="secondary" onClick={() => toast.info('Radius widened')}>
                Widen radius
              </Button>
            }
          />
        </div>
      </section>

      {/* ImageUploader */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl text-heading">9. ImageUploader</h2>
        <Card>
          <ImageUploader
            value={uploads}
            onChange={setUploads}
            label="Space Photos (multi-file + local preview)"
            helperText="Select multiple photos from your device to test thumbnail previews and removal."
          />
        </Card>
      </section>

      {/* MapView, PricePin & LocationPicker */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl text-heading">
          10. MapView, PricePin & LocationPicker (OpenStreetMap)
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="space-y-3">
            <h3 className="font-display text-lg text-heading">MapView + PricePin</h3>
            <MapView
              className="h-72"
              markers={[
                { id: 'demo-1', lat: 23.8069, lng: 90.3687, price: 6500, title: 'Mirpur 10 Sample Pin', availableNow: true },
                { id: 'demo-2', lat: 23.7465, lng: 90.376, price: 8200, title: 'Dhanmondi Sample Pin', active: true },
              ]}
            />
          </Card>
          <Card>
            <LocationPicker value={pickedLocation} onChange={setPickedLocation} />
          </Card>
        </div>
      </section>

      {/* Modal Preview */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm Booking Request"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setModalOpen(false);
                toast.success('Request confirmed in styleguide preview.');
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p>
          You are requesting <strong>120 sq ft</strong> in <strong>Mirpur 10</strong>. Rent is{' '}
          <strong>৳8,500/month</strong> plus a refundable security deposit.
        </p>
      </Modal>
    </div>
  );

  if (layoutMode === 'dashboard') {
    return (
      <DashboardLayout
        role={sampleUser?.role || 'owner'}
        user={sampleUser}
        onLogout={() => setSampleUser(null)}
        title="Styleguide (DashboardLayout)"
      >
        {content}
      </DashboardLayout>
    );
  }

  return (
    <PublicLayout user={sampleUser} onLogout={() => setSampleUser(null)}>
      {content}
    </PublicLayout>
  );
}
