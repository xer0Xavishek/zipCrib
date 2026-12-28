import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  ImageUploader,
  Input,
  LocationPicker,
  Select,
  Spinner,
  Textarea,
  useToast,
} from '../../components';
import {
  createListingApi,
  getListingByIdApi,
  updateListingApi,
  uploadListingPhotoApi,
} from '../../api/listings';
import { analyzeListingPhotosApi } from '../../api/ai';
import { DHAKA_CENTER } from '../../utils/leafletSetup';
import DashboardLayout from '../../layouts/DashboardLayout';

const MANDATORY_PROHIBITED = ['Flammables', 'Perishables', 'Illegal items'];
const SUGGESTED_ALLOWED = ['Apparel', 'Cosmetics', 'Books', 'Electronics', 'Packaging', 'Home Goods'];
const LAUNCH_AREAS = ['Mirpur', 'Mohammadpur', 'Uttara', 'Dhanmondi'];

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * ListingEditorPage — create or edit an owner's storage space listing.
 * Covers basics, LocationPicker (draggable pin + /api/geo/search), Cloudinary
 * photos (max 8, 5 MB), area & pricing, goods tag inputs, house rules, and
 * landlord consent.
 */
export default function ListingEditorPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  // Form fields
  const [title, setTitle] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionBn, setDescriptionBn] = useState('');
  const [area, setArea] = useState('Mirpur');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState({ lat: DHAKA_CENTER[0], lng: DHAKA_CENTER[1] });
  const [totalArea, setTotalArea] = useState('150');
  const [availableArea, setAvailableArea] = useState('150');
  const [pricingUnit, setPricingUnit] = useState('per_month');
  const [rent, setRent] = useState('');
  const [deposit, setDeposit] = useState('0');
  const [minDurationDays, setMinDurationDays] = useState('30');

  const [allowedGoods, setAllowedGoods] = useState(['Apparel']);
  const [allowedInput, setAllowedInput] = useState('');
  const [prohibitedGoods, setProhibitedGoods] = useState(MANDATORY_PROHIBITED);
  const [prohibitedInput, setProhibitedInput] = useState('');

  const [houseRules, setHouseRules] = useState('');
  const [accessHours, setAccessHours] = useState('9:00 AM – 8:00 PM');
  const [returnsFriendly, setReturnsFriendly] = useState(false);
  const [landlordConsent, setLandlordConsent] = useState(false);

  // Photos: mix of already uploaded { url, publicId } and new { file, url, name }
  const [photos, setPhotos] = useState([]);

  // Feature 2.1 — AI Listing Assistant state
  const [analyzing, setAnalyzing] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [riskFlags, setRiskFlags] = useState([]);
  const [aiAnalyzedAt, setAiAnalyzedAt] = useState(null);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;

    async function loadExisting() {
      try {
        const res = await getListingByIdApi(id);
        const l = res.data?.listing;
        if (!active || !l) return;

        setTitle(l.title || '');
        setDescriptionEn(l.description?.en || '');
        setDescriptionBn(l.description?.bn || '');
        setArea(l.area || 'Mirpur');
        setAddress(l.address || '');
        const [lng, lat] = l.location?.coordinates || [DHAKA_CENTER[1], DHAKA_CENTER[0]];
        setCoords({ lat, lng });
        setTotalArea(String(l.totalArea ?? ''));
        setAvailableArea(String(l.availableArea ?? ''));
        setPricingUnit(l.pricingUnit || 'per_month');
        setRent(String(l.rent ?? ''));
        setDeposit(String(l.deposit ?? 0));
        setMinDurationDays(String(l.minDurationDays ?? 30));
        setAllowedGoods(l.allowedGoods || []);
        setProhibitedGoods(
          l.prohibitedGoods?.length ? l.prohibitedGoods : MANDATORY_PROHIBITED
        );
        setHouseRules(l.houseRules || '');
        setAccessHours(l.accessHours || '');
        setReturnsFriendly(Boolean(l.returnsFriendly));
        setLandlordConsent(Boolean(l.landlordConsent));
        setRiskFlags(
          Array.isArray(l.riskFlags)
            ? l.riskFlags.map((r) =>
                typeof r === 'string'
                  ? { type: 'other', severity: 'low', note: r, acknowledgedByOwner: true }
                  : {
                      type: r.type || 'other',
                      severity: r.severity || 'low',
                      note: r.note || '',
                      acknowledgedByOwner: r.acknowledgedByOwner ?? true,
                    }
              )
            : []
        );
        if (l.aiAnalyzedAt) setAiAnalyzedAt(l.aiAnalyzedAt);
        setPhotos(
          (l.photos || []).map((p, idx) => ({
            url: p.url,
            publicId: p.publicId,
            name: `Photo ${idx + 1}`,
          }))
        );
      } catch (err) {
        toast.error(err.response?.data?.message || 'Could not load listing');
        navigate('/owner/spaces');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadExisting();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit, navigate]);

  const addAllowedTag = (tag) => {
    const cleaned = tag.trim();
    if (!cleaned) return;
    if (!allowedGoods.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setAllowedGoods((prev) => [...prev, cleaned]);
    }
    setAllowedInput('');
  };

  const addProhibitedTag = (tag) => {
    const cleaned = tag.trim();
    if (!cleaned) return;
    if (!prohibitedGoods.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setProhibitedGoods((prev) => [...prev, cleaned]);
    }
    setProhibitedInput('');
  };

  const removeProhibitedTag = (tag) => {
    if (MANDATORY_PROHIBITED.some((m) => m.toLowerCase() === tag.toLowerCase())) {
      return; // Mandatory prohibited goods cannot be removed
    }
    setProhibitedGoods((prev) => prev.filter((item) => item !== tag));
  };

  const handleSave = async (targetStatus) => {
    setFormError('');
    setFieldErrors({});

    // Client-side validation checks so errors show immediately
    const errs = {};
    if (!title.trim()) errs.title = 'Title is required';
    if (!area.trim()) errs.area = 'Neighborhood / area is required';
    if (!address.trim()) errs.address = 'Street address is required';
    if (!totalArea || Number(totalArea) < 1) errs.totalArea = 'Total area must be at least 1 sq ft';
    if (Number(availableArea) > Number(totalArea)) {
      errs.availableArea = 'Available area cannot exceed total area';
    }
    if (rent === '' || Number(rent) < 0) errs.rent = 'Rent is required';

    if (targetStatus !== 'draft') {
      if (!landlordConsent) {
        errs.landlordConsent = 'You must confirm landlord consent before publishing or submitting';
      }
      if (photos.length === 0) {
        errs.photos = 'Upload at least 1 photo before publishing or submitting';
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError('Please fix the highlighted fields below.');
      return;
    }

    setSubmitting(true);
    try {
      // Upload any newly selected local files to Cloudinary first
      const uploadedPhotos = [];
      for (const item of photos) {
        if (item.file) {
          if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(item.file.type)) {
            throw new Error(`${item.name || 'Image'} must be JPG, PNG, or WebP.`);
          }
          const dataUrl = await readFileAsDataUrl(item.file);
          const res = await uploadListingPhotoApi(dataUrl);
          uploadedPhotos.push(res.data);
        } else {
          uploadedPhotos.push({ url: item.url, publicId: item.publicId || '' });
        }
      }

      const payload = {
        title: title.trim(),
        description: { en: descriptionEn.trim(), bn: descriptionBn.trim() },
        area: area.trim(),
        address: address.trim(),
        lat: coords.lat,
        lng: coords.lng,
        totalArea: Number(totalArea),
        availableArea: availableArea === '' ? Number(totalArea) : Number(availableArea),
        pricingUnit,
        rent: Number(rent),
        deposit: Number(deposit) || 0,
        minDurationDays: Number(minDurationDays) || 30,
        allowedGoods,
        prohibitedGoods,
        houseRules,
        accessHours,
        returnsFriendly,
        landlordConsent,
        riskFlags,
        ...(aiAnalyzedAt ? { aiAnalyzedAt } : {}),
        photos: uploadedPhotos,
        status: targetStatus,
      };

      const res = isEdit
        ? await updateListingApi(id, payload)
        : await createListingApi(payload);

      toast.success(res.message || 'Listing saved');
      navigate('/owner/spaces');
    } catch (err) {
      const apiErrors = err.response?.data?.errors;
      if (Array.isArray(apiErrors)) {
        const mapped = {};
        apiErrors.forEach((e) => {
          mapped[e.field] = e.message;
        });
        setFieldErrors(mapped);
      }
      setFormError(err.response?.data?.message || err.message || 'Could not save listing');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout role="owner" title="Loading space...">
        <div className="flex justify-center py-20">
          <Spinner size="lg" className="text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="owner" title={isEdit ? 'Edit Space' : 'Add New Space'}>
      <div className="max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/owner/spaces" className="text-sm font-medium text-primary hover:underline">
            ← Back to My Spaces
          </Link>
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-card border border-error/40 bg-error/10 px-4 py-3 text-sm text-error"
          >
            {formError}
          </div>
        )}

        {/* 1. Basics */}
        <Card className="space-y-4">
          <h2 className="font-display text-xl text-heading">1. Space Basics</h2>
          <Input
            label="Listing title"
            required
            placeholder="e.g. Mirpur 10 Ground-Floor Dry Storage Room"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={fieldErrors.title}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Textarea
              label="Description (English)"
              placeholder="Describe shelf height, flood safety, ventilation, and courier vehicle access..."
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              rows={4}
            />
            <Textarea
              label="Description (বাংলা — optional)"
              placeholder="জায়গাটির বিবরণ লিখুন..."
              value={descriptionBn}
              onChange={(e) => setDescriptionBn(e.target.value)}
              className="font-bangla"
              rows={4}
            />
          </div>
        </Card>

        {/* 2. Location & Map Pin */}
        <Card className="space-y-4">
          <h2 className="font-display text-xl text-heading">2. Location &amp; Map Pin</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Neighborhood / Thana"
              required
              value={LAUNCH_AREAS.includes(area) ? area : 'other'}
              onChange={(e) => {
                if (e.target.value !== 'other') setArea(e.target.value);
              }}
              options={[
                ...LAUNCH_AREAS.map((a) => ({ value: a, label: a })),
                { value: 'other', label: 'Other Dhaka area' },
              ]}
              error={fieldErrors.area}
            />
            <Input
              label="Area name (if custom)"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="e.g. Mirpur"
              error={fieldErrors.area}
            />
          </div>

          <Input
            label="Full street address"
            required
            placeholder="House #, Road #, Block, Area"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            error={fieldErrors.address}
          />

          <LocationPicker
            value={{ lat: coords.lat, lng: coords.lng, address, area }}
            onChange={(next) => {
              setCoords({ lat: next.lat, lng: next.lng });
              if (next.address && !address) setAddress(next.address);
              if (next.area && LAUNCH_AREAS.includes(next.area)) setArea(next.area);
            }}
          />
        </Card>

        {/* 3. Photos & AI Listing Assistant (Feature 2.1 — Avishek) */}
        <Card className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl text-heading">3. Space Photos &amp; AI Draft</h2>
              <p className="text-xs text-body">
                Upload photos first, then press Analyze so Gemini drafts English &amp; বাংলা copy,
                estimates area, recommends goods, and flags visible damp/ventilation/security risks.
              </p>
            </div>
            <div className="flex flex-col sm:items-end gap-1 shrink-0">
              <Button
                type="button"
                variant="secondary"
                loading={analyzing}
                disabled={photos.length === 0 || analyzing}
                onClick={async () => {
                  if (photos.length === 0) {
                    toast.error('Upload at least 1 photo first.');
                    return;
                  }
                  setAnalyzing(true);
                  try {
                    const photoInputs = [];
                    for (const item of photos.slice(0, 4)) {
                      if (item.file) {
                        const dataUrl = await readFileAsDataUrl(item.file);
                        photoInputs.push({ dataUrl });
                      } else if (item.url) {
                        photoInputs.push({ url: item.url });
                      }
                    }
                    const res = await analyzeListingPhotosApi({
                      photos: photoInputs,
                      title,
                      area,
                      pricingUnit,
                    });
                    const analysis = res.data?.analysis;
                    if (analysis) {
                      setAiSuggestion(analysis);
                      setAiAnalyzedAt(new Date().toISOString());
                      toast.success('AI draft ready — review and apply or edit below.');
                    }
                  } catch (err) {
                    toast.error(err.response?.data?.message || err.message || 'AI analysis failed');
                  } finally {
                    setAnalyzing(false);
                  }
                }}
              >
                {analyzing ? 'Analyzing photos...' : 'Analyze with AI'}
              </Button>
              {photos.length === 0 && (
                <span className="text-xs text-body">Upload a photo below to enable</span>
              )}
            </div>
          </div>

          <ImageUploader
            value={photos}
            onChange={setPhotos}
            maxFiles={8}
            maxSizeMB={5}
            label="Upload 1 to 8 photos (JPG, PNG, WebP · max 5 MB each)"
          />
          {fieldErrors.photos && (
            <p className="text-xs text-error" role="alert">
              {fieldErrors.photos}
            </p>
          )}

          {aiSuggestion && (
            <div className="rounded-card border border-sage-fill bg-sage-tint/30 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Badge variant="sage">Gemini Vision Draft</Badge>
                  <p className="text-xs text-body mt-1">
                    Review and adjust any suggestion before applying to your listing form.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (aiSuggestion.descriptionEn) setDescriptionEn(aiSuggestion.descriptionEn);
                    if (aiSuggestion.descriptionBn) setDescriptionBn(aiSuggestion.descriptionBn);
                    if (aiSuggestion.estimatedAreaSqFt) {
                      setTotalArea(String(aiSuggestion.estimatedAreaSqFt));
                      setAvailableArea(String(aiSuggestion.estimatedAreaSqFt));
                    }
                    if (Array.isArray(aiSuggestion.recommendedGoods)) {
                      setAllowedGoods((prev) => {
                        const merged = [...prev];
                        for (const g of aiSuggestion.recommendedGoods) {
                          if (!merged.some((m) => m.toLowerCase() === g.toLowerCase())) {
                            merged.push(g);
                          }
                        }
                        return merged;
                      });
                    }
                    if (Array.isArray(aiSuggestion.risks)) {
                      setRiskFlags(
                        aiSuggestion.risks.map((r) => ({
                          ...r,
                          acknowledgedByOwner: true,
                        }))
                      );
                    }
                    toast.success('AI suggestions applied — verify all fields before saving.');
                  }}
                >
                  Apply AI Suggestions to Form
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-surface-alt bg-white p-3 space-y-1">
                  <p className="font-semibold text-heading">Draft English Description</p>
                  <p className="text-body">{aiSuggestion.descriptionEn}</p>
                </div>
                <div className="rounded-lg border border-surface-alt bg-white p-3 space-y-1">
                  <p className="font-semibold text-heading">Draft বাংলা Description</p>
                  <p className="text-heading font-bangla">{aiSuggestion.descriptionBn}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-heading">
                  Estimated Usable Area: <strong>{aiSuggestion.estimatedAreaSqFt} sq ft</strong>
                </span>
                <span className="text-body">|</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-heading">Recommended goods:</span>
                  {(aiSuggestion.recommendedGoods || []).map((g) => (
                    <Badge key={g} variant="sage">
                      {g}
                    </Badge>
                  ))}
                </div>
              </div>

              {Array.isArray(aiSuggestion.risks) && aiSuggestion.risks.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-heading">Detected Space Risks</p>
                  <div className="space-y-1.5">
                    {aiSuggestion.risks.map((r, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg border border-surface-alt bg-white px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              r.severity === 'high'
                                ? 'error'
                                : r.severity === 'medium'
                                ? 'highlight'
                                : 'sage'
                            }
                            className="capitalize"
                          >
                            {r.type} · {r.severity}
                          </Badge>
                          <span className="text-body">{r.note}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {riskFlags.length > 0 && (
            <div className="border-t border-surface-alt pt-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-body">
                Active Space Risk Disclosures (editable before publishing)
              </p>
              <div className="space-y-2">
                {riskFlags.map((flag, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-alt bg-bg px-3 py-2">
                    <Badge
                      variant={
                        flag.severity === 'high'
                          ? 'error'
                          : flag.severity === 'medium'
                          ? 'highlight'
                          : 'sage'
                      }
                      className="capitalize shrink-0"
                    >
                      {flag.type} · {flag.severity}
                    </Badge>
                    <input
                      type="text"
                      value={flag.note}
                      onChange={(e) =>
                        setRiskFlags((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, note: e.target.value } : item))
                        )
                      }
                      className="flex-1 min-w-[180px] rounded border border-surface-alt bg-white px-2.5 py-1 text-xs text-heading"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setRiskFlags((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-error hover:bg-error/10"
                    >
                      Dismiss
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* 4. Area & Pricing */}
        <Card className="space-y-4">
          <h2 className="font-display text-xl text-heading">4. Area &amp; Pricing (BDT ৳)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Total area (sq ft)"
              type="number"
              min="1"
              required
              value={totalArea}
              onChange={(e) => setTotalArea(e.target.value)}
              error={fieldErrors.totalArea}
            />
            <Input
              label="Available area (sq ft)"
              type="number"
              min="0"
              required
              value={availableArea}
              onChange={(e) => setAvailableArea(e.target.value)}
              error={fieldErrors.availableArea}
            />
            <Select
              label="Pricing unit"
              value={pricingUnit}
              onChange={(e) => setPricingUnit(e.target.value)}
              options={[
                { value: 'per_month', label: 'Per month' },
                { value: 'per_sqft', label: 'Per sq ft' },
                { value: 'per_shelf', label: 'Per shelf' },
                { value: 'per_day', label: 'Per day' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Rent (BDT ৳)"
              type="number"
              min="0"
              required
              placeholder="e.g. 7500"
              value={rent}
              onChange={(e) => setRent(e.target.value)}
              error={fieldErrors.rent}
            />
            <Input
              label="Security deposit (BDT ৳)"
              type="number"
              min="0"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
            />
            <Input
              label="Minimum duration (days)"
              type="number"
              min="1"
              value={minDurationDays}
              onChange={(e) => setMinDurationDays(e.target.value)}
            />
          </div>
        </Card>

        {/* 5. Goods Rules & House Rules */}
        <Card className="space-y-5">
          <h2 className="font-display text-xl text-heading">5. Goods &amp; House Rules</h2>

          {/* Allowed goods tag input */}
          <div className="space-y-2">
            <label htmlFor="allowed-tag-input" className="text-sm font-medium text-heading">
              Allowed goods
            </label>
            <div className="flex gap-2">
              <Input
                id="allowed-tag-input"
                placeholder="Type a category and press Add (e.g. Apparel)"
                value={allowedInput}
                onChange={(e) => setAllowedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addAllowedTag(allowedInput);
                  }
                }}
                wrapperClassName="flex-1"
              />
              <Button type="button" variant="secondary" onClick={() => addAllowedTag(allowedInput)}>
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_ALLOWED.map((s) => (
                <Button
                  key={s}
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => addAllowedTag(s)}
                  className="text-body hover:text-heading"
                >
                  + {s}
                </Button>
              ))}
            </div>
            {allowedGoods.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {allowedGoods.map((tag) => (
                  <Badge key={tag} variant="sage" className="py-1 pl-3 pr-1.5 gap-1">
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => setAllowedGoods((prev) => prev.filter((t) => t !== tag))}
                      aria-label={`Remove ${tag}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full text-sm leading-none text-heading/80 hover:bg-error/15 hover:text-error transition-colors"
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Prohibited goods tag input (mandatory items locked) */}
          <div className="space-y-2 border-t border-surface-alt pt-4">
            <label htmlFor="prohibited-tag-input" className="text-sm font-medium text-heading">
              Prohibited goods (core safety items cannot be removed)
            </label>
            <div className="flex gap-2">
              <Input
                id="prohibited-tag-input"
                placeholder="Add extra prohibited item if needed"
                value={prohibitedInput}
                onChange={(e) => setProhibitedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addProhibitedTag(prohibitedInput);
                  }
                }}
                wrapperClassName="flex-1"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => addProhibitedTag(prohibitedInput)}
              >
                Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {prohibitedGoods.map((tag) => {
                const locked = MANDATORY_PROHIBITED.some(
                  (m) => m.toLowerCase() === tag.toLowerCase()
                );
                return (
                  <Badge key={tag} variant="error" className="py-1 pl-3 pr-1.5 gap-1">
                    <span>{tag}</span>
                    {locked ? (
                      <span className="ml-1 text-xs opacity-80" title="Mandatory platform rule">
                        (Required)
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => removeProhibitedTag(tag)}
                        aria-label={`Remove ${tag}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-sm leading-none hover:bg-error/15 transition-colors"
                      >
                        ×
                      </button>
                    )}
                  </Badge>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 border-t border-surface-alt pt-4">
            <Input
              label="Access hours"
              placeholder="e.g. 9:00 AM – 8:00 PM daily"
              value={accessHours}
              onChange={(e) => setAccessHours(e.target.value)}
              wrapperClassName="max-w-md"
            />
            <div>
              <label className="inline-flex items-center gap-2.5 text-sm text-heading cursor-pointer">
                <input
                  type="checkbox"
                  checked={returnsFriendly}
                  onChange={(e) => setReturnsFriendly(e.target.checked)}
                  className="h-4 w-4 rounded accent-primary"
                />
                <span>Returns-friendly (willing to receive failed-delivery parcels)</span>
              </label>
            </div>
          </div>

          <Textarea
            label="House rules"
            placeholder="e.g. No overnight loading; lock gate after parcel handover..."
            value={houseRules}
            onChange={(e) => setHouseRules(e.target.value)}
            rows={3}
          />
        </Card>

        {/* 6. Landlord Consent & Submit */}
        <Card className="space-y-4">
          <label className="flex items-start gap-3 text-sm text-heading cursor-pointer">
            <input
              type="checkbox"
              checked={landlordConsent}
              onChange={(e) => setLandlordConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded accent-primary"
            />
            <span>
              I confirm that I am the property owner or have written landlord consent to rent this
              ground-floor space for commercial storage.
            </span>
          </label>
          {fieldErrors.landlordConsent && (
            <p className="text-xs text-error" role="alert">
              {fieldErrors.landlordConsent}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-surface-alt">
            <Button
              type="button"
              variant="ghost"
              loading={submitting}
              onClick={() => handleSave('draft')}
            >
              Save as Draft
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={submitting}
              onClick={() => handleSave('pending')}
            >
              Submit for Review
            </Button>
            <Button
              type="button"
              loading={submitting}
              onClick={() => handleSave('published')}
            >
              Publish Listing
            </Button>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
