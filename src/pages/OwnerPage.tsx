import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  Clock,
  Compass,
  ExternalLink,
  FileBadge2,
  Globe,
  Home,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Share2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { goBack, Link, restorePendingScroll } from '../lib/router';
import { getClientOrigin, usePageSeo } from '../lib/seo';
import { buildOwnerSeo, ROBOTS_NOINDEX } from '../lib/seoSchema';
import { BRAND } from '../lib/seoContent';
import { useOwnerBySlug } from '../lib/owners';
import { useAllListings, usePublishedListings } from '../lib/listings';
import { resolveOwnerListings } from '../lib/hierarchy';
import { mailHref, telHref, waHref } from '../lib/contact';
import { isImageUrl } from '../lib/media';
import { bnLangAttr } from '../lib/typography';
import { CATEGORY_LABELS } from '../types/listing';
import { OwnerAvatar } from '../components/owner/OwnerAvatar';
import { ListingCard } from '../components/property/ListingCard';
import { Footer } from '../components/Footer';
import logoImg from '../assets/logo.webp';

interface OwnerPageProps {
  slug: string;
}

export const OwnerPage: React.FC<OwnerPageProps> = ({ slug }) => {
  const { isAdmin, adminPermissions } = useAuth();
  const canManageListings = isAdmin && adminPermissions.listings;
  const canManageOwners = isAdmin && adminPermissions.owners;
  const { owner, loading: ownerLoading } = useOwnerBySlug(slug);
  const { listings: published, loading: listingsLoading } = usePublishedListings(true);
  const { listings: allListings } = useAllListings(canManageListings);

  const [filter, setFilter] = useState<string>('all');
  const [copied, setCopied] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setFilter('all');
    setCoverFailed(false);
    restorePendingScroll();
  }, [slug]);

  const ownerListings = useMemo(() => {
    if (!owner) return [];
    return resolveOwnerListings(published, owner.id);
  }, [owner, published]);

  const draftCount = useMemo(() => {
    if (!owner || !canManageListings) return 0;
    const allOwned = resolveOwnerListings(allListings, owner.id);
    return allOwned.filter((l) => l.publish !== 'published').length;
  }, [owner, canManageListings, allListings]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    ownerListings.forEach((l) => set.add(l.category));
    return Array.from(set);
  }, [ownerListings]);

  const hasProjects = useMemo(() => ownerListings.some((l) => l.kind === 'project'), [ownerListings]);

  const filteredListings = useMemo(() => {
    if (filter === 'all') return ownerListings;
    if (filter === 'projects') return ownerListings.filter((l) => l.kind === 'project');
    return ownerListings.filter((l) => l.category === filter);
  }, [ownerListings, filter]);

  const showFilterBar = ownerListings.length > 1 && (categories.length > 1 || (hasProjects && ownerListings.some((l) => l.kind === 'single')));

  const seoMeta = useMemo(() => {
    const origin = getClientOrigin();
    if (owner) {
      return buildOwnerSeo(owner, ownerListings, origin);
    }
    if (!ownerLoading) {
      return {
        title: `Owner Profile Not Found | ${BRAND.name}`,
        description: 'This owner or real estate company profile may have been updated or removed.',
        canonicalUrl: origin ? `${origin}/owner/${slug}` : `/owner/${slug}`,
        ogType: 'website' as const,
        ogImage: origin ? `${origin}${BRAND.ogImagePath}` : BRAND.ogImagePath,
        ogImageAlt: BRAND.ogImageAlt,
        robots: ROBOTS_NOINDEX,
        jsonLd: null,
      };
    }
    return null;
  }, [owner, ownerListings, ownerLoading, slug]);

  usePageSeo(seoMeta);

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: owner?.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* user cancelled */
    }
  };

  /* ── Loading State ───────────────────────────────────────────── */
  if (ownerLoading && !owner) {
    return (
      <div className="min-h-screen bg-[#ffffff] max-w-[86rem] mx-auto px-6 md:px-12 pt-24 space-y-8" aria-busy="true">
        <div className="skeleton h-52 w-full rounded-2xl" />
        <div className="flex items-center gap-6">
          <div className="skeleton w-24 h-24 rounded-full shrink-0" />
          <div className="space-y-3 flex-1">
            <div className="skeleton h-8 w-1/3 max-w-sm rounded-lg" />
            <div className="skeleton h-4 w-1/2 max-w-md rounded" />
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-7 pt-6">
          <div className="skeleton h-96 rounded-[28px]" />
          <div className="skeleton h-96 rounded-[28px]" />
          <div className="skeleton h-96 rounded-[28px]" />
        </div>
      </div>
    );
  }

  /* ── 404 Not Found ───────────────────────────────────────────── */
  if (!owner) {
    return (
      <div className="min-h-screen flex flex-col bg-[#ffffff] text-[#181512]">
        <main className="flex-1 min-h-[75vh] flex flex-col items-center justify-center text-center px-6 py-20">
          <span className="text-outline font-display text-[28vw] leading-none select-none" aria-hidden="true">
            404
          </span>
          <h1 className="font-display text-4xl md:text-5xl leading-[1.3] max-w-2xl -mt-10 text-[#181512]">
            Owner Profile Not Found
          </h1>
          <p className="mt-4 text-[#5C5346] max-w-md">
            This owner or real estate company profile may have been updated or removed.
          </p>
          <Link to="/properties" className="btn-gold mt-10">
            Back to Properties
          </Link>
        </main>
        <Footer className="border-t border-[#181512]/[0.08]" />
      </div>
    );
  }

  const hasCover = Boolean(owner.coverUrl && isImageUrl(owner.coverUrl) && !coverFailed);

  const projectCount = ownerListings.filter((l) => l.kind === 'project').length;
  const metrics: { key: string; label: string; value: string; icon: React.ComponentType<{ className?: string }> }[] = [
    {
      key: 'listed',
      label: 'Listed Properties',
      value: String(ownerListings.length),
      icon: Home,
    },
  ];
  if (projectCount > 0) {
    metrics.push({ key: 'projects', label: 'Active Projects', value: String(projectCount), icon: Layers });
  }
  if (owner.establishedYear) {
    metrics.push({
      key: 'est',
      label: 'Established',
      value: String(owner.establishedYear),
      icon: Calendar,
    });
  }
  if (owner.completedProjects && owner.completedProjects > 0) {
    metrics.push({
      key: 'completed',
      label: 'Completed Projects',
      value: `${owner.completedProjects}+`,
      icon: Building2,
    });
  }
  if (owner.location && metrics.length < 4) {
    metrics.push({ key: 'location', label: 'Primary Base', value: owner.location, icon: MapPin });
  }

  const hasDirectContact = Boolean(owner.phone || owner.whatsapp || owner.email || owner.website || owner.facebook);
  const detailRows: { key: string; label: string; value: string; href?: string }[] = [
    ...(owner.roleLabel ? [{ key: 'role', label: 'Role', value: owner.roleLabel }] : []),
    ...(owner.location ? [{ key: 'loc', label: 'Operating Area', value: owner.location }] : []),
    ...(owner.address ? [{ key: 'addr', label: 'Address', value: owner.address }] : []),
    ...(owner.registrationNo ? [{ key: 'reg', label: 'Registration / License', value: owner.registrationNo }] : []),
    ...(owner.hours ? [{ key: 'hours', label: 'Office Hours', value: owner.hours }] : []),
    ...(owner.website
      ? [{ key: 'web', label: 'Website', value: owner.website.replace(/^https?:\/\//i, '').replace(/\/+$/, ''), href: owner.website }]
      : []),
  ];
  const hasProfileDetails = Boolean(owner.bio || detailRows.length > 0);
  const showDetailsBand = hasProfileDetails || hasDirectContact;

  const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
  const waText = `Hello, I found your profile (${owner.name}) on Jonopod Properties and would like to enquire about your properties. ${pageUrl}`;

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#ffffff] text-[#181512] selection:bg-[#9A6B3B]/20 selection:text-[#181512]">
      {/* ── Sticky Navigation Header ────────────────────────────── */}
      <header className="sticky top-0 z-40 bg-[#ffffff]/92 backdrop-blur-xl border-b border-[#181512]/[0.08] px-4 sm:px-6 md:px-12 py-3.5">
        <div className="max-w-[86rem] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Link
              to="/"
              className="shrink-0 flex items-center pr-3.5 border-r border-[#181512]/12 hover:opacity-85 transition-opacity"
              title="Jonopod Properties Home"
            >
              <img src={logoImg} alt="Jonopod Properties" className="h-6.5 sm:h-7 w-auto object-contain" />
            </Link>
            <button
              type="button"
              onClick={() => goBack('/properties')}
              className="group inline-flex items-center gap-1.5 text-[11px] font-mono tracking-[0.2em] uppercase text-[#5C5346] hover:text-[#9A6B3B] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>Back</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleShare}
              className="btn-quiet !py-2 !px-3.5 !text-[10.5px]"
              aria-label={copied ? 'Profile link copied' : 'Share owner profile'}
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#9A6B3B]" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Share'}</span>
            </button>

            {canManageOwners && (
              <Link
                to={`/manage/owners/edit/${owner.id}`}
                className="btn-quiet !py-2 !px-3.5 !text-[10.5px] !text-[#855B30] !border-[#9A6B3B]/40"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Owner</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* ── Architectural Hero Banner ───────────────────────────── */}
      <div className="relative w-full h-44 sm:h-56 md:h-64 overflow-hidden border-b border-[#181512]/[0.08] bg-[#FAF7F2]">
        {hasCover ? (
          <>
            <img
              src={owner.coverUrl}
              alt={`${owner.name} cover`}
              onError={() => setCoverFailed(true)}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#181512]/50 via-[#181512]/15 to-transparent" />
          </>
        ) : (
          <div className="relative w-full h-full aesthetic-grid-scope bg-gradient-to-br from-[#FAF7F2] via-[#F4ECE0] to-[#FAF7F2]">
            <div className="absolute inset-0 aesthetic-grid-lines opacity-75" aria-hidden="true" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-6 right-6 sm:right-14 font-display italic font-light text-[22vw] sm:text-[13vw] leading-none text-outline select-none opacity-65 truncate max-w-[90vw]"
            >
              Portfolio
            </div>
          </div>
        )}
      </div>

      {/* ── Main Content Container ──────────────────────────────── */}
      <main className="max-w-[86rem] mx-auto px-4 sm:px-6 md:px-10 lg:px-14 pb-24">
        {/* Identity Header Block */}
        <section className="relative -mt-14 sm:-mt-16 panel p-6 sm:p-8 md:p-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-6 min-w-0">
              <OwnerAvatar
                owner={owner}
                size="xl"
                className="ring-4 ring-white shadow-[0_12px_30px_-10px_rgba(24,21,18,0.18)]"
              />

              <div className="min-w-0">
                {(owner.verified || owner.roleLabel) && (
                  <div className="flex flex-wrap items-center gap-2 mb-2.5">
                    {owner.verified && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-emerald-700/30 bg-emerald-500/10 text-[10px] font-mono tracking-[0.18em] uppercase text-emerald-800">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        <span>Verified</span>
                      </span>
                    )}
                    {owner.roleLabel && (
                      <span className="px-2.5 py-1 rounded-full border border-[#181512]/10 bg-[#FAF7F2] text-[10px] font-mono tracking-[0.16em] uppercase text-[#5C5346]">
                        {owner.roleLabel}
                      </span>
                    )}
                  </div>
                )}

                <h1
                  lang={bnLangAttr(owner.name)}
                  className="font-display font-light text-3xl sm:text-4xl lg:text-5xl leading-[1.18] text-[#181512]"
                >
                  {owner.name}
                </h1>

                {owner.tagline && (
                  <p
                    lang={bnLangAttr(owner.tagline)}
                    className="mt-2 text-[15px] sm:text-base text-[#5C5346] leading-relaxed max-w-2xl"
                  >
                    {owner.tagline}
                  </p>
                )}

                {owner.location && (
                  <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-mono text-[#786F63]">
                    <MapPin className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" />
                    <span>{owner.location}</span>
                  </p>
                )}
              </div>
            </div>

            {hasDirectContact && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {owner.phone && (
                  <a href={telHref(owner.phone)} className="btn-gold !py-3 !px-5">
                    <Phone className="w-3.5 h-3.5" /> Call
                  </a>
                )}
                {owner.whatsapp && (
                  <a
                    href={waHref(owner.whatsapp, waText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-quiet !py-3 !px-5"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#9A6B3B]" /> WhatsApp
                  </a>
                )}
                {owner.website && (
                  <a
                    href={owner.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-quiet !py-3 !px-4"
                    title="Visit website"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#9A6B3B]" />
                    <span>Website</span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Metrics Strip (matching PropertyHeader significance card style) */}
          {metrics.length > 0 && (
            <dl
              className={`mt-8 grid ${
                metrics.length === 1
                  ? 'grid-cols-1'
                  : metrics.length === 2
                    ? 'grid-cols-2'
                    : metrics.length === 3
                      ? 'grid-cols-2 sm:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-4'
              } rounded-2xl border border-[#181512]/10 divide-x divide-y sm:divide-y-0 divide-[#181512]/10 overflow-hidden bg-[#FAF9F7]/60`}
            >
              {metrics.map((m) => {
                const Icon = m.icon;
                return (
                  <div key={m.key} className="px-5 py-4 min-w-0">
                    <dt className="flex items-center gap-1.5 text-[10px] font-mono tracking-[0.22em] uppercase text-[#786F63]">
                      <Icon className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" />
                      <span className="truncate">{m.label}</span>
                    </dt>
                    <dd className="mt-1.5 font-stat text-xl sm:text-2xl font-semibold text-[#181512] tracking-tight truncate">
                      {m.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </section>

        {/* ── About, Credentials & Direct Contact Band ────────────── */}
        {showDetailsBand && (
          <section className="mt-10 grid lg:grid-cols-12 gap-8 xl:gap-10">
            {/* Left: Bio & Structured Details */}
            {hasProfileDetails && (
              <div className={`${hasDirectContact ? 'lg:col-span-8' : 'lg:col-span-8'} space-y-8 min-w-0`}>
                {owner.bio && (
                  <div className="panel p-6 sm:p-8">
                    <div className="eyebrow mb-3">Overview</div>
                    <h2 className="font-display text-2xl sm:text-3xl text-[#181512] mb-4">
                      About {owner.name}
                    </h2>
                    <p
                      lang={bnLangAttr(owner.bio)}
                      className="font-bn text-[16.5px] sm:text-[17.5px] leading-[1.85] text-[#2E2822] whitespace-pre-line"
                    >
                      {owner.bio}
                    </p>
                  </div>
                )}

                {detailRows.length > 0 && (
                  <div className="panel p-6 sm:p-8">
                    <h3 className="mono-label pb-3 border-b border-[#181512]/[0.10]">
                      Details &amp; Credentials
                    </h3>
                    <dl className="grid sm:grid-cols-2 gap-x-10">
                      {detailRows.map((row) => (
                        <div
                          key={row.key}
                          className="flex items-baseline justify-between gap-6 py-3.5 border-b border-[#181512]/[0.07]"
                        >
                          <dt className="text-[13px] text-[#6E6559] shrink-0">{row.label}</dt>
                          <dd className="text-sm text-[#181512] font-medium text-right min-w-0 truncate">
                            {row.href ? (
                              <a
                                href={row.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#855B30] hover:underline"
                              >
                                <span className="truncate">{row.value}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              row.value
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            )}

            {/* Right: Contact & Advisory Card */}
            <aside className={hasProfileDetails ? 'lg:col-span-4' : 'lg:col-span-6'}>
              <div className="panel p-6 sm:p-7 space-y-5 lg:sticky lg:top-24">
                <div>
                  <div className="mono-label text-[#9A6B3B]">Direct Connect</div>
                  <h3 className="mt-1.5 font-display text-2xl text-[#181512]">
                    Contact
                  </h3>
                </div>

                {hasDirectContact ? (
                  <>
                    <ul className="space-y-3 pt-4 border-t border-[#181512]/[0.08] text-[13.5px] text-[#3D362E]">
                      {owner.phone && (
                        <li className="flex items-center gap-3">
                          <Phone className="w-4 h-4 text-[#9A6B3B] shrink-0" />
                          <a href={telHref(owner.phone)} className="hover:text-[#9A6B3B] transition-colors">
                            {owner.phone}
                          </a>
                        </li>
                      )}
                      {owner.whatsapp && owner.whatsapp !== owner.phone && (
                        <li className="flex items-center gap-3">
                          <MessageCircle className="w-4 h-4 text-[#9A6B3B] shrink-0" />
                          <a
                            href={waHref(owner.whatsapp, waText)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-[#9A6B3B] transition-colors"
                          >
                            {owner.whatsapp} (WhatsApp)
                          </a>
                        </li>
                      )}
                      {owner.email && (
                        <li className="flex items-center gap-3 min-w-0">
                          <Mail className="w-4 h-4 text-[#9A6B3B] shrink-0" />
                          <a
                            href={mailHref(owner.email, `Property Enquiry — ${owner.name}`)}
                            className="hover:text-[#9A6B3B] transition-colors truncate"
                          >
                            {owner.email}
                          </a>
                        </li>
                      )}
                      {owner.hours && (
                        <li className="flex items-center gap-3">
                          <Clock className="w-4 h-4 text-[#9A6B3B] shrink-0" />
                          <span>{owner.hours}</span>
                        </li>
                      )}
                      {owner.address && (
                        <li className="flex items-start gap-3">
                          <MapPin className="w-4 h-4 text-[#9A6B3B] shrink-0 mt-0.5" />
                          <span>{owner.address}</span>
                        </li>
                      )}
                      {owner.registrationNo && (
                        <li className="flex items-center gap-3">
                          <FileBadge2 className="w-4 h-4 text-[#9A6B3B] shrink-0" />
                          <span className="font-mono text-xs">{owner.registrationNo}</span>
                        </li>
                      )}
                    </ul>

                    {(owner.website || owner.facebook) && (
                      <div className="flex flex-wrap gap-2 pt-3 border-t border-[#181512]/[0.08]">
                        {owner.website && (
                          <a
                            href={owner.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-quiet !py-2 !px-3.5 !text-[10.5px] flex-1 justify-center"
                          >
                            <Globe className="w-3.5 h-3.5 text-[#9A6B3B]" /> Website
                          </a>
                        )}
                        {owner.facebook && (
                          <a
                            href={owner.facebook}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-quiet !py-2 !px-3.5 !text-[10.5px] flex-1 justify-center"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#9A6B3B]" /> Facebook
                          </a>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="pt-3 border-t border-[#181512]/[0.08] space-y-4">
                    <p className="text-sm text-[#5C5346] leading-relaxed">
                      Enquiries for properties listed by <strong>{owner.name}</strong> are coordinated directly through the Jonopod Properties advisory desk.
                    </p>
                    <Link to="/#contact" className="btn-gold w-full justify-center">
                      Contact Advisory Desk
                    </Link>
                  </div>
                )}
              </div>
            </aside>
          </section>
        )}

        {/* ── All Listed Properties by This Owner ─────────────────── */}
        <section
          id="owner-properties"
          className="mt-16 pt-14 border-t border-[#181512]/[0.10] space-y-8"
          aria-labelledby="owner-properties-heading"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="eyebrow mb-3">Listed Portfolio</div>
              <h2
                id="owner-properties-heading"
                className="font-display font-light text-3xl sm:text-4xl md:text-5xl text-[#181512] flex flex-wrap items-baseline gap-3"
              >
                <span>
                  Properties by <em className="italic text-gradient-gold">{owner.name}</em>
                </span>
                <span className="text-sm font-mono uppercase tracking-[0.2em] text-[#786F63]">
                  ({ownerListings.length})
                </span>
              </h2>
            </div>

            {canManageListings && (
              <div className="flex items-center gap-3 shrink-0">
                {draftCount > 0 && (
                  <span className="text-xs font-mono text-amber-800 bg-amber-500/12 border border-amber-700/25 px-3 py-1.5 rounded-full">
                    +{draftCount} unpublished {draftCount === 1 ? 'listing' : 'listings'}
                  </span>
                )}
                <Link to={`/manage/new?owner=${owner.id}`} className="btn-quiet !py-2.5 !px-4">
                  <Plus className="w-3.5 h-3.5 text-[#9A6B3B]" /> Add Property
                </Link>
              </div>
            )}
          </div>

          {showFilterBar && (
            <div className="flex flex-wrap items-center gap-2 pb-2">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`chip ${filter === 'all' ? '!border-[#9A6B3B] !bg-[#9A6B3B]/15 !text-[#5C3D1E] font-medium' : ''}`}
              >
                All ({ownerListings.length})
              </button>
              {hasProjects && (
                <button
                  type="button"
                  onClick={() => setFilter('projects')}
                  className={`chip ${filter === 'projects' ? '!border-[#9A6B3B] !bg-[#9A6B3B]/15 !text-[#5C3D1E] font-medium' : ''}`}
                >
                  Projects ({projectCount})
                </button>
              )}
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`chip ${filter === cat ? '!border-[#9A6B3B] !bg-[#9A6B3B]/15 !text-[#5C3D1E] font-medium' : ''}`}
                >
                  {CATEGORY_LABELS[cat as keyof typeof CATEGORY_LABELS] || cat}
                </button>
              ))}
            </div>
          )}

          {listingsLoading && ownerListings.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 xl:gap-8">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-[430px] rounded-[28px] skeleton" />
              ))}
            </div>
          ) : filteredListings.length === 0 ? (
            <div className="panel p-14 text-center space-y-4">
              <Compass className="w-10 h-10 text-[#9A6B3B] mx-auto" />
              <h3 className="font-display text-2xl text-[#181512]">
                {ownerListings.length === 0 ? 'No published properties yet' : 'No properties in this category'}
              </h3>
              <p className="text-sm text-[#6E6559] max-w-md mx-auto">
                {ownerListings.length === 0
                  ? `${owner.name} currently has no active public listings. Explore our full curated portfolio instead.`
                  : 'Try switching the category filter above to see all listed properties by this owner.'}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                {ownerListings.length > 0 ? (
                  <button type="button" onClick={() => setFilter('all')} className="btn-gold !py-2.5 !px-6">
                    Show All Properties
                  </button>
                ) : (
                  <Link to="/properties" className="btn-gold !py-2.5 !px-6">
                    Explore All Residences
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 xl:gap-8">
              {filteredListings.map((listing, idx) => (
                <ListingCard
                  key={listing.id || listing.slug}
                  listing={listing}
                  owner={owner}
                  hideOwner
                  index={idx}
                  variant="grid"
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* ── Footer ──────────────────────────────────────────────── */}
      <Footer className="border-t border-[#181512]/[0.08]" />
    </div>
  );
};
