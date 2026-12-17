/* ------------------------------------------------------------------
   ADMIN ACCESS MANAGEMENT DATA LAYER
   Firestore collections:
   - /admins/{adminId}         (email-keyed lowercase or legacy UID)
   - /adminAuditLogs/{logId}   (append-only immutable audit log)
   - /users/{uid}              (signed-in Google user directory)
------------------------------------------------------------------- */
import { useEffect, useState } from 'react';
import { handleFirestoreError, lazySubscribe, loadFirebase, OperationType } from './firebase';
import {
  ADMIN_PERMISSION_LIST,
  ADMIN_ROLE_META,
  AdminActor,
  AdminAuditAction,
  AdminAuditLog,
  AdminFormInput,
  AdminPermissionKey,
  AdminPermissions,
  AdminRecord,
  AdminRole,
  AdminStatus,
  ALL_ADMIN_PERMISSIONS,
  DirectoryUser,
  NO_ADMIN_PERMISSIONS,
  ROOT_ADMIN_EMAILS,
} from '../types/admin';

const ADMINS_COL = 'admins';
const AUDIT_COL = 'adminAuditLogs';
const USERS_COL = 'users';

const EMAIL_ID_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const UID_ID_RE = /^[a-zA-Z0-9_-]{6,128}$/;

const ROOT_EMAIL_SET = new Set<string>(ROOT_ADMIN_EMAILS.map((e) => e.toLowerCase()));

