import React, { useState } from 'react';
import { ArrowLeft, Check, Copy, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Link } from '../../lib/router';
import logoImg from '../../assets/logo.webp';
import logoIcon from '../../assets/logo-icon.webp';

/**
 * Guards /manage. This is UI only; Firestore rules enforce the real
 * permission on every read and write.
 */
export const AdminGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading, isAdmin, adminStatus, adminChecking, signInWithGoogle, logOut, authError } = useAuth();
  const [copiedField, setCopiedField] = useState<'email' | 'uid' | null>(null);

  const copyValue = (field: 'email' | 'uid', value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedField(field);
    setTimeout(() => setCopiedField((curr) => (curr === field ? null : curr)), 1800);
  };

  if (loading || (user && adminChecking)) {
    return (
      <Shell>
        <div className="w-10 h-10 rounded-full border-2 border-[#d1ad7a]/20 border-t-[#d1ad7a] animate-spin mx-auto" aria-label="Checking access" />
      </Shell>
    );
  }

  if (!user) {
    return (
      <Shell>
        <img
          src={logoImg}
          alt="Jonopod Properties"
          className="h-10 sm:h-12 w-auto object-contain mx-auto mb-8"
        />
        <div className="eyebrow justify-center mb-6">Atelier access</div>
        <h1 className="font-display font-light text-5xl md:text-7xl leading-[0.95] text-[#181512]">
          Jonopod Properties <em className="italic text-gradient-gold">Manage</em>
        </h1>
        <p className="mt-6 text-[#4A433B] max-w-sm mx-auto leading-relaxed">
          Sign in with your authorised Google account to curate residences and respond to inquiries.
        </p>
        <button id="manage-signin" onClick={() => signInWithGoogle().catch(() => undefined)} className="btn-gold mt-10">
          <GoogleMark /> Continue with Google
        </button>
        {authError && <p className="mt-5 text-sm text-red-600 max-w-sm mx-auto">{authError}</p>}
      </Shell>
    );
  }

  if (adminStatus === 'suspended') {
    return (
      <Shell>
        <img
          src={logoIcon}
          alt="Jonopod Properties"
          className="w-12 h-12 object-contain mx-auto mb-6"
        />
        <span className="w-14 h-14 rounded-2xl border border-amber-700/25 bg-amber-50 shadow-xs flex items-center justify-center mx-auto text-amber-700">
          <ShieldAlert className="w-6 h-6" />
        </span>
        <h1 className="mt-8 font-display font-light text-5xl leading-[0.95] text-[#181512]">Access suspended</h1>
        <p className="mt-5 text-[#4A433B] max-w-md mx-auto leading-relaxed">
          Admin access for <span className="text-[#181512] font-medium">{user.email}</span> is currently paused.
          Contact a Super Admin to reactivate your Studio permissions.
        </p>
        <div className="mt-10 flex justify-center gap-3">
          <Link to="/" className="btn-ghost"><ArrowLeft className="w-4 h-4" /> Back to site</Link>
          <button onClick={() => logOut()} className="btn-quiet"><LogOut className="w-4 h-4" /> Switch account</button>
        </div>
      </Shell>
    );
  }

  if (!isAdmin) {
    return (
      <Shell>
        <img
          src={logoIcon}
          alt="Jonopod Properties"
          className="w-12 h-12 object-contain mx-auto mb-6"
        />
        <span className="w-14 h-14 rounded-2xl border border-[#181512]/12 bg-[#ffffff] shadow-xs flex items-center justify-center mx-auto text-[#9A6B3B]">
          <Lock className="w-6 h-6" />
        </span>
        <h1 className="mt-8 font-display font-light text-5xl leading-[0.95] text-[#181512]">Access restricted</h1>
        <p className="mt-5 text-[#4A433B] max-w-md mx-auto leading-relaxed">
          <span className="text-[#181512] font-medium">{user.email}</span> does not have Studio admin access yet.
          Ask a Super Admin to grant access to your Google email in <strong className="font-medium text-[#181512]">Studio → Admin Access</strong>.
        </p>

        <div className="mt-6 max-w-sm mx-auto rounded-2xl border border-[#181512]/10 bg-[#FAF8F4] p-4 text-left space-y-2.5">
          {user.email && (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="mono-label block text-[9px]">Google Email</span>
                <span className="text-xs font-mono text-[#181512] truncate block">{user.email}</span>
              </div>
              <button
                type="button"
                onClick={() => copyValue('email', user.email || '')}
                className="p-2 rounded-lg border border-[#181512]/10 bg-white hover:border-[#9A6B3B] text-[#5C5346] hover:text-[#181512] transition-colors cursor-pointer shrink-0"
                title="Copy email"
              >
                {copiedField === 'email' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#181512]/[0.07]">
            <div className="min-w-0">
              <span className="mono-label block text-[9px]">Firebase UID</span>
              <span className="text-[11px] font-mono text-[#5C5346] truncate block select-all">{user.uid}</span>
            </div>
            <button
              type="button"
              onClick={() => copyValue('uid', user.uid)}
              className="p-2 rounded-lg border border-[#181512]/10 bg-white hover:border-[#9A6B3B] text-[#5C5346] hover:text-[#181512] transition-colors cursor-pointer shrink-0"
              title="Copy UID"
            >
              {copiedField === 'uid' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="mt-9 flex justify-center gap-3">
          <Link to="/" className="btn-ghost"><ArrowLeft className="w-4 h-4" /> Back to site</Link>
          <button onClick={() => logOut()} className="btn-quiet"><LogOut className="w-4 h-4" /> Switch account</button>
        </div>
      </Shell>
    );
  }

  return <>{children}</>;
};

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <main className="relative min-h-screen bg-[#ffffff] text-[#181512] flex items-center justify-center px-6 py-12 overflow-hidden">
    <div className="hero-grid" aria-hidden="true" />
    <div className="grain" aria-hidden="true" />
    <span aria-hidden="true" className="text-outline absolute bottom-0 left-1/2 -translate-x-1/2 font-display text-[16vw] leading-[0.8] uppercase select-none pointer-events-none">
      Jonopod
    </span>
    <div className="relative text-center w-full max-w-xl">{children}</div>
  </main>
);

const GoogleMark = () => (
  <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#120d07" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);
