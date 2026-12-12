import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Eye,
  Image as ImageIcon,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { emptyOwner, Owner, OWNER_TYPE_LABELS, OwnerType } from '../../types/owner';
import {
  deleteOwner,
  generateOwnerSlug,
  isOwnerSlugTaken,
  saveOwner,
  suggestOwnerSlug,
  useOwnerById,
  useOwners,
  validateOwner,
} from '../../lib/owners';
import { useAllListings } from '../../lib/listings';
import { resolveOwnerListings } from '../../lib/hierarchy';
import { displayTitle, priceLabel } from '../../lib/significance';
import { isValidEmail, isValidPhone } from '../../lib/contact';
import { isImageUrl } from '../../lib/media';
import { sanitizeSlugInput, slugify } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { Link, navigate } from '../../lib/router';
import { OwnerAvatar } from '../../components/owner/OwnerAvatar';
import {
  EditorSection,
  Field,
  NumberInput,
  Segmented,
  TextArea,
  TextInput,
  Toggle,
} from '../../components/manage/fields';
import { errorText, useToasts } from '../../components/manage/feedback';

interface OwnerEditorProps {
  /** Undefined when creating a new owner. */
  id?: string;
}

export const OwnerEditor: React.FC<OwnerEditorProps> = ({ id }) => {
  const { user } = useAuth();
  const uid = user?.uid || '';
  const { push: toast, view: toastView } = useToasts();
  const { owner: existing, loading } = useOwnerById(id, true);
  const { error: ownersError } = useOwners(true);
  const { listings: allListings } = useAllListings(true);

  const [form, setForm] = useState<Owner>(() => emptyOwner(uid, 'company'));
  const [autoSlug, setAutoSlug] = useState(!id);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [coverError, setCoverError] = useState(false);

  const hasChangesRef = useRef(false);
  hasChangesRef.current = hasChanges;

  const loadedKey = useRef<string | null>(null);
  useEffect(() => {
    if (!existing) return;
    const key = `${existing.id}:${existing.updatedAt}`;
    if (loadedKey.current === key) return;
    if (loadedKey.current && hasChangesRef.current) return;
    loadedKey.current = key;
    setForm(existing);
    setAutoSlug(false);
  }, [existing]);

  useEffect(() => {
    setCoverError(false);
  }, [form.coverUrl]);

  useEffect(() => {
    if (!hasChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasChanges]);

  const linkedListings = useMemo(() => {
    const ownerId = form.id || id;
    if (!ownerId) return [];
    return resolveOwnerListings(allListings, ownerId);
  }, [allListings, form.id, id]);

  const directLinkedCount = useMemo(() => {
    const ownerId = form.id || id;
    if (!ownerId) return 0;
    return allListings.filter((l) => l.ownerId === ownerId).length;
  }, [allListings, form.id, id]);

  const patch = (p: Partial<Owner>) => {
    setHasChanges(true);
    setForm((prev) => {
      const next = { ...prev, ...p };
      if (p.name !== undefined && autoSlug) {
        const suggested = suggestOwnerSlug(p.name);
        if (suggested) next.slug = suggested;
      }
      return next;
    });
  };

  const issues = useMemo(() => (showIssues ? validateOwner(form) : []), [showIssues, form]);

  const scrollTo = (sectionId: string, focusId?: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focusId) {
      setTimeout(() => {
        const input = document.getElementById(focusId);
        if (input && 'focus' in input) (input as HTMLElement).focus({ preventScroll: true });
      }, 300);
    }
  };

  const handleSave = async () => {
    if (saving || deleting) return;
    const candidate: Owner = {
      ...form,
      slug: slugify(form.slug) || suggestOwnerSlug(form.name),
    };
    const found = validateOwner(candidate);
    setShowIssues(true);
    if (found.length > 0) {
      toast(`Please fix ${found.length} issue${found.length > 1 ? 's' : ''} before saving.`, 'error');
      scrollTo(found[0].target);
      return;
    }

    setSaving(true);
    try {
      const existingDocId = candidate.id && !candidate.id.startsWith('seed-') ? candidate.id : undefined;
      if (await isOwnerSlugTaken(candidate.slug, existingDocId)) {
        toast(`The URL "/owner/${candidate.slug}" is already used by another owner.`, 'error');
        scrollTo('owner-identity', 'owner-slug');
        return;
      }
      const docId = await saveOwner(candidate, uid || 'admin');
      setForm((prev) => ({ ...prev, id: docId, slug: candidate.slug }));
      setHasChanges(false);
      setShowIssues(false);
      toast(`Owner "${candidate.name}" saved.`, 'ok');
      if (!id || id.startsWith('seed-')) {
        navigate(`/manage/owners/edit/${docId}`, { replace: true });
      }
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (deleting || saving) return;
    const targetId = form.id || id;
    if (!targetId) {
      navigate('/manage?tab=owners', { replace: true });
      return;
    }
    setDeleting(true);
    try {
      await deleteOwner(targetId);
      hasChangesRef.current = false;
      setHasChanges(false);
      setShowDeleteModal(false);
      navigate('/manage?tab=owners', { replace: true });
    } catch (err) {
      toast(errorText(err), 'error');
      setDeleting(false);
    }
  };

  const confirmLeave = (e: React.MouseEvent) => {
    if (hasChanges && !window.confirm('You have unsaved changes. Leave without saving?')) {
      e.preventDefault();
    }
  };

  if (loading && id) {
    return (
      <div className="min-h-screen bg-[#ffffff] flex items-center justify-center p-6">
        <div className="skeleton w-64 h-10 rounded-lg" />
      </div>
    );
  }

  if (id && !existing && !loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 text-center p-6">
        <h1 className="font-display text-3xl">Owner not found</h1>
        <Link to="/manage?tab=owners" className="btn-gold">
          Back to Owners
        </Link>
      </div>
    );
  }

  const isCompany = form.type === 'company';
  const isPersisted = Boolean(form.id || id);
  const phoneErr = form.phone?.trim() && !isValidPhone(form.phone) ? 'Use 10–15 digits, e.g. +880 1712-345678.' : undefined;
  const waErr = form.whatsapp?.trim() && !isValidPhone(form.whatsapp) ? 'Use 10–15 digits.' : undefined;
  const emailErr = form.email?.trim() && !isValidEmail(form.email) ? 'Enter a valid email address.' : undefined;

  return (
    <div className="min-h-screen bg-[#ffffff] text-[#181512] pb-32">
      {toastView}

      {/* Top Sticky Bar */}
      <header className="sticky top-0 z-40 bg-[#ffffff]/92 backdrop-blur-xl border-b border-[#181512]/[0.08] px-6 md:px-12 py-4">
        <div className="max-w-[78rem] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              to="/manage?tab=owners"
              onClick={confirmLeave}
              className="p-2 rounded-full border border-[#181512]/15 hover:border-[#9A6B3B] text-[#3D362E] transition-colors"
              title="Back to Owners"
              aria-label="Back to Owners"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <OwnerAvatar owner={form} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="mono-label !text-[9.5px]">{isPersisted ? 'Edit Owner' : 'New Owner'}</span>
                <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase tracking-wider border border-[#9A6B3B]/35 bg-[#9A6B3B]/10 text-[#684724]">
                  {OWNER_TYPE_LABELS[form.type]}
                </span>
                {hasChanges && <span className="text-[10px] font-mono text-amber-700">Unsaved changes</span>}
              </div>
              <h1 className="font-display text-xl text-[#181512] truncate max-w-xs sm:max-w-md">
                {form.name.trim() || 'Untitled Owner'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPersisted && (
              <button
                type="button"
                disabled={saving || deleting}
                onClick={() => setShowDeleteModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-red-500/25 bg-red-500/[0.06] hover:bg-red-500/15 hover:border-red-500/45 text-red-700 text-[11px] font-mono uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}

            {form.id && form.slug && (
              <a
                href={`/owner/${form.slug}`}
                target="_blank"
                rel="noreferrer"
                className="btn-quiet"
                title="Open public Owner Details page"
              >
                <Eye className="w-3.5 h-3.5" /> View Page
              </a>
            )}

            <button
              id="owner-editor-save"
              type="button"
              disabled={saving || deleting}
              onClick={handleSave}
              className="btn-gold !py-2.5 !px-5"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Owner'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[78rem] mx-auto px-6 md:px-12 py-10 space-y-8">
        {ownersError && /permission|insufficient/i.test(ownersError) && (
          <div role="alert" className="rounded-2xl border border-amber-600/40 bg-amber-50 p-5 text-sm text-amber-950 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0" /> Firestore Rules Required for Owners
            </div>
            <p className="text-xs leading-relaxed text-amber-900/90">
              Firestore returned <strong>Missing or insufficient permissions</strong> for the <code>/owners</code> collection. Publish the updated <code>firestore.rules</code> in Firebase Console (<strong>Firestore Database → Rules → Publish</strong>) so you can create and edit owners.
            </p>
          </div>
        )}

        {issues.length > 0 && (
          <div role="alert" className="rounded-2xl border border-red-500/35 bg-red-50 p-5">
            <div className="flex items-center gap-2 text-sm font-medium text-red-800">
              <AlertTriangle className="w-4 h-4" /> {issues.length} issue{issues.length > 1 ? 's' : ''} to fix before saving
            </div>
            <ul className="mt-3 space-y-1.5">
              {issues.map((iss, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => scrollTo(iss.target)}
                    className="text-left text-[13px] text-red-800 underline-offset-2 hover:underline cursor-pointer"
                  >
                    {iss.message}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ── 01. OWNER IDENTITY ────────────────────────────────── */}
        <EditorSection
          id="owner-identity"
          index="01"
          title="Owner Identity"
          intro="Only Owner Type, Name, and Profile URL Slug are required. Every other field below is optional."
        >
          <Field label="Owner Type *">
            <Segmented<OwnerType>
              idPrefix="owner-type"
              value={form.type}
              onChange={(type) => patch({ type })}
              options={[
                {
                  value: 'company',
                  label: 'Real Estate Company',
                  hint: 'Developer, housing company, or real estate firm',
                },
                {
                  value: 'individual',
                  label: 'Individual',
                  hint: 'Private homeowner, landowner, or direct seller',
                },
              ]}
            />
          </Field>

          <div className="grid sm:grid-cols-2 gap-5">
            <Field label={isCompany ? 'Company Name *' : 'Full Name *'} htmlFor="owner-name">
              <TextInput
                id="owner-name"
                value={form.name}
                placeholder={isCompany ? 'e.g. Total Barakah Housing' : 'e.g. Mahmudul Hasan'}
                onChange={(name) => patch({ name })}
                maxLength={160}
                required
                aria-invalid={showIssues && !form.name.trim()}
              />
            </Field>

            <Field
              label="Profile URL Slug *"
              htmlFor="owner-slug"
              hint={`Owner details page: /owner/${form.slug || 'owner-slug'}`}
            >
              <div className="flex gap-3">
                <TextInput
                  id="owner-slug"
                  className="flex-1"
                  value={form.slug}
                  placeholder="total-barakah-housing"
                  onChange={(slug) => {
                    setAutoSlug(false);
                    patch({ slug: sanitizeSlugInput(slug) });
                  }}
                  maxLength={80}
                  required
                  aria-invalid={showIssues && !form.slug.trim()}
                />
                <button
                  type="button"
                  onClick={() => {
                    setAutoSlug(true);
                    patch({ slug: generateOwnerSlug(form.name) });
                  }}
                  className="btn-quiet !py-2.5 shrink-0"
                >
                  Generate
                </button>
              </div>
            </Field>
          </div>

          <div className="grid sm:grid-cols-2 gap-5">
            <Field
              label={isCompany ? 'Classification / Subtitle' : 'Role / Title'}
              htmlFor="owner-role"
              hint="Short badge shown beside the owner type."
            >
              <TextInput
                id="owner-role"
                value={form.roleLabel}
                placeholder={isCompany ? 'e.g. REHAB Member Developer' : 'e.g. Property Owner / Landowner'}
                onChange={(roleLabel) => patch({ roleLabel })}
                maxLength={80}
              />
            </Field>

            <Field label="Tagline" htmlFor="owner-tagline" hint="One-line highlight shown beneath the owner name.">
              <TextInput
                id="owner-tagline"
                value={form.tagline}
                placeholder={
                  isCompany
                    ? 'e.g. Thoughtful residential architecture in Dhaka since 2016'
                    : 'e.g. Direct seller in Bashundhara R/A'
                }
                onChange={(tagline) => patch({ tagline })}
                maxLength={200}
              />
            </Field>
          </div>

          <Toggle
            id="owner-verified"
            label="Verified Owner / Partner"
            hint="Shows a verified trust badge on listing cards, property pages, and the Owner Details page."
            checked={form.verified}
            onChange={(verified) => patch({ verified })}
          />
        </EditorSection>

        {/* ── 02. BRANDING & VISUALS ────────────────────────────── */}
        <EditorSection
          id="owner-branding"
          index="02"
          title="Logo & Cover Visuals"
          badge="Optional"
          intro="Company logos use aspect-safe framing so marks are never cropped; individual portraits frame cleanly as avatars."
        >
          <div className="grid sm:grid-cols-[auto_1fr] gap-6 items-start">
            <OwnerAvatar owner={form} size="lg" className="shadow-xs" />
            <Field
              label={isCompany ? 'Company Logo URL' : 'Profile Photo / Logo URL'}
              htmlFor="owner-logo"
              hint="Paste an https:// image link or /path from public/. Leave empty for an architectural monogram."
            >
              <TextInput
                id="owner-logo"
                value={form.logoUrl}
                placeholder="https://…/logo.png"
                onChange={(logoUrl) => patch({ logoUrl })}
              />
            </Field>
          </div>

          <div className="space-y-3 pt-4 border-t border-[#181512]/[0.08]">
            <Field
              label="Cover Banner Image URL (Optional)"
              htmlFor="owner-cover"
              hint="Displayed as the hero banner at the top of the Owner Details page. Leave empty for the default architectural drafting grid."
            >
              <TextInput
                id="owner-cover"
                value={form.coverUrl}
                placeholder="https://…/cover-architecture.jpg"
                onChange={(coverUrl) => patch({ coverUrl })}
              />
            </Field>

            {form.coverUrl?.trim() && (
              <div className="relative h-36 rounded-xl overflow-hidden border border-[#181512]/12 bg-[#FAF7F2]">
                {isImageUrl(form.coverUrl) && !coverError ? (
                  <img
                    src={form.coverUrl}
                    alt="Cover banner preview"
                    onError={() => setCoverError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center gap-2 text-xs font-mono text-red-700">
                    <ImageIcon className="w-4 h-4" /> Invalid banner image link
                  </div>
                )}
              </div>
            )}
          </div>
        </EditorSection>

        {/* ── 03. ABOUT & CREDENTIALS ───────────────────────────── */}
        <EditorSection
          id="owner-about"
          index="03"
          title="About & Credentials"
          badge="Optional"
          intro="Overview text, operating area, office address, and track record displayed on the Owner Details page."
        >
          <Field
            label={isCompany ? 'About Company (Bangla or English)' : 'About Owner (Bangla or English)'}
            htmlFor="owner-bio"
          >
            <TextArea
              id="owner-bio"
              rows={5}
              counter={3000}
              value={form.bio}
              placeholder={
                isCompany
                  ? 'কোম্পানির পরিচিতি, অভিজ্ঞতা ও উল্লেখযোগ্য প্রকল্পসমূহ সংক্ষেপে লিখুন…'
                  : 'মালিক সম্পর্কে সংক্ষিপ্ত বিবরণ লিখুন…'
              }
              onChange={(bio) => patch({ bio })}
            />
          </Field>

          <div className="grid sm:grid-cols-2 gap-5">
            <Field label="Operating Location / City" htmlFor="owner-location">
              <TextInput
                id="owner-location"
                value={form.location}
                placeholder="e.g. Bashundhara R/A, Dhaka"
                onChange={(location) => patch({ location })}
                maxLength={120}
              />
            </Field>
            <Field label={isCompany ? 'Head Office Address' : 'Address (Optional)'} htmlFor="owner-address">
              <TextInput
                id="owner-address"
                value={form.address}
                placeholder="House, road, block, city…"
                onChange={(address) => patch({ address })}
                maxLength={300}
              />
            </Field>
          </div>

          <div className="grid sm:grid-cols-3 gap-5">
            <Field label={isCompany ? 'Established Year' : 'Active Since (Year)'} htmlFor="owner-est">
              <NumberInput
                id="owner-est"
                min={1900}
                max={new Date().getFullYear() + 1}
                value={form.establishedYear}
                placeholder="e.g. 2016"
                onChange={(establishedYear) => patch({ establishedYear })}
              />
            </Field>
            <Field label="Completed Projects" htmlFor="owner-completed">
              <NumberInput
                id="owner-completed"
                min={0}
                max={10000}
                value={form.completedProjects}
                placeholder={isCompany ? 'e.g. 12' : 'Optional'}
                onChange={(completedProjects) => patch({ completedProjects })}
              />
            </Field>
            <Field
              label={isCompany ? 'REHAB / Registration No.' : 'Reference / ID (Optional)'}
              htmlFor="owner-reg"
            >
              <TextInput
                id="owner-reg"
                value={form.registrationNo}
                placeholder={isCompany ? 'e.g. REHAB-1482' : 'Optional'}
                onChange={(registrationNo) => patch({ registrationNo })}
                maxLength={120}
              />
            </Field>
          </div>
        </EditorSection>

        {/* ── 04. CONTACT & WEB CHANNELS ────────────────────────── */}
        <EditorSection
          id="owner-contact"
          index="04"
          title="Contact & Social Links"
          badge="Optional"
          intro="Optional direct contact channels shown on the Owner Details page. Leave blank to route inquiries through Jonopod Advisory."
        >
          <div className="grid sm:grid-cols-3 gap-5">
            <Field label="Phone" htmlFor="owner-phone" error={phoneErr}>
              <TextInput
                id="owner-phone"
                type="tel"
                inputMode="tel"
                value={form.phone}
                placeholder="+880 1XXX-XXXXXX"
                onChange={(phone) => patch({ phone })}
                aria-invalid={!!phoneErr}
                maxLength={30}
              />
            </Field>
            <Field label="WhatsApp" htmlFor="owner-whatsapp" error={waErr}>
              <TextInput
                id="owner-whatsapp"
                type="tel"
                inputMode="tel"
                value={form.whatsapp}
                placeholder="+880 1XXX-XXXXXX"
                onChange={(whatsapp) => patch({ whatsapp })}
                aria-invalid={!!waErr}
                maxLength={30}
              />
            </Field>
            <Field label="Email" htmlFor="owner-email" error={emailErr}>
              <TextInput
                id="owner-email"
                type="email"
                value={form.email}
                placeholder="contact@company.com"
                onChange={(email) => patch({ email })}
                aria-invalid={!!emailErr}
                maxLength={160}
              />
            </Field>
          </div>

          <div className="grid sm:grid-cols-3 gap-5">
            <Field label="Office Hours" htmlFor="owner-hours">
              <TextInput
                id="owner-hours"
                value={form.hours}
                placeholder="Sat–Thu, 10:00 AM – 7:00 PM"
                onChange={(hours) => patch({ hours })}
                maxLength={120}
              />
            </Field>
            <Field label="Website" htmlFor="owner-website">
              <TextInput
                id="owner-website"
                value={form.website}
                placeholder="https://company.com"
                onChange={(website) => patch({ website })}
                maxLength={500}
              />
            </Field>
            <Field label="Facebook Page / Profile" htmlFor="owner-facebook">
              <TextInput
                id="owner-facebook"
                value={form.facebook}
                placeholder="https://facebook.com/…"
                onChange={(facebook) => patch({ facebook })}
                maxLength={500}
              />
            </Field>
          </div>
        </EditorSection>

        {/* ── 05. LINKED PROPERTIES (existing owners) ───────────── */}
        {isPersisted && (
          <EditorSection
            id="owner-listings"
            index="05"
            title="Linked Properties"
            badge={`${linkedListings.length} ${linkedListings.length === 1 ? 'listing' : 'listings'}`}
            intro="Properties currently linked to this owner. Published properties appear automatically on the public Owner Details page."
            actions={
              <Link
                to={`/manage/new?owner=${form.id || id}`}
                onClick={confirmLeave}
                className="btn-quiet !py-2 !px-3.5 !text-[10.5px]"
              >
                <Plus className="w-3.5 h-3.5 text-[#9A6B3B]" /> Add Property
              </Link>
            }
          >
            {linkedListings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#181512]/15 bg-[#FAF7F2]/60 p-8 text-center space-y-3">
                <p className="text-sm text-[#6E6559]">
                  No properties are linked to this owner yet. Link this owner from any property&apos;s Basic Info section or create a new property now.
                </p>
                <Link
                  to={`/manage/new?owner=${form.id || id}`}
                  onClick={confirmLeave}
                  className="btn-gold !py-2.5 !px-5"
                >
                  <Plus className="w-3.5 h-3.5" /> Create Property for {form.name || 'This Owner'}
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {linkedListings.map((l) => (
                  <div
                    key={l.id}
                    className="rounded-xl border border-[#181512]/10 bg-[#FAF7F2]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#E6DFD3] shrink-0 border border-[#181512]/10">
                        {l.media.hero.url ? (
                          <img src={l.media.hero.url} alt={l.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#786F63]">
                            <Building2 className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-display text-lg text-[#181512] truncate">{displayTitle(l)}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-mono uppercase tracking-wider border ${
                              l.publish === 'published'
                                ? 'border-emerald-700/35 bg-emerald-600/10 text-emerald-800'
                                : l.publish === 'archived'
                                  ? 'border-[#181512]/20 bg-[#181512]/[0.06] text-[#5C5346]'
                                  : 'border-amber-700/35 bg-amber-500/10 text-amber-800'
                            }`}
                          >
                            {l.publish}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-[#6E6559] mt-0.5 flex items-center gap-2">
                          <span>{l.location.area || l.location.city}</span>
                          <span>·</span>
                          <span lang="bn" className="font-nakkhatra text-sm text-[#855B30]">
                            {priceLabel(l)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        to={`/manage/edit/${l.id}`}
                        onClick={confirmLeave}
                        className="btn-quiet !py-1.5 !px-3 !text-[10px]"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </Link>
                      <a
                        href={`/property/${l.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-quiet !py-1.5 !px-3 !text-[10px]"
                      >
                        <Eye className="w-3 h-3" /> View
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </EditorSection>
        )}

        {/* Bottom Save / Danger Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
          <Link to="/manage?tab=owners" onClick={confirmLeave} className="btn-ghost">
            Back to Owners
          </Link>
          <button
            type="button"
            disabled={saving || deleting}
            onClick={handleSave}
            className="btn-gold !py-3 !px-7"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Owner Profile'}
          </button>
        </div>
      </main>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 bg-[#181512]/45 backdrop-blur-md flex items-center justify-center p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-owner-modal-title"
        >
          <div className="panel panel-glass max-w-md w-full p-8 text-center space-y-6">
            <div className="w-12 h-12 rounded-full bg-red-500/12 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 id="delete-owner-modal-title" className="font-display text-2xl text-[#181512]">
                Delete Owner Profile?
              </h3>
              <p className="text-sm text-[#4A433B] mt-2">
                Are you sure you wish to permanently delete <strong className="text-[#181512]">&ldquo;{form.name}&rdquo;</strong>? This action cannot be undone.
              </p>
              {directLinkedCount > 0 && (
                <p className="text-xs font-mono text-amber-900 bg-amber-500/12 border border-amber-600/30 rounded-xl p-3 mt-3">
                  Note: {directLinkedCount} linked property {directLinkedCount === 1 ? 'listing' : 'listings'} will be safely unlinked (not deleted).
                </p>
              )}
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setShowDeleteModal(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="btn-danger btn-quiet !py-3 !px-6"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'Deleting…' : 'Delete permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
