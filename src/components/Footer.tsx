import React from 'react';
import { Link } from '../lib/router';
import { SITE_CONTACT, telHref, waHref } from '../lib/contact';
import logoImg from '../assets/logo.webp';
import footerImg from '../assets/footer.webp';

interface FooterProps {
  className?: string;
}

export const Footer: React.FC<FooterProps> = ({ className = '' }) => {
  return (
    <footer
      id="advisory"
      className={`relative w-full bg-[#ffffff] overflow-hidden min-h-[640px] sm:min-h-[700px] lg:aspect-[2752/1536] lg:min-h-[720px] flex flex-col justify-between ${className}`.trim()}
    >
      {/* Full-bleed Footer Background Image */}
      <img
        src={footerImg}
        alt="Jonopod Properties — Rajshahi real estate"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[76%_bottom] lg:object-bottom"
        loading="lazy"
        decoding="async"
        width={1920}
        height={1080}
      />

      {/* Overlaid Footer Content */}
      <div className="relative z-10 max-w-[90rem] mx-auto w-full flex-1 flex flex-col justify-between px-6 md:px-12 lg:px-20 pt-12 sm:pt-16 md:pt-20 pb-8 md:pb-10">
        <div className="lg:max-w-[54%] pt-4 sm:pt-8 md:pt-12 lg:pt-16 mb-auto">
          <Link
            to="/"
            onClick={() => {
              if (window.location.pathname === '/') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="inline-block mb-5 hover:opacity-85 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6B3B] rounded"
            title="Jonopod Properties Home"
          >
            <img
              src={logoImg}
              alt="Jonopod Properties"
              className="h-10 md:h-12 w-auto object-contain"
              loading="lazy"
              decoding="async"
              width={520}
              height={179}
            />
          </Link>
          <p className="font-display font-light text-3xl md:text-4xl text-[#181512] leading-snug max-w-md">
            Buy with comfort, <em className="italic text-[#9A6B3B]">Be in comfort</em>
          </p>

          {/* Contact & Social Icon Buttons: Facebook, Phone, WhatsApp */}
          <div className="mt-7 md:mt-8 flex flex-wrap items-center gap-3">
            {/* Facebook Button */}
            <a
              href="https://facebook.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              title="Facebook"
              className="group w-11 h-11 rounded-full border border-[#181512]/15 bg-white/85 backdrop-blur-md flex items-center justify-center text-[#181512] hover:bg-[#9A6B3B] hover:border-[#9A6B3B] hover:text-white transition-all duration-300 shadow-xs"
            >
              <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
              </svg>
            </a>

            {/* Phone Button */}
            <a
              href={telHref(SITE_CONTACT.phone)}
              aria-label="Phone"
              title={SITE_CONTACT.phone}
              className="group w-11 h-11 rounded-full border border-[#181512]/15 bg-white/85 backdrop-blur-md flex items-center justify-center text-[#181512] hover:bg-[#9A6B3B] hover:border-[#9A6B3B] hover:text-white transition-all duration-300 shadow-xs"
            >
              <svg
                className="w-4 h-4 stroke-current fill-none shrink-0"
                viewBox="0 0 24 24"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
            </a>

            {/* WhatsApp Button */}
            <a
              href={waHref(SITE_CONTACT.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              title={`WhatsApp: ${SITE_CONTACT.whatsapp}`}
              className="group w-11 h-11 rounded-full border border-[#181512]/15 bg-white/85 backdrop-blur-md flex items-center justify-center text-[#181512] hover:bg-[#9A6B3B] hover:border-[#9A6B3B] hover:text-white transition-all duration-300 shadow-xs"
            >
              <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.758.459 3.473 1.332 4.988L2 22l5.18-1.359a9.927 9.927 0 0 0 4.851 1.259h.004c5.516 0 9.969-4.453 9.969-9.969 0-2.663-1.037-5.167-2.92-7.05A9.904 9.904 0 0 0 12.031 2zm0 18.225h-.003a8.25 8.25 0 0 1-4.207-1.152l-.302-.179-3.133.822.836-3.053-.197-.313a8.234 8.234 0 0 1-1.268-4.381c0-4.553 3.704-8.257 8.277-8.257 2.21 0 4.287.861 5.849 2.424a8.219 8.219 0 0 1 2.422 5.833c0 4.553-3.704 8.256-8.274 8.256zm4.538-6.185c-.249-.125-1.472-.726-1.7-.809-.228-.083-.394-.125-.56.125-.166.249-.643.809-.788.975-.145.166-.29.187-.539.062-.249-.125-1.051-.387-2.002-1.235-.74-.66-1.24-1.474-1.385-1.723-.145-.249-.015-.384.109-.508.112-.112.249-.29.373-.436.125-.145.166-.249.249-.415.083-.166.041-.311-.021-.436-.062-.125-.56-1.349-.768-1.847-.202-.485-.407-.419-.56-.427l-.477-.008c-.166 0-.436.062-.664.311-.228.249-.871.851-.871 2.075s.892 2.407 1.017 2.573c.125.166 1.755 2.68 4.252 3.758.594.256 1.058.409 1.419.524.596.189 1.139.162 1.568.098.478-.071 1.472-.602 1.68-1.183.207-.581.207-1.079.145-1.183-.062-.104-.228-.166-.477-.291z" />
              </svg>
            </a>
          </div>
        </div>

        <div className="pt-5 border-t border-white/25 flex flex-col sm:flex-row items-center justify-between gap-4 text-[10px] font-mono tracking-[0.26em] uppercase text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
          <span>© 2026 Jonopod Properties</span>
          <span>Crafted with intent</span>
        </div>
      </div>
    </footer>
  );
};
