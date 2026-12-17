import React from 'react';
import { Bookmark, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Link } from '../../lib/router';
import logoImg from '../../assets/logo.webp';

interface PropertiesHeaderProps {
  onOpenSavedDrawer: () => void;
}

export const PropertiesHeader: React.FC<PropertiesHeaderProps> = ({ onOpenSavedDrawer }) => {
  const { isAdmin, savedPropertyIds } = useAuth();

  return (
    <header className="sticky top-0 z-40 w-full bg-[#ffffff]/94 backdrop-blur-xl border-b border-[#181512]/[0.08] shadow-[0_8px_28px_-18px_rgba(24,21,18,0.08)]">
      <div className="max-w-[92rem] mx-auto px-4 sm:px-6 md:px-10 lg:px-14 h-[72px] flex items-center justify-between gap-4">
        {/* Left: Brand Logo */}
        <Link
          to="/"
          className="group flex items-center gap-3 text-[#181512] shrink-0"
          aria-label="Jonopod Properties home"
        >
          <img
            src={logoImg}
            alt="Jonopod Properties"
            width={520}
            height={179}
            decoding="async"
            className="h-7 sm:h-8 md:h-9 w-auto object-contain transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </Link>

        {/* Center: Primary Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-8 text-[10.5px] font-mono tracking-[0.26em] uppercase text-[#5C5346]"
        >
          <Link
            to="/"
            className="relative py-2 hover:text-[#181512] transition-colors after:absolute after:left-0 after:-bottom-0.5 after:h-px after:w-full after:bg-[#9A6B3B] after:origin-right after:scale-x-0 hover:after:origin-left hover:after:scale-x-100 after:transition-transform after:duration-500"
          >
            Home
          </Link>
          <Link
            to="/properties"
            aria-current="page"
            className="relative py-2 text-[#181512] font-medium after:absolute after:left-0 after:-bottom-0.5 after:h-px after:w-full after:bg-[#9A6B3B]"
          >
            Buy
          </Link>
          <Link
            to="/#contact"
            className="relative py-2 hover:text-[#181512] transition-colors after:absolute after:left-0 after:-bottom-0.5 after:h-px after:w-full after:bg-[#9A6B3B] after:origin-right after:scale-x-0 hover:after:origin-left hover:after:scale-x-100 after:transition-transform after:duration-500"
          >
            Sell
          </Link>
          <Link
            to="/#contact"
            className="relative py-2 hover:text-[#181512] transition-colors after:absolute after:left-0 after:-bottom-0.5 after:h-px after:w-full after:bg-[#9A6B3B] after:origin-right after:scale-x-0 hover:after:origin-left hover:after:scale-x-100 after:transition-transform after:duration-500"
          >
            Contact
          </Link>
        </nav>

        {/* Right: Utilities (Admin Studio + Saved Portfolio Drawer) */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isAdmin && (
            <Link
              to="/manage"
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#9A6B3B]/40 bg-[#9A6B3B]/10 text-[10px] font-mono tracking-widest text-[#684724] uppercase hover:bg-[#9A6B3B]/20 transition-colors"
              title="Open Jonopod Properties Admin"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Studio</span>
            </Link>
          )}

          <button
            type="button"
            aria-label="Saved Portfolio Properties"
            onClick={onOpenSavedDrawer}
            className="relative p-2.5 rounded-full border border-[#181512]/15 bg-[#ffffff] text-[#3D362E] hover:text-[#181512] hover:border-[#9A6B3B]/60 transition-colors cursor-pointer"
            title="Saved Portfolio Properties"
          >
            <Bookmark className="w-4 h-4" />
            {savedPropertyIds.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#9A6B3B] text-white font-mono text-[9px] font-bold flex items-center justify-center">
                {savedPropertyIds.length}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
