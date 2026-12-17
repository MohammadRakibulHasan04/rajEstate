import { describe, expect, it } from 'vitest';
import {
  adminFromDoc,
  adminInitials,
  buildRootOwnerRecords,
  describeAdminUpdate,
  inferDisplayNameFromEmail,
  isRootAdminEmail,
  isSameAdminRecord,
  isValidAdminEmail,
  isValidAdminUid,
  normalizeAdminEmail,
  normalizePermissions,
  resolveEffectivePermissions,
  sortAdminRecords,
  summarizePermissionLabels,
  validateAdminInput,
} from '../admins';
import { parseRestAdminDoc } from '../../../api/_lib/verifyAdmin';
import { ALL_ADMIN_PERMISSIONS, NO_ADMIN_PERMISSIONS, type AdminFormInput, type AdminRecord } from '../../types/admin';

describe('admin identity & validation helpers', () => {
  it('normalizes and validates admin emails safely (blocking slashes and malformed addresses)', () => {
    expect(normalizeAdminEmail('  Sara.Rahman+Work@Gmail.COM  ')).toBe('sara.rahman+work@gmail.com');
    expect(isValidAdminEmail('sara.rahman+work@gmail.com')).toBe(true);
    expect(isValidAdminEmail('SARA@COMPANY.COM.BD')).toBe(true);

    // Must reject path separators, whitespace, missing TLDs, or empty strings
    expect(isValidAdminEmail('bad/email@gmail.com')).toBe(false);
    expect(isValidAdminEmail('not an email')).toBe(false);
    expect(isValidAdminEmail('user@localhost')).toBe(false);
    expect(isValidAdminEmail('')).toBe(false);
  });

  it('validates Firebase UIDs strictly', () => {
    expect(isValidAdminUid('xK9aP2mQ7bL4nR8vT1cZ')).toBe(true);
    expect(isValidAdminUid('user_123-abc')).toBe(true);
    expect(isValidAdminUid('short')).toBe(false);
    expect(isValidAdminUid('bad/uid/path')).toBe(false);
    expect(isValidAdminUid('has spaces 123')).toBe(false);
  });

  it('detects permanently protected root owner emails case-insensitively', () => {
    expect(isRootAdminEmail('business.rifat04@gmail.com')).toBe(true);
    expect(isRootAdminEmail('  BUSINESS.RIFAT04@GMAIL.COM ')).toBe(true);
    expect(isRootAdminEmail('other@gmail.com')).toBe(false);
  });

  it('infers readable display names and monogram initials from emails', () => {
    expect(inferDisplayNameFromEmail('sara.rahman04@gmail.com')).toBe('Sara Rahman');
    expect(adminInitials('Sara Rahman', 'sara@gmail.com')).toBe('SR');
    expect(adminInitials('', 'arif@gmail.com')).toBe('AR');
  });
});

describe('admin RBAC permissions & legacy compatibility', () => {
  it('always grants full permissions to super_admin and legacy docs without a permissions map', () => {
    expect(normalizePermissions('super_admin', { listings: false, owners: false, inquiries: false })).toEqual(
      ALL_ADMIN_PERMISSIONS
    );
    expect(normalizePermissions('admin', undefined)).toEqual(ALL_ADMIN_PERMISSIONS);
    expect(normalizePermissions('editor', null)).toEqual(ALL_ADMIN_PERMISSIONS);
  });

  it('fails closed for scoped permission maps and denies all modules when suspended', () => {
    const partial = normalizePermissions('editor', { listings: true });
    expect(partial).toEqual({ listings: true, owners: false, inquiries: false });

    const activeScoped = adminFromDoc('ops@jonopod.com', {
      email: 'ops@jonopod.com',
      role: 'editor',
      status: 'active',
      permissions: { listings: false, owners: true, inquiries: true },
    });
    expect(resolveEffectivePermissions(activeScoped, false)).toEqual({
      listings: false,
      owners: true,
      inquiries: true,
    });

    const suspendedAdmin = adminFromDoc('ops@jonopod.com', {
      email: 'ops@jonopod.com',
      role: 'super_admin',
      status: 'suspended',
      permissions: { listings: true, owners: true, inquiries: true },
    });
    expect(resolveEffectivePermissions(suspendedAdmin, false)).toEqual(NO_ADMIN_PERMISSIONS);
    expect(resolveEffectivePermissions(suspendedAdmin, true)).toEqual(ALL_ADMIN_PERMISSIONS);
  });

  it('parses legacy empty /admins/{uid} documents as active full operational admins (not super_admin)', () => {
    const legacy = adminFromDoc('uidLegacy123456', {});
    expect(legacy.idType).toBe('uid');
    expect(legacy.uid).toBe('uidLegacy123456');
    expect(legacy.role).toBe('admin');
    expect(legacy.status).toBe('active');
    expect(legacy.permissions).toEqual(ALL_ADMIN_PERMISSIONS);
  });

  it('matches Firestore REST admin parser identically in api/_lib/verifyAdmin.ts', () => {
    // Legacy empty REST document
    expect(parseRestAdminDoc({})).toEqual({
      active: true,
      role: 'admin',
      isSuperAdmin: false,
      permissions: ALL_ADMIN_PERMISSIONS,
    });

    // Active Super Admin
    expect(
      parseRestAdminDoc({
        fields: {
          role: { stringValue: 'super_admin' },
          status: { stringValue: 'active' },
          permissions: {
            mapValue: {
              fields: {
                listings: { booleanValue: false },
                owners: { booleanValue: false },
                inquiries: { booleanValue: false },
              },
            },
          },
        },
      })
    ).toEqual({
      active: true,
      role: 'super_admin',
      isSuperAdmin: true,
      permissions: ALL_ADMIN_PERMISSIONS,
    });

    // Active Scoped Admin (inquiries only -> must fail listings check)
    expect(
      parseRestAdminDoc({
        fields: {
          role: { stringValue: 'editor' },
          status: { stringValue: 'active' },
          permissions: {
            mapValue: {
              fields: {
                listings: { booleanValue: false },
                owners: { booleanValue: false },
                inquiries: { booleanValue: true },
              },
            },
          },
        },
      })
    ).toEqual({
      active: true,
      role: 'editor',
      isSuperAdmin: false,
      permissions: { listings: false, owners: false, inquiries: true },
    });

    // Suspended Admin -> completely denied
    expect(
      parseRestAdminDoc({
        fields: {
          role: { stringValue: 'super_admin' },
          status: { stringValue: 'suspended' },
        },
      })
    ).toEqual({
      active: false,
      role: 'super_admin',
      isSuperAdmin: false,
      permissions: NO_ADMIN_PERMISSIONS,
    });
  });
});

