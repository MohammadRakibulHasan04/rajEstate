import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  lazySubscribe,
  loadFirebase,
  loadFirebaseWhenIdle,
  User,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  adminFromDoc,
  isRootAdminEmail,
  isValidAdminEmail,
  normalizeAdminEmail,
  resolveEffectivePermissions,
} from '../lib/admins';
import {
  ALL_ADMIN_PERMISSIONS,
  NO_ADMIN_PERMISSIONS,
  ROOT_ADMIN_EMAILS,
  type AdminPermissions,
  type AdminRecord,
  type AdminRole,
} from '../types/admin';
import { TourInquiry } from '../types/property';

/** Client-side root owner allowlist; must mirror isRootOwner() in firestore.rules. */
export const ADMIN_EMAILS: string[] = [...ROOT_ADMIN_EMAILS];

export type AdminAccessStatus = 'active' | 'suspended' | 'none';

interface AdminAccessState {
  isAdmin: boolean;
  adminRole: AdminRole | null;
  adminStatus: AdminAccessStatus;
  isRootOwner: boolean;
  isSuperAdmin: boolean;
  adminPermissions: AdminPermissions;
}

const NO_ADMIN_ACCESS: AdminAccessState = {
  isAdmin: false,
  adminRole: null,
  adminStatus: 'none',
  isRootOwner: false,
  isSuperAdmin: false,
  adminPermissions: { ...NO_ADMIN_PERMISSIONS },
};