/** Firestore rejects `undefined`; JSON round-trip strips undefined keys cleanly. */
function cleanPayload<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function optStr(v: unknown, maxLen?: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim();
  if (!trimmed) return undefined;
  return maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

/* ── Pure Validation & Normalization Helpers ───────────────────── */

export function normalizeAdminEmail(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

export function isValidAdminEmail(raw?: string | null): boolean {
  const email = normalizeAdminEmail(raw);
  return email.length > 0 && email.length <= 256 && EMAIL_ID_RE.test(email);
}

export function isValidAdminUid(raw?: string | null): boolean {
  const uid = (raw || '').trim();
  return UID_ID_RE.test(uid);
}

export function isRootAdminEmail(email?: string | null): boolean {
  const normalized = normalizeAdminEmail(email);
  return Boolean(normalized && ROOT_EMAIL_SET.has(normalized));
}

export function isEmailDocId(id: string): boolean {
  return isValidAdminEmail(id);
}

export function inferDisplayNameFromEmail(email: string): string {
  const local = normalizeAdminEmail(email).split('@')[0] || '';
  if (!local) return 'Studio Admin';
  const words = local
    .replace(/[._+-]+/g, ' ')
    .replace(/\d+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return local.slice(0, 64);
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 128);
}

export function adminInitials(name?: string, email?: string): string {
  const source = (name || '').trim() || (email || '').split('@')[0] || 'AD';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function normalizeRole(raw: unknown): AdminRole {
  if (raw === 'super_admin' || raw === 'admin' || raw === 'editor') return raw;
  return 'admin';
}

export function normalizeStatus(raw: unknown): AdminStatus {
  return raw === 'suspended' ? 'suspended' : 'active';
}

/**
 * Normalizes permissions to match `hasPermission()` in firestore.rules:
 * - `super_admin` always receives all module permissions.
 * - Legacy admin docs without a `permissions` map default to all `true`.
 * - Docs with a `permissions` map are fail-closed per module key.
 */
export function normalizePermissions(
  role: AdminRole,
  raw?: Partial<Record<AdminPermissionKey, unknown>> | null
): AdminPermissions {
  if (role === 'super_admin') {
    return { ...ALL_ADMIN_PERMISSIONS };
  }
  if (!raw || typeof raw !== 'object') {
    return { ...ALL_ADMIN_PERMISSIONS };
  }
  return {
    listings: raw.listings === true,
    owners: raw.owners === true,
    inquiries: raw.inquiries === true,
  };
}

export function hasAnyPermission(permissions: AdminPermissions): boolean {
  return permissions.listings || permissions.owners || permissions.inquiries;
}

export function permissionsEqual(a: AdminPermissions, b: AdminPermissions): boolean {
  return a.listings === b.listings && a.owners === b.owners && a.inquiries === b.inquiries;
}

export function resolveEffectivePermissions(
  record: Pick<AdminRecord, 'role' | 'status' | 'permissions'> | null,
  isRootOwner: boolean
): AdminPermissions {
  if (isRootOwner) return { ...ALL_ADMIN_PERMISSIONS };
  if (!record || record.status !== 'active') return { ...NO_ADMIN_PERMISSIONS };
  return normalizePermissions(record.role, record.permissions);
}

export function summarizePermissionLabels(role: AdminRole, permissions: AdminPermissions): string[] {
  const effective = normalizePermissions(role, permissions);
  const labels = ADMIN_PERMISSION_LIST.filter((p) => effective[p.key]).map((p) => p.shortLabel);
  if (role === 'super_admin') {
    labels.push('Admin Management');
  }
  return labels;
}

export function adminFromDoc(id: string, data: Record<string, unknown>): AdminRecord {
  const idType = isEmailDocId(id) ? 'email' : 'uid';
  const email = idType === 'email' ? normalizeAdminEmail(id) : normalizeAdminEmail(optStr(data.email, 256));
  const uid = optStr(data.uid, 128) || (idType === 'uid' ? id : undefined);
  const role = normalizeRole(data.role);
  const status = normalizeStatus(data.status);
  const rawPerms =
    data.permissions && typeof data.permissions === 'object'
      ? (data.permissions as Partial<Record<AdminPermissionKey, unknown>>)
      : undefined;
  const permissions = normalizePermissions(role, rawPerms);

  const displayName =
    optStr(data.displayName, 128) ||
    (email ? inferDisplayNameFromEmail(email) : `Admin (${id.slice(0, 8)}…)`);

  const photoURL = optStr(data.photoURL, 500);
  const note = optStr(data.note, 300);
  const updatedByEmail = optStr(data.updatedByEmail, 256);
  const lastSignInAt = optStr(data.lastSignInAt, 40);

  return {
    id,
    idType,
    email,
    ...(uid ? { uid } : {}),
    displayName,
    ...(photoURL ? { photoURL } : {}),
    role,
    status,
    permissions,
    ...(note ? { note } : {}),
    grantedBy: optStr(data.grantedBy, 128) || '',
    grantedByEmail: optStr(data.grantedByEmail, 256) || '',
    grantedAt: optStr(data.grantedAt, 40) || '',
    updatedAt: optStr(data.updatedAt, 40) || '',
    updatedBy: optStr(data.updatedBy, 128) || '',
    ...(updatedByEmail ? { updatedByEmail } : {}),
    ...(lastSignInAt ? { lastSignInAt } : {}),
  };
}

export function buildRootOwnerRecords(
  currentUser?: { uid: string; email?: string | null; displayName?: string | null; photoURL?: string | null } | null,
  usersByEmail?: Map<string, DirectoryUser>
): AdminRecord[] {
  return ROOT_ADMIN_EMAILS.map((rawEmail) => {
    const email = normalizeAdminEmail(rawEmail);
    const isCurrent = normalizeAdminEmail(currentUser?.email) === email;
    const dirMatch = usersByEmail?.get(email);
    const displayName =
      (isCurrent && currentUser?.displayName?.trim()) ||
      dirMatch?.displayName ||
      'Primary Owner';
    const photoURL = (isCurrent && currentUser?.photoURL) || dirMatch?.photoURL;
    const uid = (isCurrent && currentUser?.uid) || dirMatch?.uid;
    const lastSignInAt = dirMatch?.updatedAt;

    return {
      id: email,
      idType: 'email',
      email,
      ...(uid ? { uid } : {}),
      displayName,
      ...(photoURL ? { photoURL } : {}),
      role: 'super_admin',
      status: 'active',
      permissions: { ...ALL_ADMIN_PERMISSIONS },
      note: 'Permanently protected root owner account',
      grantedBy: 'system',
      grantedByEmail: 'system',
      grantedAt: '',
      updatedAt: '',
      updatedBy: 'system',
      ...(lastSignInAt ? { lastSignInAt } : {}),
      isRootOwner: true,
    };
  });
}

export function isSameAdminRecord(
  record: Pick<AdminRecord, 'id' | 'email' | 'uid'>,
  user?: { uid?: string | null; email?: string | null } | null
): boolean {
  if (!user) return false;
  const userEmail = normalizeAdminEmail(user.email);
  const userUid = (user.uid || '').trim();
  if (userUid && (record.id === userUid || record.uid === userUid)) return true;
  if (userEmail && (record.id === userEmail || normalizeAdminEmail(record.email) === userEmail)) return true;
  return false;
}

export function sortAdminRecords(records: AdminRecord[]): AdminRecord[] {
  const roleWeight: Record<AdminRole, number> = {
    super_admin: 0,
    admin: 1,
    editor: 2,
  };
  return [...records].sort((a, b) => {
    if (Boolean(a.isRootOwner) !== Boolean(b.isRootOwner)) return a.isRootOwner ? -1 : 1;
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    if (roleWeight[a.role] !== roleWeight[b.role]) return roleWeight[a.role] - roleWeight[b.role];
    return a.displayName.localeCompare(b.displayName);
  });
}

/**
 * Validates form input for granting or editing admin access.
 * Returns a human-readable error message, or `null` when valid.
 */
export function validateAdminInput(
  input: AdminFormInput,
  existingAdmins: AdminRecord[],
  editingId?: string
): string | null {
  const email = normalizeAdminEmail(input.email);
  const uid = input.uid.trim();
  const displayName = input.displayName.trim();
  const note = input.note.trim();

  if (editingId) {
    if (isRootAdminEmail(editingId)) {
      return 'The primary owner account is permanently protected and cannot be modified.';
    }
    if (email && isRootAdminEmail(email)) {
      return 'This email belongs to the permanently protected primary owner.';
    }
    if (email && !isValidAdminEmail(email)) {
      return 'Please enter a valid Google email address.';
    }
    if (email) {
      const collision = existingAdmins.find(
        (a) => a.id !== editingId && (a.id === email || normalizeAdminEmail(a.email) === email)
      );
      if (collision) {
        return `Another admin entry (${collision.displayName}) already uses ${email}.`;
      }
    }
  } else {
    if (input.idType === 'email') {
      if (!email) return 'Google email address is required.';
      if (!isValidAdminEmail(email)) return 'Please enter a valid email address (e.g. name@gmail.com).';
      if (isRootAdminEmail(email)) {
        return `${email} is already the permanently protected primary owner.`;
      }
      const dup = existingAdmins.find(
        (a) =>
          a.id === email ||
          normalizeAdminEmail(a.email) === email ||
          (uid && (a.id === uid || a.uid === uid))
      );
      if (dup) {
        return `${dup.displayName} (${dup.email || dup.id}) is already in the admin roster. Edit their existing entry instead.`;
      }
    } else {
      if (!uid) return 'Firebase UID is required.';
      if (!isValidAdminUid(uid)) {
        return 'Firebase UID must be 6–128 alphanumeric, underscore, or hyphen characters.';
      }
      if (email && !isValidAdminEmail(email)) {
        return 'Optional email address looks invalid.';
      }
      if (email && isRootAdminEmail(email)) {
        return `${email} is already the permanently protected primary owner.`;
      }
      const dup = existingAdmins.find(
        (a) =>
          a.id === uid ||
          a.uid === uid ||
          (email && (a.id === email || normalizeAdminEmail(a.email) === email))
      );
      if (dup) {
        return `${dup.displayName} is already in the admin roster. Edit their existing entry instead.`;
      }
    }
  }

  if (displayName.length > 128) {
    return 'Display name must be 128 characters or fewer.';
  }
  if (note.length > 300) {
    return 'Internal note must be 300 characters or fewer.';
  }

  const effectivePerms = normalizePermissions(input.role, input.permissions);
  if (!hasAnyPermission(effectivePerms)) {
    return 'Enable at least one module permission (Listings, Owners, or Inquiries).';
  }

  return null;
}

export function describeAdminUpdate(prev: AdminRecord, next: AdminRecord): string {
  const changes: string[] = [];
  if (prev.role !== next.role) {
    changes.push(`Role changed from ${ADMIN_ROLE_META[prev.role].label} to ${ADMIN_ROLE_META[next.role].label}`);
  }
  if (!permissionsEqual(prev.permissions, next.permissions)) {
    const enabled = summarizePermissionLabels(next.role, next.permissions);
    changes.push(`Modules updated to: ${enabled.join(', ')}`);
  }
  if (prev.displayName !== next.displayName) {
    changes.push(`Name updated to "${next.displayName}"`);
  }
  if ((prev.note || '') !== (next.note || '')) {
    changes.push(next.note ? 'Internal note updated' : 'Internal note cleared');
  }
  if (changes.length === 0) {
    return `Updated admin record for ${next.email || next.displayName}`;
  }
  return changes.join(' · ').slice(0, 320);
}

/* ── Firestore Payload Builders ────────────────────────────────── */

function buildAdminDocPayload(params: {
  id: string;
  email: string;
  uid?: string;
  displayName: string;
  photoURL?: string;
  role: AdminRole;
  status: AdminStatus;
  permissions: AdminPermissions;
  note?: string;
  grantedBy: string;
  grantedByEmail: string;
  grantedAt: string;
  updatedAt: string;
  updatedBy: string;
  updatedByEmail: string;
  lastSignInAt?: string;
}): Record<string, unknown> {
  const effectivePermissions = normalizePermissions(params.role, params.permissions);
  const email = normalizeAdminEmail(params.email);
  const uid = optStr(params.uid, 128);
  const photoURL = optStr(params.photoURL, 500);
  const note = optStr(params.note, 300);
  const lastSignInAt = optStr(params.lastSignInAt, 40);

  return cleanPayload({
    email: isEmailDocId(params.id) ? params.id : email,
    ...(uid ? { uid } : {}),
    displayName: params.displayName.trim().slice(0, 128) || (email ? inferDisplayNameFromEmail(email) : 'Studio Admin'),
    ...(photoURL ? { photoURL } : {}),
    role: params.role,
    status: params.status,
    permissions: effectivePermissions,
    ...(note ? { note } : {}),
    grantedBy: params.grantedBy.slice(0, 128),
    grantedByEmail: normalizeAdminEmail(params.grantedByEmail).slice(0, 256),
    grantedAt: params.grantedAt,
    updatedAt: params.updatedAt,
    updatedBy: params.updatedBy.slice(0, 128),
    updatedByEmail: normalizeAdminEmail(params.updatedByEmail).slice(0, 256),
    ...(lastSignInAt ? { lastSignInAt } : {}),
  });
}

function buildAuditLogPayload(entry: Omit<AdminAuditLog, 'id'>): Record<string, unknown> {
  return cleanPayload({
    action: entry.action,
    targetId: entry.targetId.slice(0, 256),
    targetEmail: normalizeAdminEmail(entry.targetEmail).slice(0, 256),
    targetName: entry.targetName.trim().slice(0, 128) || 'Studio Admin',
    actorUid: entry.actorUid.slice(0, 128),
    actorEmail: normalizeAdminEmail(entry.actorEmail).slice(0, 256),
    summary: entry.summary.trim().slice(0, 320),
    ...(entry.role ? { role: entry.role } : {}),
    ...(entry.previousRole ? { previousRole: entry.previousRole } : {}),
    ...(entry.status ? { status: entry.status } : {}),
    ...(entry.permissions ? { permissions: entry.permissions } : {}),
    createdAt: entry.createdAt,
  });
}

function fromAuditDoc(id: string, data: Record<string, unknown>): AdminAuditLog {
  const actionRaw = data.action;
  const action: AdminAuditAction =
    actionRaw === 'grant' ||
    actionRaw === 'update' ||
    actionRaw === 'suspend' ||
    actionRaw === 'reactivate' ||
    actionRaw === 'revoke'
      ? actionRaw
      : 'update';
  const role = data.role ? normalizeRole(data.role) : undefined;
  const previousRole = data.previousRole ? normalizeRole(data.previousRole) : undefined;
  const status = data.status ? normalizeStatus(data.status) : undefined;
  const permissions =
    data.permissions && typeof data.permissions === 'object'
      ? normalizePermissions(role || 'editor', data.permissions as Partial<Record<AdminPermissionKey, unknown>>)
      : undefined;

  return {
    id,
    action,
    targetId: optStr(data.targetId, 256) || '',
    targetEmail: normalizeAdminEmail(optStr(data.targetEmail, 256)),
    targetName: optStr(data.targetName, 128) || 'Admin',
    actorUid: optStr(data.actorUid, 128) || '',
    actorEmail: normalizeAdminEmail(optStr(data.actorEmail, 256)),
    summary: optStr(data.summary, 320) || '',
    ...(role ? { role } : {}),
    ...(previousRole ? { previousRole } : {}),
    ...(status ? { status } : {}),
    ...(permissions ? { permissions } : {}),
    createdAt: optStr(data.createdAt, 40) || '',
  };
}

function fromUserDoc(id: string, data: Record<string, unknown>): DirectoryUser {
  const email = normalizeAdminEmail(optStr(data.email, 256));
  return {
    uid: optStr(data.uid, 128) || id,
    email,
    displayName: optStr(data.displayName, 128) || (email ? inferDisplayNameFromEmail(email) : 'Signed-in User'),
    ...(optStr(data.photoURL, 500) ? { photoURL: optStr(data.photoURL, 500) } : {}),
    ...(optStr(data.role, 40) ? { role: optStr(data.role, 40) } : {}),
    ...(typeof data.createdAt === 'string' ? { createdAt: data.createdAt } : {}),
    ...(typeof data.updatedAt === 'string' ? { updatedAt: data.updatedAt } : {}),
  };
}

/* ── Live Firestore Subscriptions ──────────────────────────────── */

export function useAdmins(enabled: boolean): {
  admins: AdminRecord[];
  loading: boolean;
  error: string | null;
} {
  const [state, setState] = useState<{
    admins: AdminRecord[];
    loading: boolean;
    error: string | null;
  }>({
    admins: [],
    loading: enabled,
    error: null,
  });

  useEffect(() => {
    if (!enabled) {
      setState({ admins: [], loading: false, error: null });
      return;
    }
    setState((prev) => ({ ...prev, loading: true, error: null }));
    return lazySubscribe(
      (fb) =>
        fb.onSnapshot(
          fb.collection(fb.db, ADMINS_COL),
          (snap) => {
            const docs = snap.docs
              .map((d) => adminFromDoc(d.id, d.data() as Record<string, unknown>))
              .filter((r) => !isRootAdminEmail(r.id) && !isRootAdminEmail(r.email));
            setState({ admins: sortAdminRecords(docs), loading: false, error: null });
          },
          (err) => {
            setState((prev) => ({ ...prev, loading: false, error: err.message }));
          }
        ),
      true
    );
  }, [enabled]);

  return state;
}

export function useUsersDirectory(enabled: boolean): {
  users: DirectoryUser[];
  loading: boolean;
  error: string | null;
} {
  const [state, setState] = useState<{
    users: DirectoryUser[];
    loading: boolean;
    error: string | null;
  }>({
    users: [],
    loading: enabled,
    error: null,
  });

  useEffect(() => {
    if (!enabled) {
      setState({ users: [], loading: false, error: null });
      return;
    }
    setState((prev) => ({ ...prev, loading: true, error: null }));
    return lazySubscribe(
      (fb) =>
        fb.onSnapshot(
          fb.collection(fb.db, USERS_COL),
          (snap) => {
            const list = snap.docs
              .map((d) => fromUserDoc(d.id, d.data() as Record<string, unknown>))
              .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
            setState({ users: list, loading: false, error: null });
          },
          (err) => {
            setState((prev) => ({ ...prev, loading: false, error: err.message }));
          }
        ),
      true
    );
  }, [enabled]);

  return state;
}

export function useAdminAuditLogs(enabled: boolean): {
  logs: AdminAuditLog[];
  loading: boolean;
  error: string | null;
} {
  const [state, setState] = useState<{
    logs: AdminAuditLog[];
    loading: boolean;
    error: string | null;
  }>({
    logs: [],
    loading: enabled,
    error: null,
  });

  useEffect(() => {
    if (!enabled) {
      setState({ logs: [], loading: false, error: null });
      return;
    }
    setState((prev) => ({ ...prev, loading: true, error: null }));
    return lazySubscribe(
      (fb) =>
        fb.onSnapshot(
          fb.query(fb.collection(fb.db, AUDIT_COL), fb.orderBy('createdAt', 'desc'), fb.limit(60)),
          (snap) => {
            const logs = snap.docs.map((d) => fromAuditDoc(d.id, d.data() as Record<string, unknown>));
            setState({ logs, loading: false, error: null });
          },
          (err) => {
            setState((prev) => ({ ...prev, loading: false, error: err.message }));
          }
        ),
      true
    );
  }, [enabled]);

  return state;
}

/* ── Atomic Admin Mutations (with Audit Trail) ─────────────────── */

export async function grantAdminAccess(
  input: AdminFormInput,
  actor: AdminActor,
  linkedUser?: DirectoryUser
): Promise<AdminRecord> {
  const now = new Date().toISOString();
  const email = normalizeAdminEmail(input.email || linkedUser?.email);
  const uid = (input.uid || linkedUser?.uid || '').trim();
  const docId = input.idType === 'email' ? email : uid;
  const displayName =
    input.displayName.trim() ||
    linkedUser?.displayName ||
    (email ? inferDisplayNameFromEmail(email) : `Admin (${docId.slice(0, 8)}…)`);
  const photoURL = input.photoURL?.trim() || linkedUser?.photoURL;
  const permissions = normalizePermissions(input.role, input.permissions);

  const payload = buildAdminDocPayload({
    id: docId,
    email,
    uid: uid || undefined,
    displayName,
    photoURL,
    role: input.role,
    status: 'active',
    permissions,
    note: input.note,
    grantedBy: actor.uid,
    grantedByEmail: actor.email,
    grantedAt: now,
    updatedAt: now,
    updatedBy: actor.uid,
    updatedByEmail: actor.email,
  });

  const scopes = summarizePermissionLabels(input.role, permissions).join(', ');
  const auditPayload = buildAuditLogPayload({
    action: 'grant',
    targetId: docId,
    targetEmail: email,
    targetName: displayName,
    actorUid: actor.uid,
    actorEmail: actor.email,
    summary: `Granted ${ADMIN_ROLE_META[input.role].label} access (${scopes})`,
    role: input.role,
    status: 'active',
    permissions,
    createdAt: now,
  });

  try {
    const fb = await loadFirebase();
    const batch = fb.writeBatch(fb.db);
    batch.set(fb.doc(fb.db, ADMINS_COL, docId), payload);
    batch.set(fb.doc(fb.collection(fb.db, AUDIT_COL)), auditPayload);
    await batch.commit();
    return adminFromDoc(docId, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${ADMINS_COL}/${docId}`);
  }
}

export async function updateAdminAccess(
  existing: AdminRecord,
  patch: {
    displayName: string;
    email?: string;
    role: AdminRole;
    permissions: AdminPermissions;
    note: string;
  },
  actor: AdminActor
): Promise<AdminRecord> {
  const now = new Date().toISOString();
  const nextEmail = existing.idType === 'email' ? existing.id : normalizeAdminEmail(patch.email ?? existing.email);
  const nextPermissions = normalizePermissions(patch.role, patch.permissions);
  const nextDisplayName =
    patch.displayName.trim() ||
    (nextEmail ? inferDisplayNameFromEmail(nextEmail) : existing.displayName);

  const payload = buildAdminDocPayload({
    id: existing.id,
    email: nextEmail,
    uid: existing.uid,
    displayName: nextDisplayName,
    photoURL: existing.photoURL,
    role: patch.role,
    status: existing.status,
    permissions: nextPermissions,
    note: patch.note,
    grantedBy: existing.grantedBy || actor.uid,
    grantedByEmail: existing.grantedByEmail || actor.email,
    grantedAt: existing.grantedAt || now,
    updatedAt: now,
    updatedBy: actor.uid,
    updatedByEmail: actor.email,
    lastSignInAt: existing.lastSignInAt,
  });

  const nextRecord = adminFromDoc(existing.id, payload);
  const summary = describeAdminUpdate(existing, nextRecord);

  const auditPayload = buildAuditLogPayload({
    action: 'update',
    targetId: existing.id,
    targetEmail: nextEmail,
    targetName: nextRecord.displayName,
    actorUid: actor.uid,
    actorEmail: actor.email,
    summary,
    role: nextRecord.role,
    previousRole: existing.role,
    status: nextRecord.status,
    permissions: nextRecord.permissions,
    createdAt: now,
  });

  try {
    const fb = await loadFirebase();
    const batch = fb.writeBatch(fb.db);
    batch.set(fb.doc(fb.db, ADMINS_COL, existing.id), payload);
    batch.set(fb.doc(fb.collection(fb.db, AUDIT_COL)), auditPayload);
    await batch.commit();
    return nextRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${ADMINS_COL}/${existing.id}`);
  }
}

export async function setAdminStatus(
  existing: AdminRecord,
  nextStatus: AdminStatus,
  actor: AdminActor
): Promise<AdminRecord> {
  const now = new Date().toISOString();
  const payload = buildAdminDocPayload({
    id: existing.id,
    email: existing.email,
    uid: existing.uid,
    displayName: existing.displayName,
    photoURL: existing.photoURL,
    role: existing.role,
    status: nextStatus,
    permissions: existing.permissions,
    note: existing.note,
    grantedBy: existing.grantedBy || actor.uid,
    grantedByEmail: existing.grantedByEmail || actor.email,
    grantedAt: existing.grantedAt || now,
    updatedAt: now,
    updatedBy: actor.uid,
    updatedByEmail: actor.email,
    lastSignInAt: existing.lastSignInAt,
  });

  const action: AdminAuditAction = nextStatus === 'suspended' ? 'suspend' : 'reactivate';
  const auditPayload = buildAuditLogPayload({
    action,
    targetId: existing.id,
    targetEmail: existing.email,
    targetName: existing.displayName,
    actorUid: actor.uid,
    actorEmail: actor.email,
    summary:
      nextStatus === 'suspended'
        ? `Suspended ${ADMIN_ROLE_META[existing.role].label} access`
        : `Reactivated ${ADMIN_ROLE_META[existing.role].label} access`,
    role: existing.role,
    status: nextStatus,
    permissions: existing.permissions,
    createdAt: now,
  });

  try {
    const fb = await loadFirebase();
    const batch = fb.writeBatch(fb.db);
    batch.set(fb.doc(fb.db, ADMINS_COL, existing.id), payload);
    batch.set(fb.doc(fb.collection(fb.db, AUDIT_COL)), auditPayload);
    await batch.commit();
    return adminFromDoc(existing.id, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${ADMINS_COL}/${existing.id}`);
  }
}

export async function revokeAdminAccess(existing: AdminRecord, actor: AdminActor): Promise<void> {
  const now = new Date().toISOString();
  const auditPayload = buildAuditLogPayload({
    action: 'revoke',
    targetId: existing.id,
    targetEmail: existing.email,
    targetName: existing.displayName,
    actorUid: actor.uid,
    actorEmail: actor.email,
    summary: `Permanently revoked ${ADMIN_ROLE_META[existing.role].label} access`,
    role: existing.role,
    createdAt: now,
  });

  try {
    const fb = await loadFirebase();
    const batch = fb.writeBatch(fb.db);
    batch.delete(fb.doc(fb.db, ADMINS_COL, existing.id));
    batch.set(fb.doc(fb.collection(fb.db, AUDIT_COL)), auditPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${ADMINS_COL}/${existing.id}`);
  }
}