describe('admin form validation, sorting, identity matching, and audit summaries', () => {
  const existing: AdminRecord[] = [
    adminFromDoc('sara@gmail.com', {
      email: 'sara@gmail.com',
      uid: 'uidSara999',
      displayName: 'Sara Rahman',
      role: 'admin',
      status: 'active',
      permissions: { listings: true, owners: true, inquiries: true },
    }),
    adminFromDoc('legacyUid12345', {
      displayName: 'Karim Agent',
      role: 'editor',
      status: 'suspended',
      permissions: { listings: true, owners: false, inquiries: false },
    }),
  ];

  const baseForm: AdminFormInput = {
    idType: 'email',
    email: 'nadia@gmail.com',
    uid: '',
    displayName: 'Nadia Islam',
    role: 'editor',
    permissions: { listings: true, owners: true, inquiries: false },
    note: 'Content team',
  };

  it('accepts valid new grants and rejects duplicates, root owner, and empty permissions', () => {
    expect(validateAdminInput(baseForm, existing)).toBeNull();

    // Duplicate email
    expect(validateAdminInput({ ...baseForm, email: 'SARA@GMAIL.COM' }, existing)).toMatch(/already in the admin roster/i);

    // Duplicate linked UID
    expect(validateAdminInput({ ...baseForm, idType: 'uid', uid: 'uidSara999', email: '' }, existing)).toMatch(
      /already in the admin roster/i
    );

    // Root owner email protected
    expect(validateAdminInput({ ...baseForm, email: 'BUSINESS.RIFAT04@gmail.com' }, existing)).toMatch(
      /primary owner/i
    );

    // Zero module permissions rejected
    expect(
      validateAdminInput(
        { ...baseForm, role: 'editor', permissions: { listings: false, owners: false, inquiries: false } },
        existing
      )
    ).toMatch(/at least one module permission/i);

    // Super admin always passes even if form toggles weren't updated
    expect(
      validateAdminInput(
        { ...baseForm, role: 'super_admin', permissions: { listings: false, owners: false, inquiries: false } },
        existing
      )
    ).toBeNull();
  });

  it('sorts root owner first, active before suspended, and super_admin before admin before editor', () => {
    const roots = buildRootOwnerRecords(null);
    const superRec = adminFromDoc('director@gmail.com', {
      email: 'director@gmail.com',
      displayName: 'Zara Director',
      role: 'super_admin',
      status: 'active',
    });
    const sorted = sortAdminRecords([...existing, superRec, ...roots]);
    expect(sorted[0].isRootOwner).toBe(true);
    expect(sorted[1].id).toBe('director@gmail.com');
    expect(sorted[2].id).toBe('sara@gmail.com');
    expect(sorted[3].id).toBe('legacyUid12345'); // suspended goes last
  });

  it('matches current user to their own admin record by UID or email', () => {
    expect(isSameAdminRecord(existing[0], { uid: 'otherUid', email: 'SARA@GMAIL.COM' })).toBe(true);
    expect(isSameAdminRecord(existing[0], { uid: 'uidSara999', email: 'different@gmail.com' })).toBe(true);
    expect(isSameAdminRecord(existing[1], { uid: 'legacyUid12345', email: 'any@gmail.com' })).toBe(true);
    expect(isSameAdminRecord(existing[0], { uid: 'otherUid', email: 'other@gmail.com' })).toBe(false);
  });

  it('produces clear audit log change summaries and permission labels', () => {
    const updated: AdminRecord = {
      ...existing[0],
      role: 'super_admin',
      permissions: { ...ALL_ADMIN_PERMISSIONS },
      note: 'Promoted to lead',
    };
    const summary = describeAdminUpdate(existing[0], updated);
    expect(summary).toContain('Role changed from Admin to Super Admin');
    expect(summary).toContain('Internal note updated');

    expect(summarizePermissionLabels('super_admin', ALL_ADMIN_PERMISSIONS)).toEqual([
      'Listings & Maps',
      'Owners',
      'Inquiries',
      'Admin Management',
    ]);
  });
});
