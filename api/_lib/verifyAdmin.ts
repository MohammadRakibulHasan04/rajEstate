import { createRemoteJWKSet, jwtVerify } from 'jose';
import {
  ALL_ADMIN_PERMISSIONS,
  ROOT_ADMIN_EMAILS,
  type AdminPermissionKey,
  type AdminPermissions,
  type AdminRole,
} from '../../src/types/admin';

/* ------------------------------------------------------------------
   FIREBASE ADMIN ID TOKEN VERIFICATION FOR VERCEL SERVERLESS API
   Mirrors `isRootOwner()`, `isAdmin()`, `isSuperAdmin()`, and
   `hasPermission()` in firestore.rules:
   1. Verifies RS256 Firebase ID token signature & expiry via Google JWKS
   2. Checks custom claim `admin === true` or allowlisted verified root
      owner email (`ROOT_ADMIN_EMAILS`)
   3. Otherwise fetches `/admins/{emailLower}` (if verified email) then
      `/admins/{uid}` via Firestore REST using the caller's own Bearer
      token (permitted by `allow get` in firestore.rules), verifying
      `status === 'active'` and module permissions.
------------------------------------------------------------------- */

const DEFAULT_PROJECT_ID = 'realestate-raj2026';
const DEFAULT_DB_ID = '(default)';
const ROOT_ADMIN_SET = new Set<string>(ROOT_ADMIN_EMAILS.map((e) => e.toLowerCase()));
const SAFE_EMAIL_RE = /^[^/\s@]+@[^/\s@]+\.[^/\s@]+$/;
const CACHE_TTL_MS = 45_000;

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

function readEnv(key: string): string {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.[key]?.trim() || '';
}

function getProjectConfig() {
  return {
    projectId: readEnv('VITE_FIREBASE_PROJECT_ID') || readEnv('FIREBASE_PROJECT_ID') || DEFAULT_PROJECT_ID,
    databaseId: readEnv('VITE_FIREBASE_FIRESTORE_DATABASE_ID') || DEFAULT_DB_ID,
  };
}

export interface VerifiedAdmin {
  uid: string;
  email?: string;
  role: AdminRole;
  isSuperAdmin: boolean;
  permissions: AdminPermissions;
}

export interface VerifyAdminOptions {
  /** Require a specific module permission (`listings` | `owners` | `inquiries`). */
  permission?: AdminPermissionKey;
  /** Require Super Admin authority. */
  requireSuperAdmin?: boolean;
}

interface FirestoreRestValue {
  stringValue?: string;
  booleanValue?: boolean;
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDoc {
  fields?: Record<string, FirestoreRestValue>;
}

export interface ParsedRestAdmin {
  active: boolean;
  role: AdminRole;
  isSuperAdmin: boolean;
  permissions: AdminPermissions;
}

/**
 * Pure parser for Firestore REST `/admins/{id}` documents.
 * Mirrors `isActiveAdminRecord()`, `isSuperAdmin()`, and `hasPermission()`
 * in `firestore.rules` (including legacy empty-doc compatibility).
 */
export function parseRestAdminDoc(doc: FirestoreRestDoc | null | undefined): ParsedRestAdmin {
  const fields = doc?.fields ?? {};
  const rawStatus = fields.status?.stringValue;
  const active = rawStatus !== 'suspended';

  const rawRole = fields.role?.stringValue;
  const role: AdminRole =
    rawRole === 'super_admin' || rawRole === 'admin' || rawRole === 'editor' ? rawRole : 'admin';
  const isSuperAdmin = active && role === 'super_admin';

  if (!active) {
    return {
      active: false,
      role,
      isSuperAdmin: false,
      permissions: { listings: false, owners: false, inquiries: false },
    };
  }

  if (role === 'super_admin' || !fields.permissions) {
    return {
      active: true,
      role,
      isSuperAdmin,
      permissions: { ...ALL_ADMIN_PERMISSIONS },
    };
  }

  const permFields = fields.permissions.mapValue?.fields;
  if (!permFields) {
    return {
      active: true,
      role,
      isSuperAdmin: false,
      permissions: { listings: false, owners: false, inquiries: false },
    };
  }

  return {
    active: true,
    role,
    isSuperAdmin: false,
    permissions: {
      listings: permFields.listings?.booleanValue === true,
      owners: permFields.owners?.booleanValue === true,
      inquiries: permFields.inquiries?.booleanValue === true,
    },
  };
}

interface CachedAdminLookup {
  found: boolean;
  parsed?: ParsedRestAdmin;
  expiresAt: number;
}

const adminCheckCache = new Map<string, CachedAdminLookup>();

async function fetchAdminDocById(
  docId: string,
  bearerToken: string
): Promise<{ exists: boolean; doc?: FirestoreRestDoc }> {
  const { projectId, databaseId } = getProjectConfig();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(docId)}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { exists: false };
    const doc = (await res.json()) as FirestoreRestDoc;
    return { exists: true, doc };
  } catch {
    return { exists: false };
  }
}

async function resolveAdminRecord(
  uid: string,
  email: string | undefined,
  emailVerified: boolean,
  bearerToken: string
): Promise<ParsedRestAdmin | null> {
  const cacheKey = `${uid}|${emailVerified && email ? email : ''}`;
  const cached = adminCheckCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.found && cached.parsed ? cached.parsed : null;
  }

  // Authoritative lookup order matches firestore.rules: email doc first, then UID doc.
  if (emailVerified && email && SAFE_EMAIL_RE.test(email)) {
    const emailRes = await fetchAdminDocById(email, bearerToken);
    if (emailRes.exists) {
      const parsed = parseRestAdminDoc(emailRes.doc);
      adminCheckCache.set(cacheKey, { found: true, parsed, expiresAt: Date.now() + CACHE_TTL_MS });
      return parsed;
    }
  }

  const uidRes = await fetchAdminDocById(uid, bearerToken);
  if (uidRes.exists) {
    const parsed = parseRestAdminDoc(uidRes.doc);
    adminCheckCache.set(cacheKey, { found: true, parsed, expiresAt: Date.now() + CACHE_TTL_MS });
    return parsed;
  }

  adminCheckCache.set(cacheKey, { found: false, expiresAt: Date.now() + CACHE_TTL_MS });
  return null;
}

export async function verifyAdminRequest(
  request: Request,
  options: VerifyAdminOptions = {}
): Promise<VerifiedAdmin | null> {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return null;
  const token = match[1].trim();
  if (!token) return null;

  const { projectId } = getProjectConfig();
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
    });

    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    if (!uid) return null;

    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : undefined;
    const emailVerified = payload.email_verified === true;
    const customAdmin = payload.admin === true;

    if (customAdmin || (emailVerified && email && ROOT_ADMIN_SET.has(email))) {
      return {
        uid,
        email,
        role: 'super_admin',
        isSuperAdmin: true,
        permissions: { ...ALL_ADMIN_PERMISSIONS },
      };
    }

    const record = await resolveAdminRecord(uid, email, emailVerified, token);
    if (!record || !record.active) return null;
    if (options.requireSuperAdmin && !record.isSuperAdmin) return null;
    if (options.permission && !record.permissions[options.permission]) return null;

    return {
      uid,
      email,
      role: record.role,
      isSuperAdmin: record.isSuperAdmin,
      permissions: record.permissions,
    };
  } catch {
    return null;
  }
}

/* ── Simple Per-User In-Memory Rate Limiter (Serverless Instance) ── */

const buckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}
