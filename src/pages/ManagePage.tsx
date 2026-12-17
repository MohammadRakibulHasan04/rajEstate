import React, { useMemo } from 'react';
import { ArrowLeft, ShieldOff } from 'lucide-react';
import { Link, usePath, matchRoute } from '../lib/router';
import { getClientOrigin, usePageSeo } from '../lib/seo';
import { ROBOTS_NOINDEX } from '../lib/seoSchema';
import { BRAND } from '../lib/seoContent';
import { useAuth } from '../context/AuthContext';
import { AdminGate } from '../components/manage/AdminGate';
import { ManageDashboard } from './manage/Dashboard';
import { ListingEditor } from './manage/Editor';
import { OwnerEditor } from './manage/OwnerEditor';

const ModuleRestrictedView: React.FC<{ moduleLabel: string }> = ({ moduleLabel }) => (
  <main className="min-h-screen bg-[#ffffff] text-[#181512] flex items-center justify-center px-6">
    <div className="panel max-w-md w-full p-10 text-center space-y-5">
      <span className="w-12 h-12 rounded-2xl border border-[#9A6B3B]/30 bg-[#FAF6EE] flex items-center justify-center mx-auto text-[#9A6B3B]">
        <ShieldOff className="w-5 h-5" />
      </span>
      <div className="space-y-2">
        <span className="mono-label block">Scoped Permission</span>
        <h1 className="font-display text-3xl text-[#181512]">{moduleLabel} Access Restricted</h1>
        <p className="text-sm text-[#5C5346] leading-relaxed">
          Your current admin profile does not include permission to create or edit {moduleLabel.toLowerCase()}.
          Ask a Super Admin to enable this module in Admin Access.
        </p>
      </div>
      <Link to="/manage" className="btn-gold !py-2.5 !px-6">
        <ArrowLeft className="w-4 h-4" /> Return to Studio
      </Link>
    </div>
  </main>
);

export const ManagePage: React.FC = () => {
  const path = usePath();
  const { adminPermissions } = useAuth();

  const manageSeo = useMemo(() => {
    const origin = getClientOrigin();
    return {
      title: `Studio | ${BRAND.name}`,
      description: 'Internal listing management console for Jonopod Properties.',
      canonicalUrl: origin ? `${origin}/manage` : '/manage',
      ogType: 'website' as const,
      ogImage: origin ? `${origin}${BRAND.ogImagePath}` : BRAND.ogImagePath,
      ogImageAlt: BRAND.ogImageAlt,
      robots: ROBOTS_NOINDEX,
      jsonLd: null,
    };
  }, []);

  usePageSeo(manageSeo);

  // Sub-routes under /manage:
  // 1. /manage/new -> create listing
  // 2. /manage/edit/:id -> edit listing
  // 3. /manage/owners/new -> create owner
  // 4. /manage/owners/edit/:id -> edit owner
  // 5. /manage -> dashboard
  const editMatch = matchRoute('/manage/edit/:id', path);
  const isNew = path === '/manage/new';
  const ownerEditMatch = matchRoute('/manage/owners/edit/:id', path);
  const isNewOwner = path === '/manage/owners/new';

  return (
    <AdminGate>
      {isNew ? (
        adminPermissions.listings ? <ListingEditor key="new" /> : <ModuleRestrictedView moduleLabel="Residences" />
      ) : editMatch?.id ? (
        adminPermissions.listings ? <ListingEditor key={editMatch.id} id={editMatch.id} /> : <ModuleRestrictedView moduleLabel="Residences" />
      ) : isNewOwner ? (
        adminPermissions.owners ? <OwnerEditor key="new-owner" /> : <ModuleRestrictedView moduleLabel="Owners" />
      ) : ownerEditMatch?.id ? (
        adminPermissions.owners ? <OwnerEditor key={ownerEditMatch.id} id={ownerEditMatch.id} /> : <ModuleRestrictedView moduleLabel="Owners" />
      ) : (
        <ManageDashboard />
      )}
    </AdminGate>
  );
};
