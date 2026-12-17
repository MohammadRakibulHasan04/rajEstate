/* ------------------------------------------------------------------
   LISTING VALIDATION
   Format checks always run; completeness requirements only apply when
   the listing is being published.
------------------------------------------------------------------- */
import { Listing } from '../types/listing';
import { isValidEmail, isValidPhone } from './contact';
import { isImageUrl, isSafeHttpUrl, videoEmbedUrl } from './media';
import { isSafeLegacyMapInput } from './legacyMapEmbed';
import { isSectionSyncedWithProject, resolveSections } from './sections';
import { effectivePrice } from './significance';
import { isValidPropertyId } from './propertyId';
import { formatFacings, MAX_FACING_STRING_LENGTH, MAX_FACINGS, resolveFacings } from './facing';

export type ValidationIntent = 'draft' | 'publish';

export interface ValidationIssue {
  message: string;
  /** Editor section id to jump to. */
  target: string;
}

const SLUG_RE = /^[a-z0-9-]{1,80}$/;

/**
 * @param form       the listing exactly as edited
 * @param effective  the listing with project inheritance applied (unit pages)
 */
export function validateListing(form: Listing, effective: Listing, intent: ValidationIntent): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (target: string, message: string) => issues.push({ target, message });

  /* Identity */
  const usePriceTitle = form.titleMode === 'price';
  if (usePriceTitle) {
    if (form.title.trim().length > 160) add('header-title', 'Property name must be 160 characters or fewer.');
    const hasPrice = effectivePrice(effective).amount > 0 || Boolean(effective.price.label?.trim());
    if (!hasPrice) {
      add('header-title', 'Enter a price (or switch to Name as Title) so the property has a headline.');
    }
  } else {
    if (!form.title.trim()) add('header-title', 'Title is required.');
    else if (form.title.trim().length > 160) add('header-title', 'Title must be 160 characters or fewer.');
  }
  if (!SLUG_RE.test(form.slug)) add('basics', 'URL slug may only use lowercase letters, numbers and hyphens (max 80).');
  if (form.propertyId?.trim() && !isValidPropertyId(form.propertyId)) {
    add('basics', 'Property ID must be 3 letters followed by a number between 100000 and 900000 (e.g. JNP482915).');
  }
  if (form.ownerId && form.ownerId.trim().length > 128) {
    add('owner', 'Linked owner ID is invalid.');
  }
  if (form.summary.trim().length > 5000) {
    add('overview-description', 'Description must be 5,000 characters or fewer.');
  }

  /* Numbers */
  if (form.price.amount < 0) add('header-title', 'Price cannot be negative.');
  if (form.price.maxAmount !== undefined && form.price.maxAmount < 0) add('header-title', 'Max price cannot be negative.');
  if (form.price.maxAmount && form.price.amount > 0 && form.price.maxAmount < form.price.amount) {
    add('header-title', 'Max price must be greater than or equal to the minimum price.');
  }
  if (form.kind === 'single') {
    if (form.core.sizeSqft !== undefined && form.core.sizeSqft < 0) add('specs', 'Area (sq ft) cannot be negative.');
    if (form.core.beds !== undefined && form.core.beds < 0) add('specs', 'Bedrooms cannot be negative.');
    if (form.core.baths !== undefined && form.core.baths < 0) add('specs', 'Bathrooms cannot be negative.');
    if (form.core.balconies !== undefined && form.core.balconies < 0) add('specs', 'Balconies cannot be negative.');
    if (form.core.floor !== undefined && form.core.floor < 0) add('overview-details', 'Floor cannot be negative.');
    if (form.core.totalFloors !== undefined && form.core.totalFloors < 0) add('overview-details', 'Total floors cannot be negative.');
    if (form.core.parking !== undefined && form.core.parking < 0) add('overview-details', 'Car parking cannot be negative.');
    if (form.core.landKatha !== undefined && form.core.landKatha < 0) add('specs', 'Land area cannot be negative.');
  }
  if (form.core.floorSummary && form.core.floorSummary.trim().length > 40) {
    add('specs', 'Floor configuration must be 40 characters or fewer.');
  }
  const rawCoreFacingsCount = Array.isArray(form.core.facings) ? form.core.facings.length : resolveFacings(form.core).length;
  const rawCoreFacingLen = formatFacings(resolveFacings(form.core)).length;
  if (rawCoreFacingsCount > MAX_FACINGS || rawCoreFacingLen > MAX_FACING_STRING_LENGTH || (form.core.facing?.length ?? 0) > MAX_FACING_STRING_LENGTH) {
    add('overview-details', `Select at most ${MAX_FACINGS} facings.`);
  }
  if (form.kind === 'project') {
    const codes = form.units.map((u) => u.code.trim().toLowerCase()).filter(Boolean);
    if (new Set(codes).size !== codes.length) add('units', 'Unit codes must be unique.');
    if (form.units.some((u) => !u.code.trim())) add('units', 'Every unit needs a code (e.g. 7A).');
    if (
      form.units.some((u) => {
        const count = Array.isArray(u.facings) ? u.facings.length : resolveFacings(u).length;
        return count > MAX_FACINGS || (u.facing?.length ?? 0) > MAX_FACING_STRING_LENGTH;
      })
    ) {
      add('units', `Each unit may have at most ${MAX_FACINGS} facings.`);
    }
  }

  /* Contact formats */
  const c = form.contact;
  if (c.phone.trim() && !isValidPhone(c.phone)) add('contact', 'Phone number looks invalid. Use 10–15 digits, e.g. +880 1712-345678.');
  if (c.whatsapp?.trim() && !isValidPhone(c.whatsapp)) add('contact', 'WhatsApp number looks invalid.');
  if (c.email?.trim() && !isValidEmail(c.email)) add('contact', 'Email address looks invalid.');

  /* Links */
  if (form.media.hero.url.trim() && !isImageUrl(form.media.hero.url)) add('media', 'Cover photo must be an https:// link or a /path on this site.');
  if ((form.media.overviewVisuals ?? []).some((v) => v.url.trim() && !isImageUrl(v.url))) {
    add('overview-visuals', 'Every overview visual image must be a valid https:// link or a /path on this site.');
  }
  if (!isSectionSyncedWithProject(form, 'location')) {
    if (form.location.mapEmbedUrl?.trim() && !isSafeHttpUrl(form.location.mapEmbedUrl)) {
      add('section-location', 'Map embed must be a valid https:// link.');
    }
    if (form.location.mapFrom?.trim() && !isSafeLegacyMapInput(form.location.mapFrom)) {
      add('section-location', 'Property "From" map link is not a valid URL or location.');
    }
    if (form.location.mapTo?.trim() && !isSafeLegacyMapInput(form.location.mapTo)) {
      add('section-location', 'Destination "To" map link is not a valid URL or location.');
    }
    if (form.nearby.some((p) => p.mapUrl?.trim() && !isSafeLegacyMapInput(p.mapUrl))) {
      add('section-location', 'One or more nearby place map links are invalid.');
    }
  }
  if (form.media.videoUrl?.trim() && !videoEmbedUrl(form.media.videoUrl) && !isSafeHttpUrl(form.media.videoUrl)) {
    add('project-video', 'Project overview video link must be a valid URL or embed code.');
  }

  /* Custom sections */
  for (const s of resolveSections(form)) {
    if (s.type !== 'custom' || !s.enabled) continue;
    if (!s.title.trim()) add(`section-${s.id}`, 'Every custom section needs a heading.');
    if (s.imageUrl?.trim() && !isImageUrl(s.imageUrl)) add(`section-${s.id}`, 'Custom section image must be a valid link.');
  }

  if (intent === 'publish') {
    if (!effective.summary.trim()) add('overview-description', 'A description is required before publishing.');
    if (!effective.location.area.trim()) add('location', 'Area is required before publishing.');
    if (!effective.media.hero.url.trim()) add('media', 'A cover photo is required before publishing.');
    if (!effective.contact.phone.trim()) add('contact', 'A contact phone number is required before publishing.');
    if (form.kind === 'project' && form.units.length === 0) add('units', 'Add at least one unit before publishing a project.');
  }

  return issues;
}
