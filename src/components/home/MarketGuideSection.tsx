import React, { useCallback } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChevronDown } from 'lucide-react';
import { ArchitecturalGraphLayer } from './ArchitecturalGraphLayer';
import {
  MARKET_FAQS,
  PROPERTY_CATEGORIES_GUIDE,
} from '../../lib/seoContent';

/**
 * Concise, factual Rajshahi Real Estate FAQ & Property Types section.
 * Grounded directly in the homepage Services section and actual platform
 * implementation so visible answers and homepage FAQPage JSON-LD match 100%.
 */
export const MarketGuideSection: React.FC = () => {
  const handleToggle = useCallback(() => {
    // Keep downstream ScrollTrigger positions accurate when an FAQ opens/closes
    requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
  }, []);

  return (
    <section
      id="market-guide"
      aria-labelledby="market-guide-heading"
      className="relative overflow-hidden bg-[#ffffff] text-[#181512] border-t border-[#181512]/[0.07] py-24 md:py-32"
    >
      <ArchitecturalGraphLayer variant="manifesto" />

      {/* Decorative architectural watermark */}
      <span
        aria-hidden="true"
        className="text-outline pointer-events-none absolute top-10 left-0 whitespace-nowrap font-display font-light italic text-[19vw] leading-none select-none opacity-55"
      >
        FAQ
      </span>

      <div className="relative max-w-[90rem] mx-auto px-6 md:px-12 lg:px-20 space-y-12 md:space-y-14">
        {/* Header */}
        <div className="max-w-3xl" data-reveal>
          <div className="eyebrow mb-4">Common Questions</div>
          <h2
            id="market-guide-heading"
            className="font-display font-light text-4xl sm:text-5xl lg:text-6xl leading-[1.2] text-[#181512]"
          >
            Rajshahi real estate, <em className="italic text-gradient-gold">clearly explained</em>
          </h2>
          <p
            lang="bn"
            className="font-bn mt-4 text-base sm:text-lg text-[#4A433B] leading-[1.75] max-w-2xl"
          >
            প্রপার্টির ধরন, মূল্য প্রদর্শন, প্রাথমিক যাচাই এবং ভিজিট বা বিক্রির প্রক্রিয়া সম্পর্কে সাধারণ প্রশ্নগুলোর সংক্ষিপ্ত উত্তর।
          </p>
        </div>

        {/* Two-Column Editorial Layout */}
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: Property Categories Supported */}
          <div className="lg:col-span-5" data-reveal>
            <div className="panel p-6 sm:p-7 space-y-4">
              <h3 className="mono-label">Property Types Listed</h3>
              <dl className="divide-y divide-[#181512]/[0.07]">
                {PROPERTY_CATEGORIES_GUIDE.map((cat) => (
                  <div key={cat.key} className="py-3.5 first:pt-0 last:pb-0">
                    <dt className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-medium text-[#181512]">
                      <span>{cat.label}</span>
                      <span lang="bn" className="font-bn text-xs font-normal text-[#855B30]">
                        {cat.labelBn}
                      </span>
                    </dt>
                    <dd className="mt-1 text-[13px] text-[#5C5346] leading-relaxed">
                      {cat.summary}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* Right Column: Accessible Collapsible FAQ Accordion */}
          <div className="lg:col-span-7 space-y-3" data-reveal>
            {MARKET_FAQS.map((item, idx) => (
              <details
                key={item.id}
                open={idx === 0}
                onToggle={handleToggle}
                className="group rounded-2xl border border-[#181512]/10 bg-white open:border-[#9A6B3B]/40 open:shadow-[0_14px_36px_-22px_rgba(154,107,59,0.28)] transition-all duration-300"
              >
                <summary className="list-none cursor-pointer select-none px-5 sm:px-6 py-4 sm:py-5 flex items-start justify-between gap-4 [&::-webkit-details-marker]:hidden">
                  <div className="space-y-1 min-w-0">
                    <h3 className="font-display text-lg sm:text-xl font-medium text-[#181512] group-open:text-[#855B30] transition-colors leading-snug">
                      {item.question}
                    </h3>
                    <p lang="bn" className="font-bn text-xs sm:text-[13px] text-[#786F63]">
                      {item.questionBn}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="mt-1 w-7 h-7 rounded-full border border-[#181512]/12 bg-[#FAF9F6] group-open:border-[#9A6B3B]/40 group-open:bg-[#9A6B3B]/10 text-[#5C5346] group-open:text-[#855B30] flex items-center justify-center shrink-0 transition-transform duration-300 group-open:rotate-180"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </span>
                </summary>

                <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-1 border-t border-[#181512]/[0.06] space-y-3">
                  <p className="text-[14.5px] sm:text-[15px] text-[#3D362E] leading-[1.75]">
                    {item.answer}
                  </p>
                  <p
                    lang="bn"
                    className="font-bn text-[14px] text-[#5C5346] leading-[1.8]"
                  >
                    {item.answerBn}
                  </p>
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
