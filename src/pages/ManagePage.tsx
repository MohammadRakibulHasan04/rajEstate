import React, { useMemo } from 'react';
import { usePath, matchRoute } from '../lib/router';
import { getClientOrigin, usePageSeo } from '../lib/seo';
import { ROBOTS_NOINDEX } from '../lib/seoSchema';
import { BRAND } from '../lib/seoContent';
import { AdminGate } from '../components/manage/AdminGate';
import { ManageDashboard } from './manage/Dashboard';
import { ListingEditor } from './manage/Editor';
import { OwnerEditor } from './manage/OwnerEditor';

export const ManagePage: React.FC = () => {
  const path = usePath();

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
        <ListingEditor key="new" />
      ) : editMatch?.id ? (
        <ListingEditor key={editMatch.id} id={editMatch.id} />
      ) : isNewOwner ? (
        <OwnerEditor key="new-owner" />
      ) : ownerEditMatch?.id ? (
        <OwnerEditor key={ownerEditMatch.id} id={ownerEditMatch.id} />
      ) : (
        <ManageDashboard />
      )}
    </AdminGate>
  );
};
