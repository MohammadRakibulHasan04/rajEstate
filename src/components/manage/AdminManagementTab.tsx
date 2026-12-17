import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Clock,
  Copy,
  Crown,
  History,
  Inbox,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ADMIN_PERMISSION_LIST,
  ADMIN_ROLE_META,
  AdminAuditAction,
  AdminAuditLog,
  AdminFormInput,
  AdminIdentityMode,
  AdminPermissionKey,
  AdminPermissions,
  AdminRecord,
  AdminRole,
  ALL_ADMIN_PERMISSIONS,
  DirectoryUser,
} from '../../types/admin';
import {
  adminInitials,
  buildRootOwnerRecords,
  grantAdminAccess,
  inferDisplayNameFromEmail,
  isRootAdminEmail,
  isSameAdminRecord,
  normalizeAdminEmail,
  normalizePermissions,
  revokeAdminAccess,
  setAdminStatus,
  sortAdminRecords,
  updateAdminAccess,
  useAdminAuditLogs,
  useAdmins,
  useUsersDirectory,
  validateAdminInput,
} from '../../lib/admins';
import { useAuth } from '../../context/AuthContext';
import { errorText } from './feedback';

interface AdminManagementTabProps {
  toast: (text: string, tone?: 'ok' | 'error' | 'info', durationMs?: number) => number;
  /** Incrementing signal from Dashboard header's "Grant Admin" button to open the Grant modal. */
  openGrantSignal?: number;
}

type SubView = 'roster' | 'directory' | 'audit';

