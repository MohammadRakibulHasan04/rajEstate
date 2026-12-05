import React, { useCallback, useState } from 'react';
import { Check, Clock, Copy, Mail, MapPin, MessageCircle, Phone, UserRound } from 'lucide-react';
import { Listing } from '../../types/listing';
import { displayTitle, hasCustomName, isPriceAsTitle, unitStats } from '../../lib/significance';
import { hasAnyContact, mailHref, telHref, waHref } from '../../lib/contact';
import { displayPropertyId } from '../../lib/propertyId';

interface Props {
  listing: Listing;
  onEnquire: () => void;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** Contact card sticky beside the content on desktop. */
export const ContactCard: React.FC<Props> = ({ listing, onEnquire }) => {
  const [copiedId, setCopiedId] = useState(false);
  const propertyId = displayPropertyId(listing);
  const c = listing.contact;
  const stats = listing.kind === 'project' ? unitStats(listing) : null;
  const whatsapp = c.whatsapp?.trim() || '';
  const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
  const labelForMsg = isPriceAsTitle(listing) && hasCustomName(listing) ? `${listing.title} (${displayTitle(listing)})` : displayTitle(listing);
  const waText = `Hello, I'm interested in ${labelForMsg}. ${pageUrl}`;

  const handleCopyId = useCallback(async () => {
    if (!propertyId) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(propertyId);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = propertyId;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        textarea.style.top = '-9999px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch (err) {
        console.error('Failed to copy property ID:', err);
        return;
      }
    }
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  }, [propertyId]);

  return (
    <div className="panel p-6 sm:p-7 space-y-6" id="contact-card">
      <div>
        <div
          lang="bn"
          className="font-nakkhatra font-normal text-2xl sm:text-[26px] text-gradient-gold leading-[1.4]"
        >
          বিস্তারিত জানতে যোগাযোগ করুন
        </div>
        {stats && stats.total > 0 && (
          <div className="mt-1.5 text-xs font-mono text-[#786F63]">
            {stats.available} of {stats.total} units available
          </div>
        )}

        {propertyId && (
          <div className="mt-3.5 flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF7F2] border border-[#181512]/[0.08]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#786F63] shrink-0">
                ID:
              </span>
              <span className="font-mono text-xs font-medium text-[#181512] truncate select-all">
                {propertyId}
              </span>
            </div>
            <button
              type="button"
              id="card-copy-id"
              onClick={handleCopyId}
              className="inline-flex items-center gap-1 p-1 sm:px-1.5 rounded-md hover:bg-[#181512]/[0.06] text-[#6E6559] hover:text-[#9A6B3B] transition-colors cursor-pointer shrink-0"
              title={copiedId ? 'Property ID copied to clipboard' : 'Copy Property ID'}
              aria-label={copiedId ? 'Property ID copied to clipboard' : 'Copy Property ID'}
            >
              {copiedId ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#9A6B3B]" />
                  <span className="text-[10px] font-mono text-[#9A6B3B] font-medium">Copied</span>
                </>
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}
      </div>

      {(c.name || c.company) && (
        <div className="flex items-center gap-4 pt-5 border-t border-[#181512]/[0.08]">
          <span className="w-12 h-12 rounded-full bg-[#9A6B3B]/12 border border-[#9A6B3B]/30 text-[#684724] flex items-center justify-center font-medium shrink-0">
            {c.name ? initials(c.name) : <UserRound className="w-5 h-5" />}
          </span>
          <div className="min-w-0">
            <div className="text-[15px] font-medium text-[#181512] truncate">{c.name || c.company}</div>
            {(c.designation || (c.name && c.company)) && (
              <div className="text-[13px] text-[#6E6559] truncate">{[c.designation, c.name ? c.company : undefined].filter(Boolean).join(', ')}</div>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          id="card-enquire"
          onClick={onEnquire}
          className="btn-gold font-nakkhatra !text-[15px] !tracking-normal w-full justify-center"
        >
          সরাসরি সাইট ভিজিট
        </button>
        {hasAnyContact(c) && (
          <div className={`grid ${c.phone && whatsapp ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
            {c.phone && (
              <a id="card-call" href={telHref(c.phone)} className="btn-quiet justify-center !py-3">
                <Phone className="w-3.5 h-3.5 text-[#9A6B3B]" /> Call
              </a>
            )}
            {whatsapp && (
              <a id="card-whatsapp" href={waHref(whatsapp, waText)} target="_blank" rel="noopener noreferrer" className="btn-quiet justify-center !py-3">
                <MessageCircle className="w-3.5 h-3.5 text-[#9A6B3B]" /> WhatsApp
              </a>
            )}
          </div>
        )}
      </div>

      {(c.phone || c.email || c.hours || c.address) && (
        <ul className="space-y-2.5 pt-5 border-t border-[#181512]/[0.08] text-[13px] text-[#4A433B]">
          {c.phone && (
            <li className="flex items-center gap-3">
              <Phone className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" />
              <a href={telHref(c.phone)} className="hover:text-[#9A6B3B]">{c.phone}</a>
            </li>
          )}
          {c.email && (
            <li className="flex items-center gap-3 min-w-0">
              <Mail className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" />
              <a href={mailHref(c.email, labelForMsg)} className="hover:text-[#9A6B3B] truncate">{c.email}</a>
            </li>
          )}
          {c.hours && (
            <li className="flex items-center gap-3">
              <Clock className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0" />
              <span>{c.hours}</span>
            </li>
          )}
          {c.address && (
            <li className="flex items-start gap-3">
              <MapPin className="w-3.5 h-3.5 text-[#9A6B3B] shrink-0 mt-0.5" />
              <span>{c.address}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
};
