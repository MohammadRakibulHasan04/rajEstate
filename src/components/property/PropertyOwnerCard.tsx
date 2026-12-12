import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Owner } from '../../types/owner';
import { Link } from '../../lib/router';
import { bnLangAttr } from '../../lib/typography';
import { OwnerAvatar } from '../owner/OwnerAvatar';

interface PropertyOwnerCardProps {
  owner: Owner;
}

/**
 * Editorial, non-card owner byline placed directly beneath the significance card
 * on the Property Details page — circular logo, quiet mono label, and display name,
 * clickable to `/owner/:slug`.
 */
export const PropertyOwnerCard: React.FC<PropertyOwnerCardProps> = ({ owner }) => (
  <div className="mt-6">
    <Link
      to={`/owner/${owner.slug}`}
      id="property-owner-card"
      className="group inline-flex items-center gap-3.5 max-w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6B3B] rounded-lg"
      aria-label={`Owner: ${owner.name}`}
    >
      <OwnerAvatar owner={owner} size="sm" className="!w-11 !h-11 ring-1 ring-[#181512]/10" />
      <div className="min-w-0">
        <span className="block text-[10px] font-mono uppercase tracking-[0.22em] text-[#8C8275] leading-none">
          Owner
        </span>
        <span className="mt-1 inline-flex items-center gap-1.5 max-w-full">
          <span
            lang={bnLangAttr(owner.name)}
            className="font-display text-xl sm:text-[22px] font-medium leading-tight text-[#181512] group-hover:text-[#855B30] transition-colors truncate"
          >
            {owner.name}
          </span>
          <ArrowUpRight
            className="w-4 h-4 text-[#9A6B3B]/75 opacity-80 group-hover:opacity-100 group-hover:text-[#855B30] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        </span>
      </div>
    </Link>
  </div>
);
