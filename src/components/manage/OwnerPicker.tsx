import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  Building2,
  Eye,
  Plus,
  Unlink,
  UserRound,
  X,
} from 'lucide-react';
import { emptyOwner, Owner, OWNER_TYPE_LABELS, OwnerType } from '../../types/owner';
import {
  generateOwnerSlug,
  isOwnerSlugTaken,
  saveOwner,
  suggestOwnerSlug,
  validateOwner,
} from '../../lib/owners';
import { sanitizeSlugInput, slugify } from '../../lib/format';
import { Link } from '../../lib/router';
import { OwnerAvatar } from '../owner/OwnerAvatar';
import { Field, Segmented, TextArea, TextInput, Toggle } from './fields';
import { errorText } from './feedback';

interface OwnerPickerProps {
  /** Direct `ownerId` stored on the listing (empty/undefined means none or inherited). */
  value?: string;
  /** All available owners from `useOwners(true)`. */
  owners: Owner[];
  /** Inherited owner when this listing is a child apartment inside a project with an owner. */
  inheritedOwner?: Owner | null;
  /** Name of the parent project (for the inheritance notice). */
  inheritedFromTitle?: string;
  /** Current admin UID for creating a new owner inline. */
  uid: string;
  onChange: (ownerId: string | undefined) => void;
  onBeforeNavigate?: (e: React.MouseEvent) => void;
  onToast?: (text: string, tone?: 'ok' | 'error' | 'info') => void;
}

/**
 * Links a property listing to an Individual or Real Estate Company owner,
 * displays a live owner preview, and allows creating & linking a new owner
 * inline without leaving the Property Editor.
 */
