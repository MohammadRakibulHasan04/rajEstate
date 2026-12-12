import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  lazySubscribe,
  loadFirebase,
  loadFirebaseWhenIdle,
  User,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { TourInquiry } from '../types/property';

/** Client-side allowlist; must mirror isAdmin() in firestore.rules. */
export const ADMIN_EMAILS = ['business.rifat04@gmail.com'];

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  adminChecking: boolean;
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
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(true);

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

  useEffect(() => {
    if (loading) return;
    if (!user) {
      setIsAdmin(false);
      setAdminChecking(false);
      return;
    }
    if (user.email && ADMIN_EMAILS.includes(user.email)) {
      setIsAdmin(true);
      setAdminChecking(false);
      return;
    }
    setAdminChecking(true);
    let cancelled = false;
    loadFirebaseWhenIdle()
      .then((fb) => fb.getDoc(fb.doc(fb.db, 'admins', user.uid)))
      .then((snap) => {
        if (!cancelled) setIsAdmin(snap.exists());
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      })
      .finally(() => {
        if (!cancelled) setAdminChecking(false);
      });
    return () => {
      cancelled = true;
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
        if (currentUser.email && ADMIN_EMAILS.includes(currentUser.email)) {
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
        isAdmin,
        adminChecking,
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
