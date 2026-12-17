import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ExternalLink,
  Pencil,
  Copy,
  Trash2,
  Archive,
  RotateCcw,
  Sparkles,
  Building,
  Building2,
  CornerDownRight,
  Home,
  CheckCircle2,
  Clock,
  Inbox,
  Database,
  Eye,
  Phone,
  Mail,
  Calendar,
  AlertTriangle,
  BadgeCheck,
  MapPin,
  UserRound,
  Users,
  Loader2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  useAllListings,
  useInquiries,
  deleteListing,
  duplicateListing,
  setPublishState,
  seedListings,
  setInquiryStatus,
  deleteInquiry,
} from '../../lib/listings';
import { deleteOwner, useOwners } from '../../lib/owners';
import { useAdmins } from '../../lib/admins';
import { SEED_LISTINGS } from '../../data/seedListings';
import { validateListing } from '../../lib/listingValidation';
import { displayTitle, hasCustomName, isPriceAsTitle, priceLabel } from '../../lib/significance';
import { displayPropertyId, isValidPropertyId } from '../../lib/propertyId';
import { mailHref, telHref } from '../../lib/contact';
import { scoreListing } from '../../lib/completeness';
import { linkedUnit, resolveOwnerListings, withLinkedUnits, withParent } from '../../lib/hierarchy';
import { formatDuplicateSuccessMessage } from '../../lib/listingCopy';
import { useAuth } from '../../context/AuthContext';
import { Link, navigate } from '../../lib/router';
import { ADMIN_ROLE_META, ROOT_ADMIN_EMAILS } from '../../types/admin';
import { CATEGORY_LABELS, Listing, PublishState } from '../../types/listing';
import { Owner, OWNER_TYPE_LABELS } from '../../types/owner';
import { TourInquiry } from '../../types/property';
import { OwnerAvatar } from '../../components/owner/OwnerAvatar';
import { AdminManagementTab } from '../../components/manage/AdminManagementTab';
import { useToasts, errorText } from '../../components/manage/feedback';
import logoImg from '../../assets/logo.webp';

type DashboardTab = 'listings' | 'owners' | 'inquiries' | 'admins';

