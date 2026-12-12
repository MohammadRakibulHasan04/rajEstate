import React from 'react';
import { bnLangAttr } from '../../lib/typography';

/** Consistent wrapper for every block in the main column of the detail page. */
export const PageSection: React.FC<{
  id: string;
  title: string;
  aside?: React.ReactNode;
  /** Set false when the section contains `position: sticky` descendants so no CSS transform interferes. */
  reveal?: boolean;
  children: React.ReactNode;
}> = ({ id, title, aside, reveal = true, children }) => (
  <section
    id={id}
    aria-labelledby={`${id}-heading`}
    className="scroll-mt-28 pt-14 sm:pt-16 mt-14 sm:mt-16 border-t border-[#181512]/[0.12]"
    {...(reveal ? { 'data-reveal': true } : {})}
  >
    <div className="flex flex-wrap items-baseline justify-between gap-4 mb-8 sm:mb-9">
      <h2
        id={`${id}-heading`}
        lang={bnLangAttr(title)}
        className="font-display text-[1.9rem] sm:text-[2.2rem] md:text-[2.5rem] leading-[1.22] text-[#14110E]"
      >
        {title}
      </h2>
      {aside}
    </div>
    {children}
  </section>
);

/** Two-column definition list used for details and specifications. */
export const DetailList: React.FC<{ items: { key: string; label: string; value: string }[] }> = ({ items }) => (
  <dl className="grid sm:grid-cols-2 gap-x-10">
    {items.map((it) => (
      <div key={it.key} className="flex items-baseline justify-between gap-6 py-3.5 border-b border-[#181512]/[0.08]">
        <dt lang={bnLangAttr(it.label)} className="text-[13px] text-[#6E6559] shrink-0">{it.label}</dt>
        <dd lang={bnLangAttr(it.value)} className="text-sm text-[#181512] font-medium text-right">{it.value}</dd>
      </div>
    ))}
  </dl>
);