export const OwnerPicker: React.FC<OwnerPickerProps> = ({
  value,
  owners,
  inheritedOwner,
  inheritedFromTitle,
  uid,
  onChange,
  onBeforeNavigate,
  onToast,
}) => {
  const [modalOpen, setModalOpen] = useState(false);

  const companies = useMemo(() => owners.filter((o) => o.type === 'company'), [owners]);
  const individuals = useMemo(() => owners.filter((o) => o.type === 'individual'), [owners]);

  const directOwner = useMemo(() => (value ? owners.find((o) => o.id === value) ?? null : null), [owners, value]);
  const effectiveOwner = directOwner ?? inheritedOwner ?? null;
  const isInheriting = !directOwner && Boolean(inheritedOwner);

  return (
    <div className="space-y-4">
      {isInheriting && inheritedOwner && inheritedFromTitle && (
        <div className="rounded-xl border border-[#9A6B3B]/30 bg-[#9A6B3B]/[0.05] px-4 py-3 text-[12.5px] text-[#4A433B]">
          Inheriting owner from <strong>{inheritedFromTitle}</strong> ({inheritedOwner.name}). Select a different owner below to override (e.g. an individual unit resale).
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <Field
          label="Linked Owner"
          htmlFor="listing-owner-select"
          className="flex-1"
          hint="Shown on the property listing card and right below the significance card on the Property Details page."
        >
          <select
            id="listing-owner-select"
            className="lux-select"
            value={value || ''}
            onChange={(e) => onChange(e.target.value || undefined)}
          >
            <option value="">
              {inheritedOwner ? `Inherit from project (${inheritedOwner.name})` : 'No owner linked'}
            </option>
            {companies.length > 0 && (
              <optgroup label="Real Estate Companies">
                {companies.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}{o.location ? ` · ${o.location}` : ''}
                  </option>
                ))}
              </optgroup>
            )}
            {individuals.length > 0 && (
              <optgroup label="Individuals">
                {individuals.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}{o.location ? ` · ${o.location}` : ''}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </Field>

        <button
          type="button"
          id="listing-owner-create-btn"
          onClick={() => setModalOpen(true)}
          className="btn-quiet !py-3 !px-4 shrink-0 sm:mb-7 justify-center"
        >
          <Plus className="w-3.5 h-3.5 text-[#9A6B3B]" /> New Owner
        </button>
      </div>

      {/* Live Preview of Linked / Inherited Owner */}
      {effectiveOwner && (
        <div className="rounded-xl border border-[#181512]/10 bg-[#FAF7F2]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <OwnerAvatar owner={effectiveOwner} size="sm" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-[#181512] truncate">{effectiveOwner.name}</span>
                {effectiveOwner.verified && (
                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-label="Verified" />
                )}
                <span className="px-2 py-0.5 rounded-full bg-white border border-[#181512]/10 text-[9.5px] font-mono uppercase tracking-wider text-[#6E6559]">
                  {OWNER_TYPE_LABELS[effectiveOwner.type]}
                </span>
                {isInheriting && (
                  <span className="px-2 py-0.5 rounded-full bg-[#9A6B3B]/10 border border-[#9A6B3B]/25 text-[9.5px] font-mono uppercase tracking-wider text-[#684724]">
                    Inherited
                  </span>
                )}
              </div>
              {(effectiveOwner.tagline || effectiveOwner.location || effectiveOwner.phone) && (
                <p className="text-xs text-[#6E6559] mt-0.5 truncate">
                  {[effectiveOwner.location, effectiveOwner.phone, effectiveOwner.tagline].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={`/owner/${effectiveOwner.slug}`}
              target="_blank"
              rel="noreferrer"
              className="btn-quiet !py-1.5 !px-3 !text-[10px]"
              title="Open public Owner Details page"
            >
              <Eye className="w-3 h-3" /> Profile
            </a>
            <Link
              to={`/manage/owners/edit/${effectiveOwner.id}`}
              onClick={onBeforeNavigate}
              className="btn-quiet !py-1.5 !px-3 !text-[10px]"
              title="Edit full owner details"
            >
              Edit <ArrowUpRight className="w-3 h-3" />
            </Link>
            {directOwner && (
              <button
                type="button"
                onClick={() => onChange(undefined)}
                className="p-1.5 rounded-lg border border-[#181512]/12 bg-white text-[#6E6559] hover:text-red-600 hover:border-red-500/40 transition-colors cursor-pointer"
                title="Unlink owner from this listing"
                aria-label="Unlink owner"
              >
                <Unlink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {modalOpen && (
        <QuickCreateOwnerModal
          uid={uid}
          onClose={() => setModalOpen(false)}
          onCreated={(created) => {
            onChange(created.id);
            setModalOpen(false);
            onToast?.(`Created and linked owner "${created.name}".`, 'ok');
          }}
        />
      )}
    </div>
  );
};

/* ── Inline Quick-Create Owner Modal ─────────────────────────────── */

const QuickCreateOwnerModal: React.FC<{
  uid: string;
  onClose: () => void;
  onCreated: (owner: Owner) => void;
}> = ({ uid, onClose, onCreated }) => {
  const [form, setForm] = useState<Owner>(() => emptyOwner(uid, 'company'));
  const [autoSlug, setAutoSlug] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (p: Partial<Owner>) => {
    setError(null);
    setForm((prev) => {
      const next = { ...prev, ...p };
      if (p.name !== undefined && autoSlug) {
        next.slug = suggestOwnerSlug(p.name);
      }
      return next;
    });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const candidate: Owner = {
      ...form,
      slug: slugify(form.slug) || suggestOwnerSlug(form.name),
    };
    const issues = validateOwner(candidate);
    if (issues.length > 0) {
      setError(issues[0].message);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      let finalSlug = candidate.slug;
      let suffix = 2;
      while (await isOwnerSlugTaken(finalSlug)) {
        finalSlug = `${candidate.slug.slice(0, 74)}-${suffix++}`;
      }
      const docId = await saveOwner({ ...candidate, slug: finalSlug }, uid || 'admin');
      onCreated({ ...candidate, id: docId, slug: finalSlug });
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-[#181512]/50 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-owner-title"
    >
      <div className="panel panel-glass max-w-xl w-full p-6 sm:p-8 my-auto max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#181512]/[0.08]">
          <div>
            <span className="mono-label text-[#9A6B3B]">Quick Create &amp; Link</span>
            <h3 id="quick-owner-title" className="font-display text-2xl sm:text-3xl text-[#181512] mt-1">
              Add Property Owner
            </h3>
            <p className="text-xs text-[#6E6559] mt-1">
              Only Owner Type, Name, and URL Slug are required. Everything else is optional.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full border border-[#181512]/12 bg-white text-[#5C5346] hover:text-[#181512] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="mt-6 space-y-5">
          {error && (
            <div role="alert" className="rounded-xl border border-red-500/35 bg-red-50 px-4 py-3 text-xs text-red-800">
              {error}
            </div>
          )}

          <Field label="Owner Type *">
            <Segmented<OwnerType>
              idPrefix="quick-owner-type"
              value={form.type}
              onChange={(type) => patch({ type })}
              options={[
                { value: 'company', label: 'Real Estate Company', hint: 'Developer, builder or agency' },
                { value: 'individual', label: 'Individual', hint: 'Private homeowner or landowner' },
              ]}
            />
          </Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={form.type === 'company' ? 'Company Name *' : 'Owner Name *'} htmlFor="quick-owner-name">
              <TextInput
                id="quick-owner-name"
                value={form.name}
                placeholder={form.type === 'company' ? 'e.g. Total Barakah Housing' : 'e.g. Mahmudul Hasan'}
                onChange={(name) => patch({ name })}
                maxLength={160}
                required
              />
            </Field>
            <Field label="URL Slug *" htmlFor="quick-owner-slug" hint={`/owner/${form.slug || 'slug'}`}>
              <div className="flex gap-2">
                <TextInput
                  id="quick-owner-slug"
                  className="flex-1"
                  value={form.slug}
                  placeholder="total-barakah-housing"
                  onChange={(slug) => {
                    setAutoSlug(false);
                    patch({ slug: sanitizeSlugInput(slug) });
                  }}
                  maxLength={80}
                  required
                />
                <button
                  type="button"
                  onClick={() => {
                    setAutoSlug(true);
                    patch({ slug: generateOwnerSlug(form.name) });
                  }}
                  className="btn-quiet !py-2 !px-3 !text-[10px] shrink-0"
                >
                  Auto
                </button>
              </div>
            </Field>
          </div>

          <div className="flex items-center gap-4">
            <OwnerAvatar owner={form} size="md" />
            <Field
              label={form.type === 'company' ? 'Company Logo URL' : 'Portrait / Logo URL'}
              htmlFor="quick-owner-logo"
              className="flex-1"
              hint="Optional https:// link or /path."
            >
              <TextInput
                id="quick-owner-logo"
                value={form.logoUrl}
                placeholder="https://…/logo.png"
                onChange={(logoUrl) => patch({ logoUrl })}
              />
            </Field>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Location / Base" htmlFor="quick-owner-location">
              <TextInput
                id="quick-owner-location"
                value={form.location}
                placeholder="e.g. Banani, Dhaka"
                onChange={(location) => patch({ location })}
                maxLength={120}
              />
            </Field>
            <Field label="Phone" htmlFor="quick-owner-phone">
              <TextInput
                id="quick-owner-phone"
                type="tel"
                value={form.phone}
                placeholder="+880 1XXX-XXXXXX"
                onChange={(phone) => patch({ phone })}
                maxLength={30}
              />
            </Field>
          </div>

          <Field label="Tagline (Optional)" htmlFor="quick-owner-tagline">
            <TextInput
              id="quick-owner-tagline"
              value={form.tagline}
              placeholder={
                form.type === 'company'
                  ? 'e.g. Luxury residential developer in Dhaka since 2014'
                  : 'e.g. Verified private property owner'
              }
              onChange={(tagline) => patch({ tagline })}
              maxLength={200}
            />
          </Field>

          <Field label="Short Bio / About (Optional)" htmlFor="quick-owner-bio">
            <TextArea
              id="quick-owner-bio"
              rows={3}
              value={form.bio}
              placeholder="Write a brief introduction in Bangla or English…"
              onChange={(bio) => patch({ bio })}
            />
          </Field>

          <Toggle
            id="quick-owner-verified"
            label="Verified Owner / Partner"
            hint="Displays a verified badge on listing cards and the Owner Details page."
            checked={form.verified}
            onChange={(verified) => patch({ verified })}
          />

          <div className="pt-4 border-t border-[#181512]/[0.08] flex items-center justify-end gap-3">
            <button type="button" onClick={onClose} disabled={saving} className="btn-ghost !py-2.5 !px-5">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-gold !py-2.5 !px-6">
              {form.type === 'company' ? <Building2 className="w-3.5 h-3.5" /> : <UserRound className="w-3.5 h-3.5" />}
              <span>{saving ? 'Creating…' : 'Create & Link Owner'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
