import React, { useEffect, useState } from 'react';
import { Building2, UserRound } from 'lucide-react';
import { Owner } from '../../types/owner';
import { ownerInitials } from '../../lib/owners';
import { isImageUrl } from '../../lib/media';

export type OwnerAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_STYLES: Record<OwnerAvatarSize, { box: string; text: string; icon: string }> = {
  xs: { box: 'w-6 h-6', text: 'text-[9.5px]', icon: 'w-3 h-3' },
  sm: { box: 'w-9 h-9', text: 'text-xs', icon: 'w-4 h-4' },
  md: { box: 'w-14 h-14 sm:w-16 sm:h-16', text: 'text-base sm:text-lg', icon: 'w-5 h-5' },
  lg: { box: 'w-20 h-20 sm:w-24 sm:h-24', text: 'text-xl sm:text-2xl', icon: 'w-7 h-7' },
  xl: { box: 'w-24 h-24 sm:w-28 sm:h-28', text: 'text-2xl sm:text-3xl', icon: 'w-8 h-8' },
};

interface OwnerAvatarProps {
  owner: Pick<Owner, 'name' | 'type' | 'logoUrl'>;
  size?: OwnerAvatarSize;
  className?: string;
}

/**
 * Renders an owner's logo or portrait completely filling a circular frame
 * (`object-cover`), with a burnished-bronze monogram fallback if no image is
 * set or it fails to load.
 */
export const OwnerAvatar: React.FC<OwnerAvatarProps> = ({ owner, size = 'md', className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [owner.logoUrl]);

  const s = SIZE_STYLES[size];
  const isCompany = owner.type === 'company';
  const showImage = Boolean(owner.logoUrl && isImageUrl(owner.logoUrl) && !failed);
  const initials = ownerInitials(owner.name);

  if (showImage) {
    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden rounded-full border border-[#181512]/10 bg-white ${s.box} ${className}`}
      >
        <img
          src={owner.logoUrl}
          alt={owner.name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-center"
        />
      </span>
    );
  }

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden rounded-full border border-[#9A6B3B]/30 bg-gradient-to-br from-[#FAF6EE] to-[#F1E6D2] text-[#684724] font-display font-semibold tracking-tight select-none ${s.box} ${s.text} ${className}`}
      aria-hidden="true"
    >
      {owner.name.trim() ? (
        initials
      ) : isCompany ? (
        <Building2 className={s.icon} />
      ) : (
        <UserRound className={s.icon} />
      )}
    </span>
  );
};