const ROOT_ADMIN_ACCESS: AdminAccessState = {
  isAdmin: true,
  adminRole: 'super_admin',
  adminStatus: 'active',
  isRootOwner: true,
  isSuperAdmin: true,
  adminPermissions: { ...ALL_ADMIN_PERMISSIONS },
};

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  adminChecking: boolean;
  adminRole: AdminRole | null;
  adminStatus: AdminAccessStatus;
  isRootOwner: boolean;
  isSuperAdmin: boolean;
  canManageAdmins: boolean;
  adminPermissions: AdminPermissions;
  savedPropertyIds: string[];
  signInWithGoogle: () => Promise<void>;
  logOut: () => Promise<void>;
  toggleSaveProperty: (propertyId: string) => Promise<boolean>;
  isPropertySaved: (propertyId: string) => boolean;
  submitInquiry: (inquiry: Omit<TourInquiry, 'id' | 'createdAt' | 'status'>) => Promise<boolean>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [savedPropertyIds, setSavedPropertyIds] = useState<string[]>(() => {
    try {
      const local = localStorage.getItem('jonopod_saved_properties');
      const parsed = local ? JSON.parse(local) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminAccess, setAdminAccess] = useState<AdminAccessState>(NO_ADMIN_ACCESS);
  const [adminChecking, setAdminChecking] = useState(true);
  const syncedAdminKeyRef = useRef<string | null>(null);

  // Keep saved properties synced across browser tabs via localStorage
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'jonopod_saved_properties') {
        try {
          const parsed = e.newValue ? JSON.parse(e.newValue) : [];
          if (Array.isArray(parsed)) setSavedPropertyIds(parsed);
        } catch {
          // ignore malformed local storage
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Real-time admin RBAC resolution (root owner, custom claim, email doc, or legacy UID doc)
  useEffect(() => {
    if (loading) return;
    if (!user) {
      syncedAdminKeyRef.current = null;
      setAdminAccess(NO_ADMIN_ACCESS);
      setAdminChecking(false);
      return;
    }

    if (user.email && isRootAdminEmail(user.email)) {
      setAdminAccess(ROOT_ADMIN_ACCESS);
      setAdminChecking(false);
      return;
    }

    setAdminChecking(true);
    let cancelled = false;
    let unsubEmail: (() => void) | null = null;
    let unsubUid: (() => void) | null = null;

    const emailLower = normalizeAdminEmail(user.email);
    const canCheckEmail = Boolean(user.emailVerified && isValidAdminEmail(emailLower));

    let customClaimResolved = false;
    let hasCustomAdminClaim = false;
    let emailResolved = !canCheckEmail;
    let uidResolved = false;
    let emailRecord: AdminRecord | null = null;
    let uidRecord: AdminRecord | null = null;

    const urgent = typeof window !== 'undefined' && window.location.pathname.startsWith('/manage');
    const loader = urgent ? loadFirebase() : loadFirebaseWhenIdle();

    loader
      .then((fb) => {
        if (cancelled) return;

        const recompute = () => {
          if (cancelled) return;

          if (hasCustomAdminClaim) {
            setAdminAccess(ROOT_ADMIN_ACCESS);
            setAdminChecking(false);
            return;
          }

          // Authoritative priority matches firestore.rules: email-keyed doc first, then UID doc.
          const activeRecord = emailRecord ?? uidRecord;

          if (activeRecord) {
            if (activeRecord.status === 'active') {
              const permissions = resolveEffectivePermissions(activeRecord, false);
              setAdminAccess({
                isAdmin: true,
                adminRole: activeRecord.role,
                adminStatus: 'active',
                isRootOwner: false,
                isSuperAdmin: activeRecord.role === 'super_admin',
                adminPermissions: permissions,
              });
              setAdminChecking(false);

              // Auto-link UID, photoURL, and lastSignInAt once per session on the user's own admin doc
              const syncKey = `${user.uid}:${activeRecord.id}`;
              if (syncedAdminKeyRef.current !== syncKey) {
                syncedAdminKeyRef.current = syncKey;
                const patch: Record<string, string> = {
                  uid: user.uid,
                  lastSignInAt: new Date().toISOString(),
                };
                if (user.photoURL) {
                  patch.photoURL = user.photoURL.slice(0, 500);
                }
                fb.updateDoc(fb.doc(fb.db, 'admins', activeRecord.id), patch).catch(() => {
                  // Non-critical if legacy Firestore rules haven't been published yet
                });
              }
            } else {
              setAdminAccess({
                isAdmin: false,
                adminRole: null,
                adminStatus: 'suspended',
                isRootOwner: false,
                isSuperAdmin: false,
                adminPermissions: { ...NO_ADMIN_PERMISSIONS },
              });
              setAdminChecking(false);
            }
            return;
          }

          if (customClaimResolved && emailResolved && uidResolved) {
            setAdminAccess(NO_ADMIN_ACCESS);
            setAdminChecking(false);
          }
        };

        // Check Firebase Auth custom claims (`admin === true`)
        user
          .getIdTokenResult()
          .then((res) => {
            hasCustomAdminClaim = res.claims?.admin === true;
          })
          .catch(() => {
            hasCustomAdminClaim = false;
          })
          .finally(() => {
            customClaimResolved = true;
            recompute();
          });

        // Subscribe to /admins/{emailLower} (primary email-based grant)
        if (canCheckEmail) {
          unsubEmail = fb.onSnapshot(
            fb.doc(fb.db, 'admins', emailLower),
            (snap) => {
              emailResolved = true;
              emailRecord = snap.exists()
                ? adminFromDoc(snap.id, snap.data() as Record<string, unknown>)
                : null;
              recompute();
            },
            () => {
              emailResolved = true;
              emailRecord = null;
              recompute();
            }
          );
        }

        // Subscribe to /admins/{uid} (legacy / UID-based grant)
        unsubUid = fb.onSnapshot(
          fb.doc(fb.db, 'admins', user.uid),
          (snap) => {
            uidResolved = true;
            uidRecord = snap.exists()
              ? adminFromDoc(snap.id, snap.data() as Record<string, unknown>)
              : null;
            recompute();
          },
          () => {
            uidResolved = true;
            uidRecord = null;
            recompute();
          }
        );
      })
      .catch(() => {
        if (!cancelled) {
          setAdminAccess(NO_ADMIN_ACCESS);
          setAdminChecking(false);
        }
      });

    return () => {
      cancelled = true;
      unsubEmail?.();
      unsubUid?.();
    };
  }, [user, loading]);

  useEffect(() => {
    // Admin routes need auth state immediately; public pages defer the SDK
    // until after first paint so it never delays the hero / LCP.
    const urgent = typeof window !== 'undefined' && window.location.pathname.startsWith('/manage');
    return lazySubscribe((fb) => fb.onAuthStateChanged(fb.auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);

      if (currentUser) {
        const userRef = fb.doc(fb.db, 'users', currentUser.uid);
        const profile: Record<string, string> = {
          uid: currentUser.uid,
          email: (currentUser.email || '').slice(0, 256),
          displayName: (currentUser.displayName || 'Architectural Patron').trim().slice(0, 128),
          updatedAt: new Date().toISOString(),
        };
        if (currentUser.photoURL) {
          profile.photoURL = currentUser.photoURL.slice(0, 500);
        }
        if (currentUser.email && isRootAdminEmail(currentUser.email)) {
          profile.role = 'admin';
        }
        fb.setDoc(userRef, profile, { merge: true }).catch((err) => {
          console.warn('User profile sync skipped/non-critical:', err);
        });
      }
    }), urgent);
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      const fb = await loadFirebase();
      await fb.signInWithPopup(fb.auth, fb.googleProvider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google authentication failed';
      setAuthError(msg);
      throw err;
    }
  };

  const logOut = async () => {
    setAuthError(null);
    try {
      const fb = await loadFirebase();
      await fb.signOut(fb.auth);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign out failed';
      setAuthError(msg);
      throw err;
    }
  };

  const toggleSaveProperty = async (propertyId: string): Promise<boolean> => {
    let added = false;
    setSavedPropertyIds((prev) => {
      const isCurrentlySaved = prev.includes(propertyId);
      added = !isCurrentlySaved;
      const newSaved = isCurrentlySaved
        ? prev.filter((id) => id !== propertyId)
        : [...prev, propertyId];
      try {
        localStorage.setItem('jonopod_saved_properties', JSON.stringify(newSaved));
      } catch (err) {
        console.warn('Unable to cache saved properties in localStorage:', err);
      }
      return newSaved;
    });
    return added;
  };

  const isPropertySaved = (propertyId: string) => {
    return savedPropertyIds.includes(propertyId);
  };

  const submitInquiry = async (
    inquiryData: Omit<TourInquiry, 'id' | 'createdAt' | 'status'>
  ): Promise<boolean> => {
    const colPath = 'inquiries';
    try {
      const fb = await loadFirebase();
      const location = inquiryData.location?.trim();
      const propertySpec = inquiryData.propertySpec?.trim();
      const source = inquiryData.source?.trim();
      await fb.addDoc(fb.collection(fb.db, colPath), {
        propertyId: inquiryData.propertyId.trim().slice(0, 128),
        propertyTitle: inquiryData.propertyTitle.trim().slice(0, 240),
        userId: user ? user.uid : 'guest',
        fullName: inquiryData.fullName.trim().slice(0, 120),
        email: (inquiryData.email ?? '').trim().slice(0, 256),
        phone: (inquiryData.phone ?? '').trim().slice(0, 30),
        tourType: inquiryData.tourType,
        preferredDate: (inquiryData.preferredDate ?? '').trim(),
        message: (inquiryData.message ?? '').trim().slice(0, 2000),
        ...(inquiryData.intent ? { intent: inquiryData.intent } : {}),
        ...(location ? { location: location.slice(0, 160) } : {}),
        ...(propertySpec ? { propertySpec: propertySpec.slice(0, 240) } : {}),
        ...(source ? { source: source.slice(0, 60) } : {}),
        status: 'pending',
        createdAt: new Date().toISOString(),
        serverTimestamp: fb.serverTimestamp(),
      });
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, colPath);
      return false;
    }
  };

  const clearAuthError = () => setAuthError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin: adminAccess.isAdmin,
        adminChecking,
        adminRole: adminAccess.adminRole,
        adminStatus: adminAccess.adminStatus,
        isRootOwner: adminAccess.isRootOwner,
        isSuperAdmin: adminAccess.isSuperAdmin,
        canManageAdmins: adminAccess.isSuperAdmin,
        adminPermissions: adminAccess.adminPermissions,
        savedPropertyIds,
        signInWithGoogle,
        logOut,
        toggleSaveProperty,
        isPropertySaved,
        submitInquiry,
        authError,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