export const ManageDashboard: React.FC = () => {
  const { user, logOut, adminPermissions, canManageAdmins, isRootOwner, adminRole } = useAuth();
  const canListings = adminPermissions.listings;
  const canOwners = adminPermissions.owners;
  const canInquiries = adminPermissions.inquiries;

  const { listings, loading, error } = useAllListings(canListings);
  const { owners, ownersById, loading: ownersLoading, error: ownersError } = useOwners(canOwners || canListings);
  const { items: inquiries, loading: inqLoading } = useInquiries(canInquiries);
  const { admins: teamAdmins } = useAdmins(true);
  const { push: toast, dismiss: dismissToast, view: toastView } = useToasts();

  const firstAllowedTab: DashboardTab = canListings
    ? 'listings'
    : canOwners
      ? 'owners'
      : canInquiries
        ? 'inquiries'
        : 'admins';

  const [activeTab, setActiveTab] = useState<DashboardTab>(() => {
    const q = new URLSearchParams(window.location.search).get('tab');
    if (q === 'admins') return 'admins';
    if (q === 'owners' && canOwners) return 'owners';
    if (q === 'inquiries' && canInquiries) return 'inquiries';
    if (q === 'listings' && canListings) return 'listings';
    return firstAllowedTab;
  });
  const [openGrantSignal, setOpenGrantSignal] = useState(0);

  // Keep activeTab valid if permissions change in real time
  useEffect(() => {
    if (activeTab === 'listings' && !canListings) setActiveTab(firstAllowedTab);
    else if (activeTab === 'owners' && !canOwners) setActiveTab(firstAllowedTab);
    else if (activeTab === 'inquiries' && !canInquiries) setActiveTab(firstAllowedTab);
  }, [activeTab, canListings, canOwners, canInquiries, firstAllowedTab]);

  const selectTab = (tab: DashboardTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (tab === firstAllowedTab) url.searchParams.delete('tab');
      else url.searchParams.set('tab', tab);
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  };

  const activeAdminsCount =
    ROOT_ADMIN_EMAILS.length + teamAdmins.filter((a) => a.status === 'active').length;
  const [search, setSearch] = useState('');
  const [ownerSearch, setOwnerSearch] = useState('');
  const [ownerTypeFilter, setOwnerTypeFilter] = useState<'all' | 'company' | 'individual'>('all');
  const [filterState, setFilterState] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [filterKind, setFilterKind] = useState<'all' | 'single' | 'project'>('all');
  const [deleteModalListing, setDeleteModalListing] = useState<Listing | null>(null);
  const [deleteModalOwner, setDeleteModalOwner] = useState<Owner | null>(null);
  const [deleteModalInquiry, setDeleteModalInquiry] = useState<TourInquiry | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  // Statistics calculation
  const publishedCount = listings.filter((l) => l.publish === 'published').length;
  const draftCount = listings.filter((l) => l.publish === 'draft').length;
  const archivedCount = listings.filter((l) => l.publish === 'archived').length;
  const projectCount = listings.filter((l) => l.kind === 'project').length;
  const companyOwnersCount = owners.filter((o) => o.type === 'company').length;
  const individualOwnersCount = owners.filter((o) => o.type === 'individual').length;
  const availableUnits = listings.reduce((acc, l) => {
    return acc + (l.units || []).filter((u) => u.status === 'available').length;
  }, 0);
  const pendingInquiries = inquiries.filter((i) => i.status === 'pending').length;
  const missingSeedCount = useMemo(
    () => SEED_LISTINGS.filter((s) => !listings.some((l) => l.slug === s.slug)).length,
    [listings]
  );

  const childrenByProject = useMemo(() => {
    const map = new Map<string, Listing[]>();
    for (const l of listings) {
      if (l.parent?.id) {
        map.set(l.parent.id, [...(map.get(l.parent.id) ?? []), l]);
      }
    }
    return map;
  }, [listings]);

  const byId = useMemo(() => {
    const map = new Map<string, Listing>();
    for (const l of listings) {
      map.set(l.id, l.kind === 'project' ? withLinkedUnits(l, childrenByProject.get(l.id) ?? []) : l);
    }
    return map;
  }, [listings, childrenByProject]);

  // Filter listings
  const filteredListings = listings.filter((l) => {
    const eff = l.kind === 'project' ? (byId.get(l.id) ?? l) : l.parent ? withParent(l, byId.get(l.parent.id)) : l;
    if (filterState !== 'all' && l.publish !== filterState) return false;
    if (filterKind !== 'all' && l.kind !== filterKind) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchTitle = eff.title.toLowerCase().includes(q) || displayTitle(eff).toLowerCase().includes(q);
      const matchArea = eff.location.area.toLowerCase().includes(q) || eff.location.address.toLowerCase().includes(q);
      const matchDev = eff.trust.developer.toLowerCase().includes(q);
      const ownerObj = eff.ownerId ? ownersById.get(eff.ownerId) : undefined;
      const matchOwner = ownerObj ? ownerObj.name.toLowerCase().includes(q) : false;
      const matchPropertyId = displayPropertyId(l).toLowerCase().includes(q);
      const matchCategory = (CATEGORY_LABELS[eff.category] || eff.category).toLowerCase().includes(q);
      if (!matchTitle && !matchArea && !matchDev && !matchOwner && !matchPropertyId && !matchCategory) return false;
    }
    return true;
  });

  const ownerListingStats = useMemo(() => {
    const map = new Map<string, { total: number; live: number; direct: number }>();
    for (const o of owners) {
      const resolved = resolveOwnerListings(listings, o.id);
      const live = resolved.filter((l) => l.publish === 'published').length;
      const direct = listings.filter((l) => l.ownerId === o.id).length;
      map.set(o.id, { total: resolved.length, live, direct });
    }
    return map;
  }, [owners, listings]);

  const filteredOwners = useMemo(() => {
    return owners.filter((o) => {
      if (ownerTypeFilter !== 'all' && o.type !== ownerTypeFilter) return false;
      if (ownerSearch.trim()) {
        const q = ownerSearch.toLowerCase();
        const hay = [o.name, o.tagline, o.roleLabel, o.location, o.phone, o.email, o.registrationNo]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [owners, ownerTypeFilter, ownerSearch]);

  // Group child apartment pages directly under their project when both are in filteredListings
  const orderedRows = useMemo(() => {
    const filteredIds = new Set(filteredListings.map((l) => l.id));
    const rows: { listing: Listing; nested: boolean }[] = [];
    for (const l of filteredListings) {
      if (l.parent?.id && filteredIds.has(l.parent.id)) continue; // will be rendered under its parent project
      rows.push({ listing: l, nested: false });
      if (l.kind === 'project') {
        const kids = filteredListings.filter((k) => k.parent?.id === l.id);
        for (const k of kids) rows.push({ listing: k, nested: true });
      }
    }
    return rows;
  }, [filteredListings]);

  const handleDuplicate = async (listing: Listing) => {
    if (duplicatingId) return;
    setDuplicatingId(listing.id);
    const parent = listing.parent?.id ? byId.get(listing.parent.id) ?? null : null;
    const projectChildren = listing.kind === 'project' ? childrenByProject.get(listing.id) : undefined;
    const infoId = toast('Duplicating property listing…', 'info', 10000);
    try {
      const result = await duplicateListing(listing, user?.uid || 'admin', {
        parentProject: parent,
        projectChildren,
      });
      dismissToast(infoId);
      toast(formatDuplicateSuccessMessage(result), 'ok', 5500);
      navigate(`/manage/edit/${result.id}`);
    } catch (err) {
      dismissToast(infoId);
      toast(errorText(err), 'error');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleTogglePublish = async (listing: Listing) => {
    const nextState: PublishState = listing.publish === 'published' ? 'draft' : 'published';
    if (nextState === 'published') {
      const parent = listing.parent?.id ? byId.get(listing.parent.id) ?? null : null;
      const eff = listing.kind === 'project' ? (byId.get(listing.id) ?? listing) : withParent(listing, parent);
      const issues = validateListing(listing, eff, 'publish');
      if (issues.length > 0) {
        toast(`Cannot publish "${listing.title}": ${issues[0].message}`, 'error');
        return;
      }
    }
    try {
      await setPublishState(listing.id, nextState, user?.uid || 'admin');
      toast(
        nextState === 'published'
          ? `Published "${listing.title}"`
          : `Unpublished "${listing.title}" (moved to drafts)`,
        'ok'
      );
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const handleToggleArchive = async (listing: Listing) => {
    const nextState: PublishState = listing.publish === 'archived' ? 'draft' : 'archived';
    try {
      await setPublishState(listing.id, nextState, user?.uid || 'admin');
      toast(
        nextState === 'archived'
          ? `Archived "${listing.title}"`
          : `Restored "${listing.title}" to drafts`,
        'ok'
      );
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteModalListing) return;
    try {
      await deleteListing(deleteModalListing.id);
      toast(`Deleted "${deleteModalListing.title}"`, 'ok');
      setDeleteModalListing(null);
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const confirmDeleteOwner = async () => {
    if (!deleteModalOwner) return;
    try {
      await deleteOwner(deleteModalOwner.id);
      toast(`Deleted owner "${deleteModalOwner.name}"`, 'ok');
      setDeleteModalOwner(null);
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const confirmDeleteInquiry = async () => {
    if (!deleteModalInquiry?.id) return;
    try {
      await deleteInquiry(deleteModalInquiry.id);
      toast(`Deleted inquiry from "${deleteModalInquiry.fullName}"`, 'ok');
      setDeleteModalInquiry(null);
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const { seeded } = await seedListings(user?.uid || 'admin');
      toast(
        seeded > 0
          ? `Seeded ${seeded} Rajshahi seed listing${seeded === 1 ? '' : 's'} (2 projects & 3 units each)!`
          : 'All Rajshahi seed projects and units are already in Firestore.',
        'ok'
      );
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#ffffff] text-[#181512] pb-32">
      {toastView}

      {/* Top Navbar */}
      <header className="border-b border-[#181512]/[0.08] bg-[#ffffff]/90 backdrop-blur-xl sticky top-0 z-40 px-6 md:px-12 py-4">
        <div className="max-w-[90rem] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link to="/" className="brand-mark text-[#181512] flex items-center gap-3 group">
              <img
                src={logoImg}
                alt="Jonopod Properties"
                className="h-7 sm:h-8 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <span className="text-[10px] font-mono tracking-[0.24em] text-[#9A6B3B] uppercase pl-3 border-l border-[#181512]/15">
                Studio
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-4">
            <Link to="/" className="text-xs font-mono tracking-widest text-[#5C5346] hover:text-[#181512] uppercase transition-colors hidden sm:block">
              Public Site
            </Link>
            <div className="h-4 w-px bg-[#181512]/12 hidden sm:block" />
            <div className="flex items-center gap-3">
              <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#9A6B3B]/35 bg-[#FAF6EE] text-[10px] font-mono uppercase tracking-wider text-[#684724]">
                <ShieldCheck className="w-3 h-3 text-[#9A6B3B]" />
                {isRootOwner ? 'Primary Owner' : adminRole ? ADMIN_ROLE_META[adminRole].shortLabel : 'Admin'}
              </span>
              <span className="text-xs font-mono text-[#5C5346] hidden md:inline">
                {user?.email}
              </span>
              <button
                onClick={() => logOut()}
                className="btn-quiet !py-2 !px-3.5 !text-[10px]"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-[90rem] mx-auto px-6 md:px-12 py-10 space-y-10">
        {/* Title and Top Action Strip */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[#181512]/[0.08] pb-8">
          <div>
            <div className="eyebrow mb-4">Architectural Portfolio Management</div>
            <h1 className="font-display font-light text-4xl sm:text-5xl lg:text-6xl leading-[0.95] tracking-[-0.02em] text-[#181512]">
              Residences & <em className="italic text-gradient-gold">Blueprints.</em>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canListings && !loading && missingSeedCount > 0 && (
              <button
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="btn-quiet"
              >
                <Database className="w-4 h-4 text-[#9A6B3B]" />
                <span>{seeding ? 'Seeding...' : 'Seed Rajshahi Projects'}</span>
              </button>
            )}

            {activeTab === 'admins' && canManageAdmins && (
              <button
                type="button"
                id="grant-admin-top-btn"
                onClick={() => setOpenGrantSignal((n) => n + 1)}
                className="btn-gold !py-3 !px-6"
              >
                <UserPlus className="w-4 h-4" /> Grant Admin
              </button>
            )}

            {canOwners && (
              <Link
                to="/manage/owners/new"
                id="new-owner-btn"
                className={activeTab === 'owners' ? 'btn-gold !py-3 !px-6' : 'btn-quiet !py-3 !px-5'}
              >
                <Plus className="w-4 h-4" /> New Owner
              </Link>
            )}

            {canListings && (
              <Link
                to="/manage/new"
                id="new-listing-btn"
                className={activeTab === 'owners' || activeTab === 'admins' ? 'btn-quiet !py-3 !px-5' : 'btn-gold !py-3 !px-6'}
              >
                <Plus className="w-4 h-4" /> New Residence
              </Link>
            )}
          </div>
        </div>

        {/* Statistical Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {canListings && (
            <>
              <div className="panel p-6">
                <span className="mono-label block text-[#786F63] mb-2">Live Residences</span>
                <div className="font-display font-light text-4xl text-[#181512]">{publishedCount}</div>
                <span className="text-[11px] font-mono text-emerald-700 mt-2 block">
                  Visible on public showcase
                </span>
              </div>

              <div className="panel p-6">
                <span className="mono-label block text-[#786F63] mb-2">Draft Blueprints</span>
                <div className="font-display font-light text-4xl text-amber-700">{draftCount}</div>
                <span className="text-[11px] font-mono text-[#786F63] mt-2 block">
                  {archivedCount > 0 ? `${archivedCount} archived in vault` : 'In curation or review'}
                </span>
              </div>

              <div className="panel p-6">
                <span className="mono-label block text-[#786F63] mb-2">Multi-Unit Projects</span>
                <div className="font-display font-light text-4xl text-[#9A6B3B]">{projectCount}</div>
                <span className="text-[11px] font-mono text-[#5C5346] mt-2 block">
                  {availableUnits} total units available
                </span>
              </div>
            </>
          )}

          {canOwners && (
            <div className="panel p-6">
              <span className="mono-label block text-[#786F63] mb-2">Owners &amp; Developers</span>
              <div className="font-display font-light text-4xl text-[#684724]">{owners.length}</div>
              <span className="text-[11px] font-mono text-[#5C5346] mt-2 block">
                {companyOwnersCount} companies · {individualOwnersCount} individuals
              </span>
            </div>
          )}

          {canInquiries && (
            <div className={`panel p-6 ${canListings && canOwners ? 'col-span-2 lg:col-span-1' : ''}`}>
              <span className="mono-label block text-[#786F63] mb-2">Client Inquiries</span>
              <div className="font-display font-light text-4xl text-sky-700">{inquiries.length}</div>
              <span className="text-[11px] font-mono text-amber-700 mt-2 block">
                {pendingInquiries} awaiting response
              </span>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-[#181512]/[0.08] gap-8 overflow-x-auto">
          {canListings && (
            <button
              onClick={() => selectTab('listings')}
              className={`pb-4 text-xs font-mono uppercase tracking-widest relative cursor-pointer whitespace-nowrap ${activeTab === 'listings'
                  ? 'text-[#181512] font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-[#9A6B3B]'
                  : 'text-[#6E6559] hover:text-[#181512]'
                }`}
            >
              All Residences ({listings.length})
            </button>
          )}
          {canOwners && (
            <button
              onClick={() => selectTab('owners')}
              className={`pb-4 text-xs font-mono uppercase tracking-widest relative cursor-pointer whitespace-nowrap ${activeTab === 'owners'
                  ? 'text-[#181512] font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-[#9A6B3B]'
                  : 'text-[#6E6559] hover:text-[#181512]'
                }`}
            >
              Owners ({owners.length})
            </button>
          )}
          {canInquiries && (
            <button
              onClick={() => selectTab('inquiries')}
              className={`pb-4 text-xs font-mono uppercase tracking-widest relative cursor-pointer flex items-center gap-2 whitespace-nowrap ${activeTab === 'inquiries'
                  ? 'text-[#181512] font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-[#9A6B3B]'
                  : 'text-[#6E6559] hover:text-[#181512]'
                }`}
            >
              <span>Inquiries Inbox</span>
              {pendingInquiries > 0 && (
                <span className="w-5 h-5 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {pendingInquiries}
                </span>
              )}
            </button>
          )}
          <button
            id="admin-access-tab"
            onClick={() => selectTab('admins')}
            className={`pb-4 text-xs font-mono uppercase tracking-widest relative cursor-pointer flex items-center gap-2 whitespace-nowrap ${activeTab === 'admins'
                ? 'text-[#181512] font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-[#9A6B3B]'
                : 'text-[#6E6559] hover:text-[#181512]'
              }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#9A6B3B]" />
            <span>Admin Access ({activeAdminsCount})</span>
          </button>
        </div>

        {/* TAB 1: LISTINGS */}
        {activeTab === 'listings' && canListings && (
          <div className="space-y-6">
            {/* Filter & Search Bar */}
            <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#786F63]" />
                <input
                  className="lux-input !pl-10 !py-2.5 !text-xs"
                  placeholder="Search by title, location, owner, developer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl border border-[#181512]/10 bg-[#EFEAE1] p-1">
                  {(['all', 'published', 'draft', 'archived'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setFilterState(s)}
                      className={`px-3 py-1 text-[11px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer ${filterState === s
                          ? 'bg-[#9A6B3B] text-white font-semibold shadow-xs'
                          : 'text-[#5C5346] hover:text-[#181512]'
                        }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="flex rounded-xl border border-[#181512]/10 bg-[#EFEAE1] p-1">
                  {(['all', 'single', 'project'] as const).map((k) => (
                    <button
                      key={k}
                      onClick={() => setFilterKind(k)}
                      className={`px-3 py-1 text-[11px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer ${filterKind === k
                          ? 'bg-[#9A6B3B] text-white font-semibold shadow-xs'
                          : 'text-[#5C5346] hover:text-[#181512]'
                        }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Listings Table / Cards */}
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="panel p-6 skeleton h-28" />
                ))}
              </div>
            ) : filteredListings.length === 0 ? (
              <div className="panel p-16 text-center space-y-4">
                <Home className="w-10 h-10 text-[#9A6B3B] mx-auto" />
                <h3 className="font-display text-2xl text-[#181512]">No residences matched</h3>
                <p className="text-sm text-[#6E6559] max-w-sm mx-auto">
                  Try adjusting your search criteria or create a new architectural listing.
                </p>
                {!loading && missingSeedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleSeed}
                    disabled={seeding}
                    className="btn-gold !py-2.5 !px-5 mt-4"
                  >
                    Seed Rajshahi Projects (2 Projects · 6 Units)
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {orderedRows.map(({ listing, nested }) => {
                  const parent = listing.parent?.id ? byId.get(listing.parent.id) : undefined;
                  const effective =
                    listing.kind === 'project' ? (byId.get(listing.id) ?? listing) : parent ? withParent(listing, parent) : listing;
                  const unit = parent ? linkedUnit(listing, parent) : undefined;
                  const projectChildren = listing.kind === 'project' ? childrenByProject.get(listing.id) ?? [] : [];
                  const linkedOwner = effective.ownerId ? ownersById.get(effective.ownerId) : undefined;
                  const { score } = scoreListing(effective);
                  return (
                    <div
                      key={listing.id}
                      className={`panel p-5 md:p-6 transition-all duration-300 hover:border-[#9A6B3B]/45 flex flex-col md:flex-row md:items-center justify-between gap-6 ${nested ? 'ml-6 md:ml-12 border-l-2 border-l-[#9A6B3B] bg-[#FAF6EE]' : ''
                        }`}
                    >
                      {/* Thumbnail & Info */}
                      <div className="flex items-start gap-5 min-w-0">
                        {nested && (
                          <CornerDownRight className="w-4 h-4 text-[#9A6B3B] shrink-0 mt-7 hidden sm:block" />
                        )}
                        <div className="w-24 h-20 rounded-xl overflow-hidden bg-[#E6DFD3] shrink-0 border border-[#181512]/10 relative">
                          {effective.media.hero.url ? (
                            <img
                              src={effective.media.hero.url}
                              alt={listing.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#786F63]">
                              <Building className="w-6 h-6" />
                            </div>
                          )}
                          <span
                            className={`absolute top-1.5 left-1.5 px-2 py-0.5 rounded text-[8px] font-mono uppercase tracking-wider font-bold ${listing.kind === 'project'
                                ? 'bg-sky-700 text-white'
                                : unit
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-[#9A6B3B] text-white'
                              }`}
                          >
                            {listing.kind === 'project' ? 'project' : unit ? `unit ${unit.code}` : 'single'}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-3 flex-wrap">
                            <h3
                              lang={isPriceAsTitle(listing) ? 'bn' : undefined}
                              className={`${isPriceAsTitle(listing) ? 'font-nakkhatra font-normal' : 'font-display'} text-2xl text-[#181512] truncate`}
                            >
                              {displayTitle(effective)}
                            </h3>
                            {isPriceAsTitle(listing) && (
                              <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase tracking-wider border border-[#9A6B3B]/35 bg-[#9A6B3B]/10 text-[#684724]">
                                Price as Title{hasCustomName(listing) ? ` · ${listing.title}` : ''}
                              </span>
                            )}
                            {parent && (
                              <Link
                                to={`/manage/edit/${parent.id}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#9A6B3B]/35 bg-[#9A6B3B]/10 text-[10px] font-mono uppercase tracking-wider text-[#5C3D1E] hover:border-[#9A6B3B]"
                              >
                                <Building2 className="w-3 h-3 text-[#9A6B3B]" />
                                <span>
                                  {displayTitle(parent)}
                                  {unit ? ` · ${unit.code}` : ''}
                                </span>
                              </Link>
                            )}
                            {linkedOwner && (
                              <Link
                                to={canOwners ? `/manage/owners/edit/${linkedOwner.id}` : `/owner/${linkedOwner.slug}`}
                                className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border border-[#181512]/12 bg-[#FAF7F2] text-[10.5px] font-medium text-[#3D362E] hover:border-[#9A6B3B] hover:text-[#855B30] transition-colors"
                                title={`Linked ${OWNER_TYPE_LABELS[linkedOwner.type]}`}
                              >
                                <OwnerAvatar owner={linkedOwner} size="xs" />
                                <span className="truncate max-w-[160px]">{linkedOwner.name}</span>
                              </Link>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#5C5346] mt-2">
                            {displayPropertyId(listing) && (
                              <>
                                <span className="px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#181512]/10 text-[11px] font-mono text-[#181512] select-all">
                                  {displayPropertyId(listing)}
                                </span>
                                <span>·</span>
                              </>
                            )}
                            <span>{effective.location.area || effective.location.city}</span>
                            <span>·</span>
                            <span lang="bn" className="font-nakkhatra text-sm text-gradient-gold font-normal tracking-normal">
                              {priceLabel(effective)}
                            </span>
                            {listing.kind === 'project' && (
                              <>
                                <span>·</span>
                                <span className="text-[#3D362E]">
                                  {(listing.units || []).length} Units ({(listing.units || []).filter((u) => u.status === 'available').length} Avail)
                                </span>
                                {projectChildren.length > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="text-[#684724]">
                                      {projectChildren.length} Unit {projectChildren.length === 1 ? 'Page' : 'Pages'}
                                    </span>
                                  </>
                                )}
                                <Link
                                  to={`/manage/new?parent=${listing.id}`}
                                  className="text-[#9A6B3B] hover:text-[#684724] underline underline-offset-4"
                                >
                                  + Add Apartment/Flat Page
                                </Link>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right Status, Score & Action Buttons */}
                      <div className="flex items-center justify-between md:justify-end gap-6 border-t md:border-t-0 pt-4 md:pt-0 border-[#181512]/[0.08]">
                        {/* Significance Score Pill */}
                        <div className="text-center" title="Listing Significance Quality Score">
                          <span className="mono-label block text-[9px]">Score</span>
                          <span
                            className={`font-display text-lg font-medium ${score >= 80
                                ? 'text-emerald-700'
                                : score >= 60
                                  ? 'text-[#9A6B3B]'
                                  : 'text-amber-700'
                              }`}
                          >
                            {score}%
                          </span>
                        </div>

                        {/* Publish State Badge */}
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(listing)}
                          className={`px-3 py-1.5 rounded-full text-[10px] font-mono uppercase tracking-widest border transition-all cursor-pointer font-medium ${listing.publish === 'published'
                              ? 'border-emerald-700/40 bg-emerald-600/10 text-emerald-800 hover:bg-emerald-600/20'
                              : listing.publish === 'archived'
                                ? 'border-[#181512]/25 bg-[#181512]/[0.07] text-[#3D362E] hover:bg-[#181512]/12'
                                : 'border-amber-700/40 bg-amber-500/12 text-amber-800 hover:bg-amber-500/20'
                            }`}
                          title={listing.publish === 'published' ? 'Click to unpublish to draft' : 'Click to publish live'}
                        >
                          {listing.publish}
                        </button>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/manage/edit/${listing.id}`}
                            className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-[#9A6B3B] text-[#4A433B] hover:text-[#181512] transition-colors"
                            title="Edit Listing"
                          >
                            <Pencil className="w-4 h-4" />
                          </Link>

                          <a
                            href={`/property/${listing.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-[#9A6B3B] text-[#4A433B] hover:text-[#181512] transition-colors"
                            title="View Presentation"
                          >
                            <Eye className="w-4 h-4" />
                          </a>

                          <button
                            type="button"
                            disabled={duplicatingId !== null}
                            aria-busy={duplicatingId === listing.id}
                            aria-label={`Duplicate ${displayTitle(effective)}`}
                            onClick={() => handleDuplicate(listing)}
                            className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-[#9A6B3B] text-[#4A433B] hover:text-[#181512] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-wait"
                            title={duplicatingId === listing.id ? 'Duplicating listing…' : 'Duplicate Listing'}
                          >
                            {duplicatingId === listing.id ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[#9A6B3B]" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleArchive(listing)}
                            className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-[#9A6B3B] text-[#4A433B] hover:text-[#181512] transition-colors cursor-pointer"
                            title={listing.publish === 'archived' ? 'Restore from Archive to Draft' : 'Archive Residence'}
                          >
                            {listing.publish === 'archived' ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteModalListing(listing)}
                            className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-red-500/50 text-[#6E6559] hover:text-red-600 transition-colors cursor-pointer"
                            title="Delete Residence"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: OWNERS */}
        {activeTab === 'owners' && canOwners && (
          <div className="space-y-6">
            {ownersError && /permission|insufficient/i.test(ownersError) && (
              <div role="alert" className="rounded-2xl border border-amber-600/40 bg-amber-50 p-5 text-sm text-amber-950 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> Publish Updated Firestore Rules to Enable Owners
                </div>
                <p className="text-xs leading-relaxed text-amber-900/90">
                  Showing fallback seed data because Firestore denied access to <code>/owners</code>. Copy the updated <code>firestore.rules</code> into Firebase Console (<strong>Firestore Database → Rules → Publish</strong>) to create, edit, and sync owners.
                </p>
              </div>
            )}

            <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#786F63]" />
                <input
                  className="lux-input !pl-10 !py-2.5 !text-xs"
                  placeholder="Search owners by name, location, phone, registration..."
                  value={ownerSearch}
                  onChange={(e) => setOwnerSearch(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl border border-[#181512]/10 bg-[#EFEAE1] p-1">
                  {(['all', 'company', 'individual'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setOwnerTypeFilter(t)}
                      className={`px-3 py-1 text-[11px] font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer ${
                        ownerTypeFilter === t
                          ? 'bg-[#9A6B3B] text-white font-semibold shadow-xs'
                          : 'text-[#5C5346] hover:text-[#181512]'
                      }`}
                    >
                      {t === 'all' ? 'All' : t === 'company' ? 'Companies' : 'Individuals'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {ownersLoading && owners.length === 0 ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div key={i} className="panel p-6 skeleton h-24" />
                ))}
              </div>
            ) : filteredOwners.length === 0 ? (
              <div className="panel p-16 text-center space-y-4">
                <Users className="w-10 h-10 text-[#9A6B3B] mx-auto" />
                <h3 className="font-display text-2xl text-[#181512]">No owners found</h3>
                <p className="text-sm text-[#6E6559] max-w-sm mx-auto">
                  Add an individual homeowner or real estate company profile to link properties and showcase their portfolio.
                </p>
                <Link to="/manage/owners/new" className="btn-gold !py-2.5 !px-6 mt-2">
                  <Plus className="w-4 h-4" /> Create Owner
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOwners.map((owner) => {
                  const stats = ownerListingStats.get(owner.id) ?? { total: 0, live: 0, direct: 0 };
                  const isCompany = owner.type === 'company';
                  return (
                    <div
                      key={owner.id}
                      className="panel p-5 md:p-6 transition-all duration-300 hover:border-[#9A6B3B]/45 flex flex-col md:flex-row md:items-center justify-between gap-5"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <OwnerAvatar owner={owner} size="md" className="shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <h3 className="font-display text-2xl text-[#181512] truncate">{owner.name}</h3>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-wider border ${
                                isCompany
                                  ? 'border-[#9A6B3B]/35 bg-[#9A6B3B]/10 text-[#684724]'
                                  : 'border-sky-700/30 bg-sky-600/10 text-sky-900'
                              }`}
                            >
                              {isCompany ? <Building2 className="w-3 h-3" /> : <UserRound className="w-3 h-3" />}
                              <span>{OWNER_TYPE_LABELS[owner.type]}</span>
                            </span>
                            {owner.verified && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-700/30 bg-emerald-600/10 text-[9.5px] font-mono uppercase tracking-wider text-emerald-800">
                                <BadgeCheck className="w-3 h-3" /> Verified
                              </span>
                            )}
                            {owner.id.startsWith('seed-') && (
                              <span className="px-2 py-0.5 rounded-full border border-amber-700/30 bg-amber-500/10 text-[9.5px] font-mono uppercase tracking-wider text-amber-800">
                                Seed
                              </span>
                            )}
                          </div>

                          {owner.tagline && (
                            <p className="text-xs text-[#5C5346] mt-1 truncate max-w-xl">{owner.tagline}</p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-mono text-[#6E6559] mt-2">
                            {owner.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-[#9A6B3B]" />
                                {owner.location}
                              </span>
                            )}
                            {owner.phone && (
                              <>
                                {owner.location && <span>·</span>}
                                <span>{owner.phone}</span>
                              </>
                            )}
                            <span>·</span>
                            <span className="text-[#181512] font-medium">
                              {stats.total} {stats.total === 1 ? 'Property' : 'Properties'} ({stats.live} Live)
                            </span>
                            {canListings && (
                              <Link
                                to={`/manage/new?owner=${owner.id}`}
                                className="text-[#9A6B3B] hover:text-[#684724] underline underline-offset-4"
                              >
                                + Add Property
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 border-t md:border-t-0 pt-4 md:pt-0 border-[#181512]/[0.08] shrink-0">
                        <Link
                          to={`/manage/owners/edit/${owner.id}`}
                          className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-[#9A6B3B] text-[#4A433B] hover:text-[#181512] transition-colors"
                          title="Edit Owner"
                        >
                          <Pencil className="w-4 h-4" />
                        </Link>
                        <a
                          href={`/owner/${owner.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-[#9A6B3B] text-[#4A433B] hover:text-[#181512] transition-colors"
                          title="View Public Owner Page"
                        >
                          <Eye className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setDeleteModalOwner(owner)}
                          className="p-2.5 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-red-500/50 text-[#6E6559] hover:text-red-600 transition-colors cursor-pointer"
                          title="Delete Owner"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: INQUIRIES INBOX */}
        {activeTab === 'inquiries' && canInquiries && (
          <div className="space-y-6">
            {inqLoading ? (
              <div className="panel p-10 skeleton h-48" />
            ) : inquiries.length === 0 ? (
              <div className="panel p-16 text-center space-y-4">
                <Inbox className="w-10 h-10 text-[#9A6B3B] mx-auto" />
                <h3 className="font-display text-2xl text-[#181512]">No client inquiries yet</h3>
                <p className="text-sm text-[#6E6559] max-w-sm mx-auto">
                  When sellers or buyers send a message through the Contact section or request a property visit, it will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {inquiries.map((inq) => {
                  const badgeLabel =
                    inq.intent === 'sell'
                      ? 'Sell Property'
                      : inq.intent === 'buy'
                        ? 'Buy / Visit'
                        : inq.intent === 'general'
                          ? 'General Contact'
                          : inq.tourType;
                  const badgeStyle =
                    inq.intent === 'sell'
                      ? 'border-amber-700/35 bg-amber-600/12 text-amber-900'
                      : inq.intent === 'buy'
                        ? 'border-emerald-700/35 bg-emerald-600/12 text-emerald-900'
                        : 'border-sky-700/35 bg-sky-600/10 text-sky-800';

                  return (
                    <div
                      key={inq.id}
                      className="panel p-6 space-y-4 hover:border-[#9A6B3B]/40 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h4 className="font-display text-xl text-[#181512]">{inq.fullName}</h4>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono tracking-wider uppercase border ${badgeStyle}`}
                            >
                              {badgeLabel}
                            </span>
                            {inq.source === 'contact-section' && (
                              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono tracking-wider uppercase bg-[#181512]/[0.06] text-[#5C5346]">
                                Contact Section
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-[#9A6B3B] mt-1">
                            Concerning: {inq.propertyTitle}
                            {inq.propertyId && isValidPropertyId(inq.propertyId) && (
                              <span className="ml-2 px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#181512]/10 text-[10.5px] text-[#181512]">
                                {inq.propertyId}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <select
                            className="lux-select !py-1.5 !text-xs !w-36"
                            value={inq.status}
                            onChange={(e) => {
                              if (inq.id) {
                                setInquiryStatus(inq.id, e.target.value as typeof inq.status);
                                toast(`Inquiry status updated to ${e.target.value}`, 'ok');
                              }
                            }}
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="completed">Completed</option>
                          </select>
                          {inq.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteModalInquiry(inq)}
                              className="p-2 rounded-lg border border-[#181512]/12 bg-[#ffffff] hover:border-red-500/50 text-[#6E6559] hover:text-red-600 transition-colors cursor-pointer"
                              title="Delete Inquiry"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {(inq.location || inq.propertySpec) && (
                        <div className="flex flex-wrap gap-2">
                          {inq.location && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FAF8F5] border border-[#181512]/10 text-xs text-[#3D362E]">
                              <strong className="font-mono text-[10px] uppercase text-[#786F63]">Location:</strong>{' '}
                              {inq.location}
                            </span>
                          )}
                          {inq.propertySpec && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FAF8F5] border border-[#181512]/10 text-xs text-[#3D362E]">
                              <strong className="font-mono text-[10px] uppercase text-[#786F63]">Property:</strong>{' '}
                              {inq.propertySpec}
                            </span>
                          )}
                        </div>
                      )}

                      {inq.message && (
                        <p className="text-sm text-[#3D362E] bg-[#F3EFE7] p-4 rounded-xl border border-[#181512]/[0.07] leading-relaxed">
                          "{inq.message}"
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-6 text-xs font-mono text-[#5C5346] pt-2 border-t border-[#181512]/[0.07]">
                        {inq.phone && (
                          <a href={telHref(inq.phone)} className="flex items-center gap-2 text-[#3D362E] hover:text-[#9A6B3B]">
                            <Phone className="w-3.5 h-3.5 text-[#9A6B3B]" />
                            <span>{inq.phone}</span>
                          </a>
                        )}
                        {inq.email && (
                          <a href={mailHref(inq.email)} className="flex items-center gap-2 text-[#3D362E] hover:text-[#9A6B3B]">
                            <Mail className="w-3.5 h-3.5 text-[#9A6B3B]" />
                            <span>{inq.email}</span>
                          </a>
                        )}
                        {inq.preferredDate && (
                          <span className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-[#786F63]" />
                            <span>Date: {inq.preferredDate}</span>
                          </span>
                        )}
                        <span className="ml-auto text-[#786F63] text-[11px]">
                          Received: {inq.createdAt ? new Date(inq.createdAt).toLocaleDateString() : 'Recent'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: ADMIN ACCESS MANAGEMENT */}
        {activeTab === 'admins' && (
          <AdminManagementTab toast={toast} openGrantSignal={openGrantSignal} />
        )}
      </main>

      {/* Delete Listing Confirmation Modal */}
      {deleteModalListing && (
        <div className="fixed inset-0 z-50 bg-[#181512]/45 backdrop-blur-md flex items-center justify-center p-6">
          <div className="panel panel-glass max-w-md w-full p-8 text-center space-y-6">
            <div className="w-12 h-12 rounded-full bg-red-500/12 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-2xl text-[#181512]">Delete Residence Blueprint?</h3>
              <p className="text-sm text-[#4A433B] mt-2">
                Are you sure you wish to permanently delete <strong className="text-[#181512]">"{deleteModalListing.title}"</strong>? This action cannot be undone.
              </p>
              {deleteModalListing.kind === 'project' && (childrenByProject.get(deleteModalListing.id)?.length ?? 0) > 0 && (
                <p className="text-xs font-mono text-amber-900 bg-amber-500/12 border border-amber-600/30 rounded-xl p-3 mt-3">
                  Note: {childrenByProject.get(deleteModalListing.id)!.length} apartment/flat page(s) are linked to this project and will become standalone if you delete it.
                </p>
              )}
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteModalListing(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="btn-danger btn-quiet !py-3 !px-6"
              >
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Owner Confirmation Modal */}
      {deleteModalOwner && (
        <div className="fixed inset-0 z-50 bg-[#181512]/45 backdrop-blur-md flex items-center justify-center p-6">
          <div className="panel panel-glass max-w-md w-full p-8 text-center space-y-6">
            <div className="w-12 h-12 rounded-full bg-red-500/12 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-2xl text-[#181512]">Delete Owner Profile?</h3>
              <p className="text-sm text-[#4A433B] mt-2">
                Are you sure you wish to permanently delete{' '}
                <strong className="text-[#181512]">&ldquo;{deleteModalOwner.name}&rdquo;</strong>? This action cannot be undone.
              </p>
              {(ownerListingStats.get(deleteModalOwner.id)?.direct ?? 0) > 0 && (
                <p className="text-xs font-mono text-amber-900 bg-amber-500/12 border border-amber-600/30 rounded-xl p-3 mt-3">
                  Note: {ownerListingStats.get(deleteModalOwner.id)!.direct} linked property listing(s) will be cleanly unlinked (not deleted).
                </p>
              )}
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteModalOwner(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteOwner}
                className="btn-danger btn-quiet !py-3 !px-6"
              >
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Inquiry Confirmation Modal */}
      {deleteModalInquiry && (
        <div className="fixed inset-0 z-50 bg-[#181512]/45 backdrop-blur-md flex items-center justify-center p-6">
          <div className="panel panel-glass max-w-md w-full p-8 text-center space-y-6">
            <div className="w-12 h-12 rounded-full bg-red-500/12 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-2xl text-[#181512]">Delete Client Inquiry?</h3>
              <p className="text-sm text-[#4A433B] mt-2">
                Are you sure you want to permanently delete the inquiry from{' '}
                <strong className="text-[#181512]">"{deleteModalInquiry.fullName}"</strong> concerning{' '}
                <strong className="text-[#181512]">"{deleteModalInquiry.propertyTitle}"</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteModalInquiry(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteInquiry}
                className="btn-danger btn-quiet !py-3 !px-6"
              >
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
