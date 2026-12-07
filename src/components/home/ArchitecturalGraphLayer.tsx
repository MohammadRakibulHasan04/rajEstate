import React, { useEffect, useRef } from 'react';

export type GraphVariant = 'manifesto' | 'services' | 'showcase' | 'contact';

export interface ArchitecturalGraphLayerProps {
  variant: GraphVariant;
}

interface MosaicCell {
  /** Column offset from horizontal center (0 = centered column). */
  col: number;
  /** 0-based row from section top. */
  row: number;
  tone: 'stone' | 'bronze';
}

const MASK_CLASS: Record<GraphVariant, string> = {
  manifesto: 'aesthetic-grid-mask-manifesto',
  services: 'aesthetic-grid-mask-services',
  showcase: 'aesthetic-grid-mask-showcase',
  contact: 'aesthetic-grid-mask-contact',
};

const AMBIENT_WASH: Record<GraphVariant, string> = {
  manifesto:
    'radial-gradient(62% 58% at 54% 52%, rgba(244, 241, 236, 0.72) 0%, rgba(154, 107, 59, 0.03) 44%, transparent 78%)',
  services:
    'radial-gradient(72% 56% at 50% 42%, rgba(244, 241, 236, 0.88) 0%, rgba(154, 107, 59, 0.036) 46%, transparent 80%)',
  showcase:
    'radial-gradient(66% 36% at 50% 24%, rgba(244, 241, 236, 0.78) 0%, rgba(154, 107, 59, 0.035) 48%, transparent 80%), radial-gradient(64% 44% at 50% 62%, rgba(244, 241, 236, 0.52) 0%, transparent 78%)',
  contact:
    'radial-gradient(62% 56% at 62% 40%, rgba(244, 241, 236, 0.72) 0%, rgba(154, 107, 59, 0.03) 46%, transparent 78%)',
};

/**
 * Sparse, whisper-soft tinted cells positioned within each section's focal cloud
 * so the grid feels curated and architectural rather than plain graph paper.
 */
const MOSAIC_CELLS: Record<GraphVariant, MosaicCell[]> = {
  manifesto: [
    { col: -5, row: 4, tone: 'stone' },
    { col: -2, row: 3, tone: 'bronze' },
    { col: 1, row: 4, tone: 'stone' },
    { col: 4, row: 3, tone: 'stone' },
    { col: -3, row: 7, tone: 'stone' },
    { col: 0, row: 6, tone: 'bronze' },
    { col: 3, row: 7, tone: 'bronze' },
    { col: 6, row: 5, tone: 'stone' },
  ],
  services: [
    { col: -7, row: 3, tone: 'stone' },
    { col: -4, row: 4, tone: 'bronze' },
    { col: -1, row: 3, tone: 'stone' },
    { col: 2, row: 4, tone: 'bronze' },
    { col: 5, row: 3, tone: 'stone' },
    { col: 7, row: 5, tone: 'stone' },
    { col: -6, row: 7, tone: 'stone' },
    { col: -2, row: 6, tone: 'bronze' },
    { col: 1, row: 7, tone: 'stone' },
    { col: 4, row: 6, tone: 'bronze' },
    { col: 6, row: 8, tone: 'stone' },
  ],
  showcase: [
    { col: -7, row: 4, tone: 'stone' },
    { col: -4, row: 3, tone: 'bronze' },
    { col: -1, row: 5, tone: 'stone' },
    { col: 2, row: 4, tone: 'bronze' },
    { col: 5, row: 3, tone: 'stone' },
    { col: 7, row: 6, tone: 'stone' },
    { col: -5, row: 8, tone: 'bronze' },
    { col: -2, row: 9, tone: 'stone' },
    { col: 1, row: 8, tone: 'stone' },
    { col: 4, row: 9, tone: 'bronze' },
    { col: -3, row: 12, tone: 'stone' },
    { col: 2, row: 13, tone: 'stone' },
  ],
  contact: [
    { col: -4, row: 4, tone: 'stone' },
    { col: -1, row: 3, tone: 'stone' },
    { col: 2, row: 4, tone: 'bronze' },
    { col: 5, row: 3, tone: 'stone' },
    { col: 7, row: 5, tone: 'bronze' },
    { col: 1, row: 7, tone: 'stone' },
    { col: 4, row: 8, tone: 'bronze' },
    { col: 6, row: 10, tone: 'stone' },
    { col: -2, row: 9, tone: 'stone' },
  ],
};

