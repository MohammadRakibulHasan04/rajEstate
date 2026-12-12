import React from 'react';
import { usePath, matchRoute } from '../lib/router';
import { AdminGate } from '../components/manage/AdminGate';
import { ManageDashboard } from './manage/Dashboard';
import { ListingEditor } from './manage/Editor';
import { OwnerEditor } from './manage/OwnerEditor';

export const ManagePage: React.FC = () => {
  const path = usePath();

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