function formatTimestamp(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

const AdminAvatar: React.FC<{
  name: string;
  email?: string;
  photoURL?: string;
  role?: AdminRole;
  isRootOwner?: boolean;
  suspended?: boolean;
}> = ({ name, email, photoURL, role = 'admin', isRootOwner, suspended }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const ringClass = suspended
    ? 'border-red-500/35 bg-red-50 text-red-700'
    : isRootOwner
      ? 'border-[#9A6B3B] bg-gradient-to-br from-[#F7E9CF] to-[#E6CA9E] text-[#5C3D1E]'
      : role === 'super_admin'
        ? 'border-[#9A6B3B]/60 bg-[#FAF6EE] text-[#684724]'
        : role === 'editor'
          ? 'border-sky-700/35 bg-sky-50 text-sky-900'
          : 'border-[#181512]/15 bg-[#F3EFE7] text-[#3D362E]';

  if (photoURL && !imgFailed) {
    return (
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`w-12 h-12 rounded-2xl object-cover border-2 shrink-0 ${
          suspended ? 'border-red-500/40 grayscale opacity-70' : isRootOwner ? 'border-[#9A6B3B]' : 'border-[#181512]/12'
        }`}
      />
    );
  }

  return (
    <div
      className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center font-mono text-xs font-semibold tracking-wider shrink-0 ${ringClass}`}
      aria-hidden="true"
    >
      {adminInitials(name, email)}
    </div>
  );
};

const EMPTY_FORM: AdminFormInput = {
  idType: 'email',
  email: '',
  uid: '',
  displayName: '',
  photoURL: undefined,
  role: 'admin',
  permissions: { ...ALL_ADMIN_PERMISSIONS },
  note: '',
};

export const AdminManagementTab: React.FC<AdminManagementTabProps> = ({ toast, openGrantSignal = 0 }) => {
  const { user, isRootOwner, canManageAdmins, adminRole } = useAuth();
  const { admins: rawAdmins, loading: adminsLoading, error: adminsError } = useAdmins(true);
  const { users: directoryUsers, loading: usersLoading, error: usersError } = useUsersDirectory(canManageAdmins);
  const { logs: auditLogs, loading: auditLoading, error: auditError } = useAdminAuditLogs(canManageAdmins);

  const [subView, setSubView] = useState<SubView>('roster');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | AdminRole>('all');
  const [dirSearch, setDirSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AdminRecord | null>(null);
  const [selectedLinkedUser, setSelectedLinkedUser] = useState<DirectoryUser | undefined>(undefined);
  const [form, setForm] = useState<AdminFormInput>(EMPTY_FORM);
  const [nameTouched, setNameTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Confirmation modals
  const [suspendTarget, setSuspendTarget] = useState<AdminRecord | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminRecord | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  // Open grant modal when triggered from Dashboard's top CTA button
  useEffect(() => {
    if (openGrantSignal > 0 && canManageAdmins) {
      openGrantModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openGrantSignal]);

  // Escape key closes open modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (saving || mutatingId) return;
      if (revokeTarget) setRevokeTarget(null);
      else if (suspendTarget) setSuspendTarget(null);
      else if (modalOpen) setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, suspendTarget, revokeTarget, saving, mutatingId]);

  const usersByEmail = useMemo(() => {
    const map = new Map<string, DirectoryUser>();
    for (const u of directoryUsers) {
      if (u.email) map.set(normalizeAdminEmail(u.email), u);
    }
    return map;
  }, [directoryUsers]);

  const usersByUid = useMemo(() => {
    const map = new Map<string, DirectoryUser>();
    for (const u of directoryUsers) {
      if (u.uid) map.set(u.uid, u);
    }
    return map;
  }, [directoryUsers]);

  // Enrich Firestore admin docs with matching /users profile details if missing
  const enrichedFirestoreAdmins = useMemo(() => {
    return rawAdmins.map((rec) => {
      const matched = (rec.uid ? usersByUid.get(rec.uid) : undefined) ?? (rec.email ? usersByEmail.get(rec.email) : undefined);
      if (!matched) return rec;
      return {
        ...rec,
        email: rec.email || matched.email,
        uid: rec.uid || matched.uid,
        photoURL: rec.photoURL || matched.photoURL,
      };
    });
  }, [rawAdmins, usersByEmail, usersByUid]);

  // Full roster: permanently protected Root Owner(s) + all Firestore admins
  const fullRoster = useMemo(() => {
    const roots = buildRootOwnerRecords(user, usersByEmail);
    return sortAdminRecords([...roots, ...enrichedFirestoreAdmins]);
  }, [user, usersByEmail, enrichedFirestoreAdmins]);

  // Signed-in users who are NOT already in the admin roster
  const eligibleDirectoryUsers = useMemo(() => {
    const adminEmails = new Set<string>();
    const adminUids = new Set<string>();
    for (const a of fullRoster) {
      if (a.email) adminEmails.add(normalizeAdminEmail(a.email));
      if (a.idType === 'email') adminEmails.add(normalizeAdminEmail(a.id));
      if (a.uid) adminUids.add(a.uid);
      if (a.idType === 'uid') adminUids.add(a.id);
    }
    return directoryUsers.filter((u) => {
      if (!u.email && !u.uid) return false;
      if (isRootAdminEmail(u.email)) return false;
      if (u.uid && adminUids.has(u.uid)) return false;
      if (u.email && adminEmails.has(normalizeAdminEmail(u.email))) return false;
      return true;
    });
  }, [directoryUsers, fullRoster]);

  const filteredDirectoryUsers = useMemo(() => {
    if (!dirSearch.trim()) return eligibleDirectoryUsers;
    const q = dirSearch.trim().toLowerCase();
    return eligibleDirectoryUsers.filter((u) => {
      const hay = [u.displayName, u.email, u.uid].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [eligibleDirectoryUsers, dirSearch]);

  // Email autocomplete suggestions inside the Grant modal
  const emailSuggestions = useMemo(() => {
    if (!modalOpen || editingRecord || form.idType !== 'email') return [];
    const q = form.email.trim().toLowerCase();
    if (!q) return eligibleDirectoryUsers.slice(0, 4);
    return eligibleDirectoryUsers
      .filter((u) => u.email.includes(q) || u.displayName.toLowerCase().includes(q))
      .slice(0, 4);
  }, [modalOpen, editingRecord, form.idType, form.email, eligibleDirectoryUsers]);

  // Filtered roster
  const filteredRoster = useMemo(() => {
    return fullRoster.filter((rec) => {
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (roleFilter !== 'all' && rec.role !== roleFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = [rec.displayName, rec.email, rec.uid, rec.id, rec.note, ADMIN_ROLE_META[rec.role].label]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fullRoster, statusFilter, roleFilter, search]);

  // Summary metrics
  const activeCount = fullRoster.filter((r) => r.status === 'active').length;
  const superAdminCount = fullRoster.filter((r) => r.status === 'active' && r.role === 'super_admin').length;
  const suspendedCount = fullRoster.filter((r) => r.status === 'suspended').length;
  const pendingFirstSignInCount = fullRoster.filter(
    (r) => !r.isRootOwner && r.status === 'active' && r.idType === 'email' && !r.uid && !r.lastSignInAt
  ).length;

  const permissionRulesMissing = Boolean(
    (adminsError && /permission|insufficient/i.test(adminsError)) ||
      (usersError && /permission|insufficient/i.test(usersError)) ||
      (auditError && /permission|insufficient/i.test(auditError))
  );

  const actor = useMemo(
    () => ({
      uid: user?.uid || 'admin',
      email: normalizeAdminEmail(user?.email) || 'admin',
    }),
    [user]
  );

  const copyText = (key: string, value: string, label: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedKey(key);
    toast(`Copied ${label} to clipboard`, 'info', 2200);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
  };

  function openGrantModal(prefillUser?: DirectoryUser) {
    setEditingRecord(null);
    setSelectedLinkedUser(prefillUser);
    setNameTouched(Boolean(prefillUser?.displayName));
    setFormError(null);
    setForm({
      idType: prefillUser && !prefillUser.email ? 'uid' : 'email',
      email: prefillUser?.email || '',
      uid: prefillUser?.uid || '',
      displayName: prefillUser?.displayName || '',
      photoURL: prefillUser?.photoURL,
      role: 'admin',
      permissions: { ...ALL_ADMIN_PERMISSIONS },
      note: '',
    });
    setModalOpen(true);
  }

  function openEditModal(record: AdminRecord) {
    setEditingRecord(record);
    setSelectedLinkedUser(undefined);
    setNameTouched(true);
    setFormError(null);
    setForm({
      idType: record.idType,
      email: record.email,
      uid: record.uid || (record.idType === 'uid' ? record.id : ''),
      displayName: record.displayName,
      photoURL: record.photoURL,
      role: record.role,
      permissions: { ...record.permissions },
      note: record.note || '',
    });
    setModalOpen(true);
  }

  const editingSelf = Boolean(editingRecord && isSameAdminRecord(editingRecord, user));

  const handleRoleChange = (nextRole: AdminRole) => {
    if (editingSelf) return;
    setForm((prev) => ({
      ...prev,
      role: nextRole,
      permissions:
        nextRole === 'super_admin'
          ? { ...ALL_ADMIN_PERMISSIONS }
          : nextRole === 'admin'
            ? { ...ALL_ADMIN_PERMISSIONS }
            : prev.role === 'super_admin'
              ? { ...ADMIN_ROLE_META.editor.defaultPermissions }
              : prev.permissions,
    }));
    setFormError(null);
  };

  const handlePermissionToggle = (key: AdminPermissionKey) => {
    if (editingSelf || form.role === 'super_admin') return;
    setForm((prev) => {
      const nextPerms: AdminPermissions = {
        ...prev.permissions,
        [key]: !prev.permissions[key],
      };
      const allEnabled = nextPerms.listings && nextPerms.owners && nextPerms.inquiries;
      // If a full Admin has a module turned off, reflect it accurately as a Scoped Admin
      const nextRole: AdminRole = prev.role === 'admin' && !allEnabled ? 'editor' : prev.role;
      return {
        ...prev,
        role: nextRole,
        permissions: nextPerms,
      };
    });
    setFormError(null);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const validationError = validateAdminInput(form, enrichedFirestoreAdmins, editingRecord?.id);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editingRecord) {
        const updated = await updateAdminAccess(
          editingRecord,
          {
            displayName: form.displayName,
            email: editingRecord.idType === 'uid' ? form.email : editingRecord.email,
            role: editingSelf ? editingRecord.role : form.role,
            permissions: editingSelf ? editingRecord.permissions : normalizePermissions(form.role, form.permissions),
            note: form.note,
          },
          actor
        );
        toast(`Updated access for ${updated.displayName}`, 'ok');
      } else {
        const emailLower = normalizeAdminEmail(form.email);
        const autoLinked =
          selectedLinkedUser ??
          (emailLower ? usersByEmail.get(emailLower) : undefined) ??
          (form.uid.trim() ? usersByUid.get(form.uid.trim()) : undefined);
        const created = await grantAdminAccess(form, actor, autoLinked);
        toast(
          `Granted ${ADMIN_ROLE_META[created.role].label} access to ${created.email || created.displayName}`,
          'ok',
          5000
        );
      }
      setModalOpen(false);
    } catch (err) {
      const msg = errorText(err);
      setFormError(msg);
      toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSuspendToggle = async () => {
    if (!suspendTarget || mutatingId) return;
    const nextStatus = suspendTarget.status === 'suspended' ? 'active' : 'suspended';
    setMutatingId(suspendTarget.id);
    try {
      await setAdminStatus(suspendTarget, nextStatus, actor);
      toast(
        nextStatus === 'suspended'
          ? `Suspended admin access for ${suspendTarget.displayName}`
          : `Reactivated admin access for ${suspendTarget.displayName}`,
        'ok'
      );
      setSuspendTarget(null);
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setMutatingId(null);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget || mutatingId) return;
    setMutatingId(revokeTarget.id);
    try {
      await revokeAdminAccess(revokeTarget, actor);
      toast(`Permanently revoked admin access for ${revokeTarget.displayName}`, 'ok');
      setRevokeTarget(null);
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setMutatingId(null);
    }
  };

  const auditActionStyle = (action: AdminAuditAction): { label: string; cls: string } => {
    switch (action) {
      case 'grant':
        return { label: 'Granted', cls: 'border-emerald-700/35 bg-emerald-600/10 text-emerald-800' };
      case 'update':
        return { label: 'Updated', cls: 'border-[#9A6B3B]/40 bg-[#9A6B3B]/10 text-[#684724]' };
      case 'suspend':
        return { label: 'Suspended', cls: 'border-amber-700/35 bg-amber-500/12 text-amber-900' };
      case 'reactivate':
        return { label: 'Reactivated', cls: 'border-sky-700/35 bg-sky-600/10 text-sky-900' };
      case 'revoke':
        return { label: 'Revoked', cls: 'border-red-600/35 bg-red-500/10 text-red-700' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Firestore Rules Publish Reminder Banner */}
      {permissionRulesMissing && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-600/40 bg-amber-50 p-5 text-sm text-amber-950 space-y-1.5"
        >
          <div className="flex items-center gap-2 font-semibold text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0" /> Publish Updated Firestore Rules to Enable Admin Management
          </div>
          <p className="text-xs leading-relaxed text-amber-900/90">
            Firestore denied access to the admin management collections. Copy the updated{' '}
            <code className="px-1 py-0.5 rounded bg-amber-200/60">firestore.rules</code> into Firebase Console (
            <strong>Firestore Database → Rules → Publish</strong>) to grant, edit, suspend, and audit admin access in
            real time.
          </p>
        </div>
      )}

      {/* Read-Only Notice for Standard / Scoped Admins */}
      {!canManageAdmins && (
        <div className="rounded-2xl border border-[#181512]/10 bg-[#FAF8F4] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Lock className="w-4 h-4 text-[#9A6B3B] shrink-0 mt-0.5" />
            <div className="text-xs text-[#4A433B] leading-relaxed">
              <strong className="text-[#181512] font-semibold">Read-Only Roster View.</strong> You are signed in as{' '}
              <span className="font-mono text-[#684724]">
                {adminRole ? ADMIN_ROLE_META[adminRole].label : 'Admin'}
              </span>
              . Only Super Admins can grant, modify, suspend, or revoke admin access.
            </div>
          </div>
        </div>
      )}

      {/* Admin Access Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="panel p-5">
          <span className="mono-label block text-[#786F63] mb-1.5">Active Admins</span>
          <div className="font-display font-light text-3xl text-[#181512]">{activeCount}</div>
          <span className="text-[11px] font-mono text-emerald-700 mt-1.5 block">
            {superAdminCount} Super {superAdminCount === 1 ? 'Admin' : 'Admins'}
          </span>
        </div>

        <div className="panel p-5">
          <span className="mono-label block text-[#786F63] mb-1.5">Pending First Sign-In</span>
          <div className="font-display font-light text-3xl text-[#9A6B3B]">{pendingFirstSignInCount}</div>
          <span className="text-[11px] font-mono text-[#5C5346] mt-1.5 block">
            Pre-authorised by email
          </span>
        </div>

        <div className="panel p-5">
          <span className="mono-label block text-[#786F63] mb-1.5">Suspended</span>
          <div className={`font-display font-light text-3xl ${suspendedCount > 0 ? 'text-amber-700' : 'text-[#181512]'}`}>
            {suspendedCount}
          </div>
          <span className="text-[11px] font-mono text-[#786F63] mt-1.5 block">
            {suspendedCount > 0 ? 'Paused immediately' : 'All accounts active'}
          </span>
        </div>

        <div className="panel p-5">
          <span className="mono-label block text-[#786F63] mb-1.5">Your Authority</span>
          <div className="font-display font-normal text-2xl text-[#684724] mt-1 truncate">
            {isRootOwner ? 'Primary Owner' : adminRole ? ADMIN_ROLE_META[adminRole].label : 'Admin'}
          </div>
          <span className="text-[11px] font-mono text-[#5C5346] mt-1.5 block">
            {canManageAdmins ? 'Can grant & revoke access' : 'Roster view only'}
          </span>
        </div>
      </div>

      {/* Sub-view Switcher & Primary CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-[#181512]/10 bg-[#EFEAE1] p-1">
            <button
              type="button"
              onClick={() => setSubView('roster')}
              className={`px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                subView === 'roster'
                  ? 'bg-[#9A6B3B] text-white font-semibold shadow-xs'
                  : 'text-[#5C5346] hover:text-[#181512]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Roster ({fullRoster.length})</span>
            </button>

            {canManageAdmins && (
              <>
                <button
                  type="button"
                  onClick={() => setSubView('directory')}
                  className={`px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    subView === 'directory'
                      ? 'bg-[#9A6B3B] text-white font-semibold shadow-xs'
                      : 'text-[#5C5346] hover:text-[#181512]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Signed-in Users ({eligibleDirectoryUsers.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('audit')}
                  className={`px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    subView === 'audit'
                      ? 'bg-[#9A6B3B] text-white font-semibold shadow-xs'
                      : 'text-[#5C5346] hover:text-[#181512]'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Audit Log ({auditLogs.length})</span>
                </button>
              </>
            )}
          </div>
        </div>

        {canManageAdmins && (
          <button
            type="button"
            onClick={() => openGrantModal()}
            className="btn-gold !py-2.5 !px-5 self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" /> Grant Admin Access
          </button>
        )}
      </div>

      {/* ── SUB-VIEW 1: ADMIN ROSTER ───────────────────────────────── */}
      {subView === 'roster' && (
        <div className="space-y-5">
          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#786F63]" />
              <input
                className="lux-input !pl-10 !py-2.5 !text-xs"
                placeholder="Search admins by name, email, UID, or note..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl border border-[#181512]/10 bg-[#EFEAE1] p-1">
                {(['all', 'active', 'suspended'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-3 py-1 text-[11px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer ${
                      statusFilter === s
                        ? 'bg-[#9A6B3B] text-white font-semibold shadow-xs'
                        : 'text-[#5C5346] hover:text-[#181512]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <div className="flex rounded-xl border border-[#181512]/10 bg-[#EFEAE1] p-1">
                {(['all', 'super_admin', 'admin', 'editor'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`px-3 py-1 text-[11px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer ${
                      roleFilter === r
                        ? 'bg-[#9A6B3B] text-white font-semibold shadow-xs'
                        : 'text-[#5C5346] hover:text-[#181512]'
                    }`}
                  >
                    {r === 'all' ? 'All Roles' : ADMIN_ROLE_META[r].shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {adminsLoading && rawAdmins.length === 0 ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="panel p-6 skeleton h-28" />
              ))}
            </div>
          ) : filteredRoster.length === 0 ? (
            <div className="panel p-14 text-center space-y-4">
              <Shield className="w-10 h-10 text-[#9A6B3B] mx-auto" />
              <h3 className="font-display text-2xl text-[#181512]">No admins matched</h3>
              <p className="text-sm text-[#6E6559] max-w-sm mx-auto">
                Adjust your search or role filters, or grant access to a new team member.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRoster.map((rec) => {
                const isSelf = isSameAdminRecord(rec, user);
                const isSuspended = rec.status === 'suspended';
                const isPendingSignIn =
                  !rec.isRootOwner && rec.status === 'active' && rec.idType === 'email' && !rec.uid && !rec.lastSignInAt;
                const roleBadge = rec.isRootOwner
                  ? {
                      label: 'Primary Owner',
                      cls: 'border-[#9A6B3B]/50 bg-gradient-to-r from-[#F7E9CF]/80 to-[#E6CA9E]/55 text-[#5C3D1E]',
                      icon: <Crown className="w-3 h-3 text-[#9A6B3B]" />,
                    }
                  : rec.role === 'super_admin'
                    ? {
                        label: 'Super Admin',
                        cls: 'border-[#9A6B3B]/40 bg-[#9A6B3B]/10 text-[#684724]',
                        icon: <ShieldCheck className="w-3 h-3" />,
                      }
                    : rec.role === 'editor'
                      ? {
                          label: 'Scoped Admin',
                          cls: 'border-sky-700/30 bg-sky-600/10 text-sky-900',
                          icon: <SlidersHorizontal className="w-3 h-3" />,
                        }
                      : {
                          label: 'Admin',
                          cls: 'border-[#181512]/20 bg-[#181512]/[0.05] text-[#24201B]',
                          icon: <Shield className="w-3 h-3" />,
                        };

                return (
                  <div
                    key={rec.id}
                    className={`panel p-5 md:p-6 transition-all duration-300 flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
                      isSuspended
                        ? 'border-red-500/25 bg-[#FEFBF9] opacity-90'
                        : rec.isRootOwner
                          ? 'border-[#9A6B3B]/35 bg-[#FDFBF7]'
                          : 'hover:border-[#9A6B3B]/45'
                    }`}
                  >
                    {/* Left Identity & Scopes */}
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      <AdminAvatar
                        name={rec.displayName}
                        email={rec.email}
                        photoURL={rec.photoURL}
                        role={rec.role}
                        isRootOwner={rec.isRootOwner}
                        suspended={isSuspended}
                      />

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-display text-2xl text-[#181512] truncate">{rec.displayName}</h3>

                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border font-medium ${roleBadge.cls}`}
                          >
                            {roleBadge.icon}
                            <span>{roleBadge.label}</span>
                          </span>

                          {isSuspended ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border border-red-600/35 bg-red-500/10 text-red-700 font-medium">
                              <PauseCircle className="w-3 h-3" />
                              Suspended
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border border-emerald-700/30 bg-emerald-600/10 text-emerald-800">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                              Active
                            </span>
                          )}

                          {isPendingSignIn && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border border-amber-700/30 bg-amber-500/10 text-amber-900"
                              title="Access is active and ready; this account has not signed in to Studio yet."
                            >
                              <Clock className="w-3 h-3" />
                              Awaiting first sign-in
                            </span>
                          )}

                          {rec.idType === 'uid' && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border border-[#181512]/15 bg-[#F3EFE7] text-[#5C5346]"
                              title="Granted by Firebase UID"
                            >
                              <KeyRound className="w-3 h-3" />
                              UID
                            </span>
                          )}

                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider bg-[#181512] text-white">
                              You
                            </span>
                          )}
                        </div>

                        {/* Email & UID */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#5C5346]">
                          {rec.email && (
                            <button
                              type="button"
                              onClick={() => copyText(`email:${rec.id}`, rec.email, 'email')}
                              className="inline-flex items-center gap-1.5 hover:text-[#9A6B3B] transition-colors cursor-pointer"
                              title="Copy email address"
                            >
                              <Mail className="w-3.5 h-3.5 text-[#9A6B3B]" />
                              <span>{rec.email}</span>
                              {copiedKey === `email:${rec.id}` ? (
                                <Check className="w-3 h-3 text-emerald-700" />
                              ) : (
                                <Copy className="w-3 h-3 opacity-50" />
                              )}
                            </button>
                          )}

                          {rec.uid && (
                            <>
                              {rec.email && <span className="text-[#181512]/25">·</span>}
                              <button
                                type="button"
                                onClick={() => copyText(`uid:${rec.id}`, rec.uid!, 'UID')}
                                className="inline-flex items-center gap-1 text-[11px] text-[#786F63] hover:text-[#181512] transition-colors cursor-pointer"
                                title={`Copy UID: ${rec.uid}`}
                              >
                                <span>UID: {rec.uid.length > 14 ? `${rec.uid.slice(0, 12)}…` : rec.uid}</span>
                                {copiedKey === `uid:${rec.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-700" />
                                ) : (
                                  <Copy className="w-2.5 h-2.5 opacity-50" />
                                )}
                              </button>
                            </>
                          )}
                        </div>

                        {rec.note && (
                          <p className="text-xs text-[#5C5346] leading-relaxed">{rec.note}</p>
                        )}

                        {/* Module Permissions Pills */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {ADMIN_PERMISSION_LIST.map((perm) => {
                            const enabled = !isSuspended && (rec.role === 'super_admin' || rec.permissions[perm.key]);
                            return (
                              <span
                                key={perm.key}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono uppercase tracking-wider border ${
                                  enabled
                                    ? 'border-[#9A6B3B]/30 bg-[#FAF6EE] text-[#5C3D1E]'
                                    : 'border-[#181512]/8 bg-[#F8F7F4] text-[#9A9083] line-through'
                                }`}
                              >
                                {perm.key === 'listings' && <Building2 className="w-3 h-3" />}
                                {perm.key === 'owners' && <Users className="w-3 h-3" />}
                                {perm.key === 'inquiries' && <Inbox className="w-3 h-3" />}
                                <span>{perm.shortLabel}</span>
                              </span>
                            );
                          })}

                          {rec.role === 'super_admin' && !isSuspended && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono uppercase tracking-wider border border-[#9A6B3B]/45 bg-[#9A6B3B]/12 text-[#5C3D1E] font-medium">
                              <ShieldCheck className="w-3 h-3" />
                              Admin Control
                            </span>
                          )}
                        </div>

                        {/* Provenance & Last Active Metadata */}
                        {!rec.isRootOwner && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[#786F63] pt-0.5">
                            {rec.grantedByEmail && (
                              <span>
                                Granted by <span className="text-[#4A433B]">{rec.grantedByEmail}</span>
                                {rec.grantedAt ? ` · ${formatDateShort(rec.grantedAt)}` : ''}
                              </span>
                            )}
                            {rec.lastSignInAt && (
                              <>
                                {rec.grantedByEmail && <span>·</span>}
                                <span className="text-emerald-800/90">
                                  Last active {formatTimestamp(rec.lastSignInAt)}
                                </span>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Action Controls */}
                    {canManageAdmins && (
                      <div className="flex items-center justify-end gap-2 border-t lg:border-t-0 pt-4 lg:pt-0 border-[#181512]/[0.08] shrink-0">
                        {rec.isRootOwner ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#9A6B3B]/30 bg-[#FAF6EE] text-[10px] font-mono uppercase tracking-widest text-[#684724]">
                            <Lock className="w-3.5 h-3.5 text-[#9A6B3B]" /> Protected Root
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-[#9A6B3B] text-[#4A433B] hover:text-[#181512] transition-colors cursor-pointer"
                              title={isSelf ? 'Edit display name & note' : 'Edit role & permissions'}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setSuspendTarget(rec)}
                              className={`p-2.5 rounded-lg border transition-colors ${
                                isSelf
                                  ? 'border-[#181512]/8 bg-[#F8F7F4] text-[#B5ABA0] cursor-not-allowed'
                                  : isSuspended
                                    ? 'border-emerald-700/35 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer'
                                    : 'border-[#181512]/12 bg-[#ffffff] hover:border-amber-600/60 text-[#4A433B] hover:text-amber-800 cursor-pointer'
                              }`}
                              title={
                                isSelf
                                  ? 'Another Super Admin must suspend your account'
                                  : isSuspended
                                    ? 'Reactivate Admin Access'
                                    : 'Suspend Admin Access'
                              }
                            >
                              {isSuspended ? <PlayCircle className="w-4 h-4" /> : <PauseCircle className="w-4 h-4" />}
                            </button>

                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setRevokeTarget(rec)}
                              className={`p-2.5 rounded-lg border transition-colors ${
                                isSelf
                                  ? 'border-[#181512]/8 bg-[#F8F7F4] text-[#B5ABA0] cursor-not-allowed'
                                  : 'border-[#181512]/12 bg-[#ffffff] hover:border-red-500/50 text-[#6E6559] hover:text-red-600 cursor-pointer'
                              }`}
                              title={
                                isSelf
                                  ? 'Another Super Admin must revoke your account'
                                  : 'Revoke Admin Access Permanently'
                              }
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── SUB-VIEW 2: SIGNED-IN USERS DIRECTORY (SUPER ADMIN) ────── */}
      {subView === 'directory' && canManageAdmins && (
        <div className="space-y-5">
          <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#786F63]" />
              <input
                className="lux-input !pl-10 !py-2.5 !text-xs"
                placeholder="Search signed-in Google users by name, email, or UID..."
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
              />
            </div>

            <p className="text-xs font-mono text-[#6E6559]">
              Tip: You can also pre-authorise any Google email before their first sign-in.
            </p>
          </div>

          {usersLoading && directoryUsers.length === 0 ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="panel p-5 skeleton h-20" />
              ))}
            </div>
          ) : filteredDirectoryUsers.length === 0 ? (
            <div className="panel p-14 text-center space-y-4">
              <UserCheck className="w-10 h-10 text-[#9A6B3B] mx-auto" />
              <h3 className="font-display text-2xl text-[#181512]">
                {eligibleDirectoryUsers.length === 0 ? 'All signed-in users are already admins' : 'No matching users'}
              </h3>
              <p className="text-sm text-[#6E6559] max-w-md mx-auto">
                Anyone who signs in with Google on this site appears here automatically. You can also grant access to
                any Google email in advance.
              </p>
              <button type="button" onClick={() => openGrantModal()} className="btn-gold !py-2.5 !px-5 mt-2">
                <Plus className="w-4 h-4" /> Grant Access by Email
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDirectoryUsers.map((u) => (
                <div
                  key={u.uid}
                  className="panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#9A6B3B]/45 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <AdminAvatar name={u.displayName} email={u.email} photoURL={u.photoURL} />
                    <div className="min-w-0">
                      <h4 className="font-display text-xl text-[#181512] truncate">{u.displayName}</h4>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono text-[#5C5346] mt-0.5">
                        {u.email && <span>{u.email}</span>}
                        <span className="text-[#786F63] text-[11px]">UID: {u.uid.slice(0, 12)}…</span>
                        {u.updatedAt && (
                          <span className="text-[#786F63] text-[11px]">Last seen {formatDateShort(u.updatedAt)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openGrantModal(u)}
                    className="btn-quiet !py-2 !px-4 !text-[10.5px] !border-[#9A6B3B]/45 !text-[#684724] shrink-0 self-end sm:self-center"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#9A6B3B]" /> Grant Access
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── SUB-VIEW 3: IMMUTABLE AUDIT LOG (SUPER ADMIN) ──────────── */}
      {subView === 'audit' && canManageAdmins && (
        <div className="space-y-4">
          {auditLoading && auditLogs.length === 0 ? (
            <div className="panel p-10 skeleton h-40" />
          ) : auditLogs.length === 0 ? (
            <div className="panel p-14 text-center space-y-4">
              <History className="w-10 h-10 text-[#9A6B3B] mx-auto" />
              <h3 className="font-display text-2xl text-[#181512]">No access activity yet</h3>
              <p className="text-sm text-[#6E6559] max-w-md mx-auto">
                Every admin grant, role update, suspension, reactivation, and revocation is recorded here permanently
                as an append-only audit log.
              </p>
            </div>
          ) : (
            <div className="panel divide-y divide-[#181512]/[0.07] overflow-hidden">
              {auditLogs.map((entry: AdminAuditLog) => {
                const badge = auditActionStyle(entry.action);
                return (
                  <div
                    key={entry.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F4]/70 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border font-medium ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-medium text-sm text-[#181512]">{entry.targetName}</span>
                        {entry.targetEmail && (
                          <span className="text-xs font-mono text-[#6E6559]">({entry.targetEmail})</span>
                        )}
                      </div>
                      <p className="text-xs text-[#4A433B] leading-relaxed">{entry.summary}</p>
                    </div>

                    <div className="text-left sm:text-right text-[11px] font-mono text-[#786F63] shrink-0 space-y-0.5">
                      <div>by {entry.actorEmail || entry.actorUid}</div>
                      <div>{formatTimestamp(entry.createdAt)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── MODAL: GRANT / EDIT ADMIN ACCESS ───────────────────────── */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#181512]/45 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <div className="panel panel-glass max-w-2xl w-full p-6 sm:p-8 my-auto max-h-[92vh] overflow-y-auto space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#181512]/[0.08] pb-5">
              <div>
                <span className="mono-label text-[#9A6B3B] block mb-1.5">
                  {editingRecord ? 'Modify Studio Privileges' : 'Authorise Team Member'}
                </span>
                <h2 className="font-display text-3xl text-[#181512]">
                  {editingRecord ? `Edit ${editingRecord.displayName}` : 'Grant Admin Access'}
                </h2>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg border border-[#181512]/10 bg-white hover:border-[#9A6B3B] text-[#5C5346] hover:text-[#181512] transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-6">
              {/* Identity Input Section */}
              {!editingRecord ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <label className="mono-label text-[#4A433B]">Grant Method</label>
                    <div className="flex rounded-xl border border-[#181512]/10 bg-[#EFEAE1] p-1">
                      {(['email', 'uid'] as AdminIdentityMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setForm((prev) => ({ ...prev, idType: mode }));
                            setFormError(null);
                          }}
                          className={`px-3 py-1 text-[10.5px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer ${
                            form.idType === mode
                              ? 'bg-[#9A6B3B] text-white font-semibold'
                              : 'text-[#5C5346] hover:text-[#181512]'
                          }`}
                        >
                          {mode === 'email' ? 'By Google Email' : 'By Firebase UID'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {form.idType === 'email' ? (
                    <div className="space-y-2">
                      <label htmlFor="admin-email-input" className="mono-label block">
                        Google Email Address <span className="text-[#9A6B3B]">*</span>
                      </label>
                      <input
                        id="admin-email-input"
                        type="email"
                        autoFocus
                        required
                        className="lux-input"
                        placeholder="colleague@gmail.com"
                        value={form.email}
                        onChange={(e) => {
                          const nextEmail = e.target.value;
                          setSelectedLinkedUser(undefined);
                          setForm((prev) => ({
                            ...prev,
                            email: nextEmail,
                            uid: '',
                            photoURL: undefined,
                            displayName:
                              !nameTouched && nextEmail.includes('@')
                                ? inferDisplayNameFromEmail(nextEmail)
                                : prev.displayName,
                          }));
                          setFormError(null);
                        }}
                      />
                      <p className="text-[11px] text-[#6E6559]">
                        Works immediately even if this person has never signed in yet. Access activates as soon as they
                        sign in with Google.
                      </p>

                      {emailSuggestions.length > 0 && (
                        <div className="pt-1 space-y-1.5">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-[#786F63] block">
                            Quick pick from signed-in users:
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {emailSuggestions.map((u) => (
                              <button
                                key={u.uid}
                                type="button"
                                onClick={() => {
                                  setSelectedLinkedUser(u);
                                  setNameTouched(true);
                                  setForm((prev) => ({
                                    ...prev,
                                    email: u.email,
                                    uid: u.uid,
                                    displayName: u.displayName,
                                    photoURL: u.photoURL,
                                  }));
                                  setFormError(null);
                                }}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#181512]/12 bg-[#FAF8F4] hover:border-[#9A6B3B] text-xs text-[#3D362E] transition-colors cursor-pointer"
                              >
                                <span className="font-medium">{u.displayName}</span>
                                <span className="font-mono text-[10.5px] text-[#786F63]">{u.email}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="admin-uid-input" className="mono-label block">
                          Firebase UID <span className="text-[#9A6B3B]">*</span>
                        </label>
                        <input
                          id="admin-uid-input"
                          type="text"
                          autoFocus
                          required
                          className="lux-input font-mono text-xs"
                          placeholder="e.g. xK9aP2mQ..."
                          value={form.uid}
                          onChange={(e) => {
                            setForm((prev) => ({ ...prev, uid: e.target.value }));
                            setFormError(null);
                          }}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="admin-opt-email-input" className="mono-label block">
                          Email (Optional Reference)
                        </label>
                        <input
                          id="admin-opt-email-input"
                          type="email"
                          className="lux-input"
                          placeholder="colleague@gmail.com"
                          value={form.email}
                          onChange={(e) => {
                            setForm((prev) => ({ ...prev, email: e.target.value }));
                            setFormError(null);
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#181512]/10 bg-[#FAF8F4] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AdminAvatar
                      name={editingRecord.displayName}
                      email={editingRecord.email}
                      photoURL={editingRecord.photoURL}
                      role={form.role}
                      suspended={editingRecord.status === 'suspended'}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#181512] truncate">
                        {editingRecord.email || editingRecord.id}
                      </div>
                      <div className="text-[11px] font-mono text-[#786F63]">
                        {editingRecord.idType === 'email' ? 'Email-keyed admin record' : `UID-keyed record · ${editingRecord.id}`}
                      </div>
                    </div>
                  </div>
                  {editingSelf && (
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider bg-[#181512] text-white shrink-0">
                      Your Account
                    </span>
                  )}
                </div>
              )}

              {/* Display Name & Note */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="admin-name-input" className="mono-label block">
                    Display Name
                  </label>
                  <input
                    id="admin-name-input"
                    type="text"
                    maxLength={128}
                    className="lux-input"
                    placeholder="e.g. Sara Rahman"
                    value={form.displayName}
                    onChange={(e) => {
                      setNameTouched(true);
                      setForm((prev) => ({ ...prev, displayName: e.target.value }));
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-note-input" className="mono-label block">
                    Internal Note / Department
                  </label>
                  <input
                    id="admin-note-input"
                    type="text"
                    maxLength={300}
                    className="lux-input"
                    placeholder="e.g. Rajshahi Sales Coordinator"
                    value={form.note}
                    onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
                  />
                </div>
              </div>

              {/* Role Selection */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="mono-label">Access Role</span>
                  {editingSelf && (
                    <span className="text-[11px] font-mono text-amber-800">
                      Self role &amp; permissions locked for safety
                    </span>
                  )}
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  {(['super_admin', 'admin', 'editor'] as AdminRole[]).map((roleKey) => {
                    const meta = ADMIN_ROLE_META[roleKey];
                    const selected = form.role === roleKey;
                    return (
                      <button
                        key={roleKey}
                        type="button"
                        disabled={editingSelf}
                        onClick={() => handleRoleChange(roleKey)}
                        className={`text-left p-4 rounded-2xl border transition-all ${
                          editingSelf ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                        } ${
                          selected
                            ? 'border-[#9A6B3B] bg-[#FAF6EE] shadow-xs ring-2 ring-[#9A6B3B]/15'
                            : 'border-[#181512]/12 bg-white hover:border-[#9A6B3B]/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#181512]">
                            {meta.label}
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              selected ? 'border-[#9A6B3B] bg-[#9A6B3B] text-white' : 'border-[#181512]/25'
                            }`}
                          >
                            {selected && <Check className="w-2.5 h-2.5" />}
                          </span>
                        </div>
                        <p className="text-[11.5px] text-[#5C5346] leading-relaxed">{meta.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Granular Module Permissions */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="mono-label">Module Permissions</span>
                  <span className="text-[11px] font-mono text-[#786F63]">
                    {form.role === 'super_admin'
                      ? 'All modules + Admin Management included'
                      : 'Enforced in Firestore security rules & API'}
                  </span>
                </div>

                <div className="space-y-2">
                  {ADMIN_PERMISSION_LIST.map((perm) => {
                    const checked = form.role === 'super_admin' ? true : form.permissions[perm.key];
                    const locked = editingSelf || form.role === 'super_admin';
                    return (
                      <label
                        key={perm.key}
                        className={`flex items-start justify-between gap-4 p-3.5 rounded-xl border transition-colors ${
                          locked ? 'cursor-default opacity-85' : 'cursor-pointer'
                        } ${
                          checked
                            ? 'border-[#9A6B3B]/35 bg-[#FAF6EE]/70'
                            : 'border-[#181512]/10 bg-[#F8F7F4]'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              checked ? 'bg-[#9A6B3B]/15 text-[#684724]' : 'bg-[#181512]/[0.06] text-[#786F63]'
                            }`}
                          >
                            {perm.key === 'listings' && <Building2 className="w-4 h-4" />}
                            {perm.key === 'owners' && <Users className="w-4 h-4" />}
                            {perm.key === 'inquiries' && <Inbox className="w-4 h-4" />}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#181512]">{perm.label}</div>
                            <div className="text-xs text-[#5C5346] leading-relaxed">{perm.description}</div>
                          </div>
                        </div>

                        <div className="pt-1 shrink-0">
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={checked}
                            disabled={locked}
                            onChange={() => handlePermissionToggle(perm.key)}
                          />
                          <span
                            className={`w-10 h-6 rounded-full p-0.5 transition-colors inline-flex items-center ${
                              checked ? 'bg-[#9A6B3B] justify-end' : 'bg-[#181512]/20 justify-start'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/35 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#181512]/[0.08]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="btn-ghost !py-2.5 !px-5"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-gold !py-2.5 !px-6">
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving…</span>
                    </>
                  ) : editingRecord ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save Changes</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Grant Admin Access</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: SUSPEND / REACTIVATE CONFIRMATION ───────────────── */}
      {suspendTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#181512]/45 backdrop-blur-md flex items-center justify-center p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget && !mutatingId) setSuspendTarget(null);
          }}
        >
          <div className="panel panel-glass max-w-md w-full p-8 text-center space-y-6">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                suspendTarget.status === 'suspended'
                  ? 'bg-emerald-500/12 text-emerald-700'
                  : 'bg-amber-500/15 text-amber-700'
              }`}
            >
              {suspendTarget.status === 'suspended' ? (
                <PlayCircle className="w-6 h-6" />
              ) : (
                <ShieldAlert className="w-6 h-6" />
              )}
            </div>
            <div>
              <h3 className="font-display text-2xl text-[#181512]">
                {suspendTarget.status === 'suspended' ? 'Reactivate Admin Access?' : 'Suspend Admin Access?'}
              </h3>
              <p className="text-sm text-[#4A433B] mt-2 leading-relaxed">
                {suspendTarget.status === 'suspended' ? (
                  <>
                    Restore <strong className="text-[#181512]">{suspendTarget.displayName}</strong> (
                    {suspendTarget.email || suspendTarget.id}) to active{' '}
                    <strong className="text-[#181512]">{ADMIN_ROLE_META[suspendTarget.role].label}</strong> access?
                  </>
                ) : (
                  <>
                    Temporarily pause Studio access for{' '}
                    <strong className="text-[#181512]">{suspendTarget.displayName}</strong>? They will immediately lose
                    read/write permissions until you reactivate them.
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={Boolean(mutatingId)}
                onClick={() => setSuspendTarget(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(mutatingId)}
                onClick={handleConfirmSuspendToggle}
                className={
                  suspendTarget.status === 'suspended'
                    ? 'btn-gold !py-3 !px-6'
                    : 'btn-quiet !py-3 !px-6 !border-amber-700/45 !bg-amber-50 !text-amber-900'
                }
              >
                {mutatingId === suspendTarget.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : suspendTarget.status === 'suspended' ? (
                  'Reactivate Access'
                ) : (
                  'Suspend Immediately'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: REVOKE ADMIN CONFIRMATION ───────────────────────── */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#181512]/45 backdrop-blur-md flex items-center justify-center p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget && !mutatingId) setRevokeTarget(null);
          }}
        >
          <div className="panel panel-glass max-w-md w-full p-8 text-center space-y-6">
            <div className="w-12 h-12 rounded-full bg-red-500/12 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-2xl text-[#181512]">Revoke Admin Access?</h3>
              <p className="text-sm text-[#4A433B] mt-2 leading-relaxed">
                Permanently remove <strong className="text-[#181512]">{revokeTarget.displayName}</strong> (
                {revokeTarget.email || revokeTarget.id}) from the admin roster? They will immediately lose all Studio
                permissions. You can grant them access again later if needed.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={Boolean(mutatingId)}
                onClick={() => setRevokeTarget(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(mutatingId)}
                onClick={handleConfirmRevoke}
                className="btn-danger btn-quiet !py-3 !px-6"
              >
                {mutatingId === revokeTarget.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Revoke permanently'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
