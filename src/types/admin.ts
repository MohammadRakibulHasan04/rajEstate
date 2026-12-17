/* ------------------------------------------------------------------
   ADMIN ACCESS & ROLE-BASED ACCESS CONTROL (RBAC) MODEL
   Mirrors `isRootOwner()`, `isSuperAdmin()`, `isAdmin()`, and
   `hasPermission()` in firestore.rules and api/_lib/verifyAdmin.ts.
------------------------------------------------------------------- */

/**
 * Permanently protected root owner email(s).
 * Must stay synchronized with `isRootOwner()` in firestore.rules
 * and `ROOT_ADMIN_EMAILS` in api/_lib/verifyAdmin.ts.
 */
export const ROOT_ADMIN_EMAILS = ['business.rifat04@gmail.com'] as const;

export type AdminRole = 'super_admin' | 'admin' | 'editor';
export type AdminStatus = 'active' | 'suspended';
export type AdminPermissionKey = 'listings' | 'owners' | 'inquiries';
export type AdminIdentityMode = 'email' | 'uid';

export interface AdminPermissions {
  /** Create, edit, publish, archive, delete listings and GIS maps. */
  listings: boolean;
  /** Create, edit, and delete owner / developer profiles. */
  owners: boolean;
  /** Read, update status, and delete client inquiries. */
  inquiries: boolean;
}

export const ALL_ADMIN_PERMISSIONS: Readonly<AdminPermissions> = Object.freeze({
  listings: true,
  owners: true,
  inquiries: true,
});

export const NO_ADMIN_PERMISSIONS: Readonly<AdminPermissions> = Object.freeze({
  listings: false,
  owners: false,
  inquiries: false,
});

export interface AdminRoleMeta {
  label: string;
  shortLabel: string;
  description: string;
  defaultPermissions: AdminPermissions;
  locksPermissions: boolean;
}

export const ADMIN_ROLE_META: Record<AdminRole, AdminRoleMeta> = {
  super_admin: {
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Full console authority including granting, editing, suspending, and revoking admin access.',
    defaultPermissions: { listings: true, owners: true, inquiries: true },
    locksPermissions: true,
  },
  admin: {
    label: 'Admin',
    shortLabel: 'Admin',
    description: 'Full operational access across residences, GIS maps, owner profiles, and client inquiries.',
    defaultPermissions: { listings: true, owners: true, inquiries: true },
    locksPermissions: false,
  },
  editor: {
    label: 'Scoped Admin',
    shortLabel: 'Scoped',
    description: 'Tailored module permissions for specific roles such as listing curation or inquiry desk.',
    defaultPermissions: { listings: true, owners: true, inquiries: false },
    locksPermissions: false,
  },
};

export interface AdminPermissionMeta {
  key: AdminPermissionKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const ADMIN_PERMISSION_LIST: readonly AdminPermissionMeta[] = [
  {
    key: 'listings',
    label: 'Residences & GIS Maps',
    shortLabel: 'Listings & Maps',
    description: 'Create, edit, publish, duplicate, archive, and delete listings and interactive maps.',
  },
  {
    key: 'owners',
    label: 'Owners & Developers',
    shortLabel: 'Owners',
    description: 'Create, edit, verify, and delete homeowner and real estate company profiles.',
  },
  {
    key: 'inquiries',
    label: 'Client Inquiries',
    shortLabel: 'Inquiries',
    description: 'View buyer/seller leads, update consultation statuses, and remove closed inquiries.',
  },
];

export interface AdminRecord {
  /** Firestore document ID: normalized lowercase email (recommended) or Firebase UID (legacy). */
  id: string;
  /** Whether this document is keyed by email or legacy Firebase UID. */
  idType: AdminIdentityMode;
  /** Lowercase email address (may be empty for legacy UID-only docs). */
  email: string;
  /** Linked Firebase Auth UID (populated automatically on sign-in or from /users). */
  uid?: string;
  /** Human-readable display name. */
  displayName: string;
  /** Optional Google avatar URL. */
  photoURL?: string;
  role: AdminRole;
  status: AdminStatus;
  permissions: AdminPermissions;
  /** Optional internal note (e.g. team role, department, or scope context). */
  note?: string;
  grantedBy: string;
  grantedByEmail: string;
  grantedAt: string;
  updatedAt: string;
  updatedBy: string;
  updatedByEmail?: string;
  lastSignInAt?: string;
  /** Synthetic UI marker for permanently protected root owner account(s). */
  isRootOwner?: boolean;
}

export interface DirectoryUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type AdminAuditAction = 'grant' | 'update' | 'suspend' | 'reactivate' | 'revoke';

export interface AdminAuditLog {
  id: string;
  action: AdminAuditAction;
  targetId: string;
  targetEmail: string;
  targetName: string;
  actorUid: string;
  actorEmail: string;
  summary: string;
  role?: AdminRole;
  previousRole?: AdminRole;
  status?: AdminStatus;
  permissions?: AdminPermissions;
  createdAt: string;
}

export interface AdminActor {
  uid: string;
  email: string;
}

export interface AdminFormInput {
  idType: AdminIdentityMode;
  email: string;
  uid: string;
  displayName: string;
  photoURL?: string;
  role: AdminRole;
  permissions: AdminPermissions;
  note: string;
}
