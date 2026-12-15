import { createRemoteJWKSet, jwtVerify } from 'jose';

/* ------------------------------------------------------------------
   FIREBASE ADMIN ID TOKEN VERIFICATION FOR VERCEL SERVERLESS API
   Mirrors `isAdmin()` in firestore.rules:
   1. Verifies RS256 Firebase ID token signature & expiry via Google JWKS
   2. Checks custom claim `admin === true`, allowlisted verified admin
      email, OR `/admins/{uid}` existence in Firestore via REST using the
      caller's own Bearer token (allowed by firestore.rules `allow get: if isOwner(uid)`).
------------------------------------------------------------------- */

const DEFAULT_PROJECT_ID = 'realestate-raj2026';
const DEFAULT_DB_ID = '(default)';
const ADMIN_EMAIL_ALLOWLIST = new Set(['business.rifat04@gmail.com']);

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
}

const adminCheckCache = new Map<string, { ok: boolean; expiresAt: number }>();

async function hasAdminDoc(uid: string, bearerToken: string): Promise<boolean> {
  const cached = adminCheckCache.get(uid);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.ok;
  }
  const { projectId, databaseId } = getProjectConfig();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(uid)}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: controller.signal,
    });
    clearTimeout(timer);
    const ok = res.ok;
    adminCheckCache.set(uid, { ok, expiresAt: Date.now() + 5 * 60_000 });
    return ok;
  } catch {
    return false;
  }
}

export async function verifyAdminRequest(request: Request): Promise<VerifiedAdmin | null> {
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

    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined;
    const emailVerified = payload.email_verified === true;
    const customAdmin = payload.admin === true;

    if (customAdmin || (emailVerified && email && ADMIN_EMAIL_ALLOWLIST.has(email))) {
      return { uid, email };
    }

    if (await hasAdminDoc(uid, token)) {
      return { uid, email };
    }
    return null;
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