/**
 * Serene, single-scale intelligent grid backdrop for home page sections.
 *
 * - Crisp 48px (36px mobile) single-weight hairlines aligned from center
 * - Organic radial cloud masks + feathered edges that dissolve into pure white
 * - Sparse soft-tinted mosaic tiles within the focal zone
 * - Pointer-snapped active cell + soft fading trail cell (fine pointers only,
 *   zero React re-renders, stays strictly inside the section's radial mask)
 * - Self-contained in `absolute inset-0 overflow-hidden` so sticky elements
 *   in the parent section remain completely unaffected.
 */
export const ArchitecturalGraphLayer: React.FC<ArchitecturalGraphLayerProps> = ({
  variant,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const activeCellRef = useRef<HTMLDivElement>(null);
  const trailCellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const glow = glowRef.current;
    const activeCell = activeCellRef.current;
    const trailCell = trailCellRef.current;
    const section = root?.parentElement;
    if (!root || !glow || !activeCell || !trailCell || !section) return;

    const mq = window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
    if (!mq.matches) return;

    let rafId = 0;
    let trailTimer: number | null = null;
    let lastClientX = -9999;
    let lastClientY = -9999;
    let inside = false;
    let prevCol = Number.NaN;
    let prevRow = Number.NaN;
    let lastSnapX = -9999;
    let lastSnapY = -9999;

    const paint = () => {
      rafId = 0;
      if (!inside) return;

      const rect = root.getBoundingClientRect();
      const cell = parseFloat(window.getComputedStyle(root).getPropertyValue('--grid-cell')) || 48;
      const relX = lastClientX - rect.left;
      const relY = lastClientY - rect.top;

      // Subtle hairline gleam around pointer
      glow.style.setProperty('--grid-mx', `${relX.toFixed(1)}px`);
      glow.style.setProperty('--grid-my', `${relY.toFixed(1)}px`);
      glow.style.opacity = '1';

      // Snap cleanly to the exact 50%-centered CSS grid cell
      const centerOffset = rect.width / 2 - cell / 2;
      const col = Math.floor((relX - centerOffset) / cell);
      const row = Math.floor(relY / cell);
      const snapX = centerOffset + col * cell + 1;
      const snapY = row * cell + 1;

      if (col !== prevCol || row !== prevRow) {
        if (!Number.isNaN(prevCol)) {
          trailCell.style.transform = `translate3d(${lastSnapX.toFixed(1)}px, ${lastSnapY.toFixed(1)}px, 0)`;
          trailCell.style.opacity = '1';
          if (trailTimer !== null) window.clearTimeout(trailTimer);
          trailTimer = window.setTimeout(() => {
            trailCell.style.opacity = '0';
            trailTimer = null;
          }, 260);
        }
        prevCol = col;
        prevRow = row;
        lastSnapX = snapX;
        lastSnapY = snapY;
      }

      activeCell.style.transform = `translate3d(${snapX.toFixed(1)}px, ${snapY.toFixed(1)}px, 0)`;
      activeCell.style.opacity = '1';
    };

    const onMove = (e: PointerEvent) => {
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      inside = true;
      if (!rafId) rafId = window.requestAnimationFrame(paint);
    };

    const onLeave = () => {
      inside = false;
      prevCol = Number.NaN;
      prevRow = Number.NaN;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (trailTimer !== null) {
        window.clearTimeout(trailTimer);
        trailTimer = null;
      }
      glow.style.opacity = '0';
      activeCell.style.opacity = '0';
      trailCell.style.opacity = '0';
    };

    section.addEventListener('pointermove', onMove, { passive: true });
    section.addEventListener('pointerleave', onLeave, { passive: true });

    return () => {
      section.removeEventListener('pointermove', onMove);
      section.removeEventListener('pointerleave', onLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (trailTimer !== null) window.clearTimeout(trailTimer);
    };
  }, []);

  const cells = MOSAIC_CELLS[variant];

  const topFadeClass =
    variant === 'manifesto'
      ? 'h-24 sm:h-32 md:h-40 bg-gradient-to-b from-[#ffffff] via-[#ffffff]/85 to-transparent'
      : 'h-16 sm:h-24 bg-gradient-to-b from-[#ffffff] via-[#ffffff]/60 to-transparent';

  const bottomFadeClass =
    variant === 'contact'
      ? 'h-32 sm:h-44 md:h-52 bg-gradient-to-t from-[#ffffff] via-[#ffffff]/92 to-transparent'
      : 'h-20 sm:h-28 bg-gradient-to-t from-[#ffffff] via-[#ffffff]/75 to-transparent';

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="aesthetic-grid-scope pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* 1. Whisper-soft atmospheric wash so pure-white floating cards gain quiet depth */}
      <div
        className="absolute inset-0"
        style={{ backgroundImage: AMBIENT_WASH[variant] }}
      />

      {/* 2. Organic radial-masked grid field, mosaic cells, and pointer-snapped tiles */}
      <div className={`absolute inset-0 ${MASK_CLASS[variant]}`}>
        {/* Clean single-scale hairline grid */}
        <div className="aesthetic-grid-lines absolute inset-0" />

        {/* Sparse curated tinted mosaic tiles */}
        {cells.map((cell, idx) => (
          <span
            key={idx}
            className="absolute block"
            style={{
              left: `calc(50% + ${cell.col - 0.5} * var(--grid-cell) + 1px)`,
              top: `calc(${cell.row} * var(--grid-cell) + 1px)`,
              width: 'calc(var(--grid-cell) - 1px)',
              height: 'calc(var(--grid-cell) - 1px)',
              backgroundColor:
                cell.tone === 'bronze'
                  ? 'rgba(154, 107, 59, 0.045)'
                  : 'rgba(24, 21, 18, 0.026)',
            }}
          />
        ))}

        {/* Soft fading trail tile */}
        <div
          ref={trailCellRef}
          className="aesthetic-grid-hover-cell absolute top-0 left-0 opacity-0 transition-opacity duration-700 ease-out will-change-transform"
          style={{
            width: 'calc(var(--grid-cell) - 1px)',
            height: 'calc(var(--grid-cell) - 1px)',
            backgroundColor: 'rgba(154, 107, 59, 0.032)',
          }}
        />

        {/* Active pointer-snapped tile */}
        <div
          ref={activeCellRef}
          className="aesthetic-grid-hover-cell absolute top-0 left-0 opacity-0 transition-[opacity] duration-300 ease-out will-change-transform"
          style={{
            width: 'calc(var(--grid-cell) - 1px)',
            height: 'calc(var(--grid-cell) - 1px)',
            backgroundColor: 'rgba(154, 107, 59, 0.068)',
            boxShadow: 'inset 0 0 0 1px rgba(154, 107, 59, 0.14)',
          }}
        />

        {/* Gentle radial hairline sheen following pointer */}
        <div
          ref={glowRef}
          className="aesthetic-grid-lines-glow absolute inset-0 opacity-0"
        />
      </div>

      {/* 3. Seamless top & bottom edge feathers into pure white */}
      <div className={`absolute inset-x-0 top-0 ${topFadeClass}`} />
      <div className={`absolute inset-x-0 bottom-0 ${bottomFadeClass}`} />
    </div>
  );
};
