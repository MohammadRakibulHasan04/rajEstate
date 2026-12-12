/* ------------------------------------------------------------------
   OWNER MODEL
   Represents the property owner / developer linked to one or more
   listings. Can be an individual homeowner/seller or a real estate
   company/developer.
------------------------------------------------------------------- */

export type OwnerType = 'individual' | 'company';

export interface Owner {
  id: string;
  /** Unique URL slug for /owner/:slug */
  slug: string;
  /** Whether the owner is an individual or a real estate company. */
  type: OwnerType;
  /** Person's full name or company name. */
  name: string;
  /** Optional short subtitle or tagline (e.g. "Boutique Residential Developer"). */
  tagline?: string;
  /** Optional role / classification label (e.g. "REHAB Member Developer", "Landowner"). */
  roleLabel?: string;
  /** Logo URL (company) or portrait/avatar URL (individual). Accepts https:// or /path. */
  logoUrl?: string;
  /** Optional cover / banner image URL shown at the top of the Owner Details page. */
  coverUrl?: string;
  /** Bio or company overview (English or Bangla). */
  bio?: string;
  /** Verified badge displayed on cards, property details, and owner profile. */
  verified: boolean;

  /* ── Contact & Web ── */
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  facebook?: string;
  hours?: string;

  /* ── Location & Credentials ── */
  /** Operating city or primary area (e.g. "Dhaka", "Bashundhara R/A, Dhaka"). */
  location?: string;
  /** Full office or mailing address. */
  address?: string;
  /** Year founded (mainly for real estate companies). */
  establishedYear?: number;
  /** Registration, REHAB membership, or trade license number. */
  registrationNo?: string;
  /** Optional count of completed/handed-over projects (for companies). */
  completedProjects?: number;

  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export const OWNER_TYPE_LABELS: Record<OwnerType, string> = {
  individual: 'Individual',
  company: 'Real Estate Company',
};

export const OWNER_TYPE_SHORT_LABELS: Record<OwnerType, string> = {
  individual: 'Individual',
  company: 'Company',
};

export function emptyOwner(uid = '', type: OwnerType = 'company'): Owner {
  const now = new Date().toISOString();
  return {
    id: '',
    slug: '',
    type,
    name: '',
    verified: false,
    createdAt: now,
    updatedAt: now,
    createdBy: uid,
  };
}
