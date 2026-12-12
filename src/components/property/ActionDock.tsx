import React, { useEffect, useState } from 'react';
import { ArrowRight, Bookmark, Phone } from 'lucide-react';
import { CATEGORY_LABELS, Listing } from '../../types/listing';
import { displayTitle, hasCustomName, isPriceAsTitle, priceLabel } from '../../lib/significance';
import { useAuth } from '../../context/AuthContext';
import { telHref } from '../../lib/contact';
import { bnLangAttr } from '../../lib/typography';

/**
 * Mobile action bar: price + primary actions, shown after the gallery and
 * hidden while the enquiry form is on screen. Desktop uses the sticky contact card.
 */
export const ActionDock: React.FC<{ listing: Listing; onInquire: () => void }> = ({ listing, onInquire }) => {
  const { isPropertySaved, toggleSaveProperty } = useAuth();
  const [visible, setVisible] = useState(false);
  const saved = isPropertySaved(listing.id);

  useEffect(() => {
    const inquiry = document.getElementById('inquiry');
    const footer = document.getElementById('advisory');
    let pastHero = false;
    let inquiryVisible = false;
    let footerVisible = false;
    const update = () => setVisible(pastHero && !inquiryVisible && !footerVisible);

    const onScroll = () => {
      pastHero = window.scrollY > window.innerHeight * 0.8;
      update();
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.target === inquiry) inquiryVisible = e.isIntersecting;
          if (e.target === footer) footerVisible = e.isIntersecting;
        }
        update();
      },
      { threshold: 0.15 }
    );
    if (inquiry) io.observe(inquiry);
    if (footer) io.observe(footer);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      io.disconnect();
    };
  }, [listing.id]);

  return (
    <div
      className="dock lg:hidden fixed bottom-4 left-1/2 z-[80] w-[calc(100%-2rem)] max-w-3xl"
      data-visible={visible}
      aria-hidden={!visible}
    >
      <div className="panel-glass rounded-full pl-6 pr-2 py-2 flex items-center gap-4 shadow-[0_24px_60px_-20px_rgba(24,21,18,0.22)]">
        <div className="min-w-0 flex-1">
          <div
            lang={bnLangAttr(displayTitle(listing))}
            className={`${
              isPriceAsTitle(listing) ? 'font-nakkhatra font-normal' : 'font-display'
            } text-lg leading-[1.3] truncate text-[#181512] py-0.5`}
          >
            {displayTitle(listing)}
          </div>
          <div
            lang={bnLangAttr(
              isPriceAsTitle(listing)
                ? hasCustomName(listing)
                  ? listing.title
                  : listing.location.area || listing.location.city || CATEGORY_LABELS[listing.category]
                : priceLabel(listing)
            )}
            className={`${
              !isPriceAsTitle(listing)
                ? 'font-nakkhatra text-sm tracking-normal normal-case font-normal'
                : 'text-[10px] font-mono tracking-[0.2em] uppercase font-semibold'
            } text-gradient-gold truncate`}
          >
            {isPriceAsTitle(listing)
              ? hasCustomName(listing)
                ? listing.title
                : listing.location.area || listing.location.city || CATEGORY_LABELS[listing.category]
              : priceLabel(listing)}
          </div>
        </div>
        <button
          id="dock-save"
          onClick={() => toggleSaveProperty(listing.id)}
          className={`p-3 rounded-full border transition-colors cursor-pointer ${saved ? 'border-[#9A6B3B] text-[#9A6B3B] bg-[#9A6B3B]/12' : 'border-[#181512]/15 bg-[#ffffff] text-[#3D362E] hover:text-[#181512] hover:border-[#9A6B3B]/60'}`}
          aria-label={saved ? 'Remove from saved' : 'Save this home'}
          tabIndex={visible ? 0 : -1}
        >
          <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
        </button>
        {listing.contact.phone && (
          <a
            id="dock-call"
            href={telHref(listing.contact.phone)}
            className="hidden sm:inline-flex p-3 rounded-full border border-[#181512]/15 bg-[#ffffff] text-[#3D362E] hover:text-[#181512] hover:border-[#9A6B3B]/60"
            aria-label="Call"
            tabIndex={visible ? 0 : -1}
          >
            <Phone className="w-4 h-4" />
          </a>
        )}
        <button id="dock-inquire" onClick={onInquire} className="btn-gold !py-3 !px-5 !text-[10px]" tabIndex={visible ? 0 : -1}>
          <span className="hidden sm:inline">Request a Visit</span>
          <span className="sm:hidden">Enquire</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
