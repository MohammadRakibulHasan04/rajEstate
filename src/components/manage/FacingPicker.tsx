import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { FACING_OPTIONS, formatFacings, MAX_FACINGS, parseFacings, toggleFacing } from '../../lib/facing';

const STANDARD_SET = new Set<string>(FACING_OPTIONS.map((f) => f.toLowerCase()));

interface FacingChipsProps {
  id?: string;
  value: readonly string[];
  onChange: (next: string[]) => void;
  allowCustom?: boolean;
  compact?: boolean;
}

/**
 * Multi-select compass orientation picker with clickable direction chips and
 * optional custom facing input.
 */
export const FacingChips: React.FC<FacingChipsProps> = ({
  id,
  value,
  onChange,
  allowCustom = true,
  compact = false,
}) => {
  const [customInput, setCustomInput] = useState('');
  const selected = parseFacings(value);
  const selectedLower = new Set(selected.map((s) => s.toLowerCase()));
  const customSelected = selected.filter((s) => !STANDARD_SET.has(s.toLowerCase()));

  const addCustom = () => {
    const incoming = parseFacings(customInput);
    if (!incoming.length) return;
    const merged = parseFacings([...selected, ...incoming]).slice(0, MAX_FACINGS);
    onChange(merged);
    setCustomInput('');
  };

  return (
    <div id={id} className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select one or more facings">
        {FACING_OPTIONS.map((dir) => {
          const active = selectedLower.has(dir.toLowerCase());
          return (
            <button
              key={dir}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(toggleFacing(selected, dir))}
              className={`inline-flex items-center gap-1.5 rounded-lg border transition-colors cursor-pointer ${
                compact ? 'px-2.5 py-1 text-[11.5px]' : 'px-3 py-1.5 text-xs'
              } ${
                active
                  ? 'border-[#9A6B3B] bg-[#9A6B3B]/14 text-[#5C3D1E] font-medium shadow-2xs'
                  : 'border-[#181512]/12 bg-white text-[#4A433B] hover:border-[#9A6B3B]/50 hover:text-[#181512]'
              }`}
            >
              {active && <Check className="w-3 h-3 text-[#9A6B3B] shrink-0" />}
              <span>{dir}</span>
            </button>
          );
        })}

        {customSelected.map((dir) => (
          <button
            key={dir}
            type="button"
            onClick={() => onChange(toggleFacing(selected, dir))}
            title={`Remove "${dir}"`}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-[#9A6B3B] bg-[#9A6B3B]/14 text-[#5C3D1E] font-medium transition-colors cursor-pointer hover:bg-[#9A6B3B]/22 ${
              compact ? 'px-2.5 py-1 text-[11.5px]' : 'px-3 py-1.5 text-xs'
            }`}
          >
            <span>{dir}</span>
            <X className="w-3 h-3 text-[#9A6B3B] shrink-0" />
          </button>
        ))}
      </div>

      {allowCustom && selected.length < MAX_FACINGS && (
        <div className="flex items-center gap-2 max-w-sm">
          <input
            type="text"
            className="lux-input !py-1.5 !px-3 !text-xs flex-1"
            value={customInput}
            placeholder="Custom facing (e.g. Corner, Park-Facing)"
            maxLength={40}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustom();
              }
            }}
            aria-label="Add custom facing"
          />
          <button
            type="button"
            disabled={!customInput.trim()}
            onClick={addCustom}
            className="btn-quiet !py-1.5 !px-3 !text-[10.5px] shrink-0 disabled:opacity-40"
          >
            <Plus className="w-3 h-3" /> Add
          </button>
        </div>
      )}
    </div>
  );
};

interface FacingCellPickerProps {
  value: readonly string[];
  onChange: (next: string[]) => void;
  ariaLabel?: string;
}

/**
 * Compact portal-backed multi-facing dropdown tailored for the project Units table,
 * avoiding overflow clipping inside horizontally scrollable tables.
 */
export const FacingCellPicker: React.FC<FacingCellPickerProps> = ({ value, onChange, ariaLabel = 'Select unit facings' }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; flipUp: boolean } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const selected = parseFacings(value);
  const selectedLower = new Set(selected.map((s) => s.toLowerCase()));
  const customSelected = selected.filter((s) => !STANDARD_SET.has(s.toLowerCase()));
  const label = formatFacings(selected);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popWidth = Math.max(244, rect.width);
    const estHeight = 250;
    const spaceBelow = window.innerHeight - rect.bottom;
    const flipUp = spaceBelow < estHeight && rect.top > estHeight;
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - popWidth - 8));
    setPos({
      top: flipUp ? rect.top - 6 : rect.bottom + 6,
      left,
      width: popWidth,
      flipUp,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onViewportChange = () => updatePosition();

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={label || 'Select one or more facings'}
        className="lux-input !py-1.5 !px-2 !text-[13px] w-full flex items-center justify-between gap-1.5 text-left cursor-pointer"
      >
        <span className={`truncate ${label ? 'text-[#181512]' : 'text-[#8C8275]'}`}>
          {label || '—'}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-[#786F63] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: pos.width,
              transform: pos.flipUp ? 'translateY(-100%)' : undefined,
            }}
            className="z-[180] rounded-xl border border-[#181512]/15 bg-[#ffffff] shadow-[0_18px_45px_-12px_rgba(24,21,18,0.22)] p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="mono-label !text-[9.5px] text-[#786F63]">
                Facing ({selected.length} selected)
              </span>
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-[10.5px] font-mono text-[#786F63] hover:text-red-600 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {FACING_OPTIONS.map((dir) => {
                const active = selectedLower.has(dir.toLowerCase());
                return (
                  <button
                    key={dir}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange(toggleFacing(selected, dir))}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer text-left ${
                      active
                        ? 'border-[#9A6B3B] bg-[#9A6B3B]/14 text-[#5C3D1E] font-medium'
                        : 'border-[#181512]/10 bg-[#FAF7F2]/60 text-[#3D362E] hover:border-[#9A6B3B]/45'
                    }`}
                  >
                    <span className="truncate">{dir}</span>
                    {active && <Check className="w-3 h-3 text-[#9A6B3B] shrink-0" />}
                  </button>
                );
              })}
            </div>

            {customSelected.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1 border-t border-[#181512]/[0.08]">
                {customSelected.map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => onChange(toggleFacing(selected, dir))}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#9A6B3B]/40 bg-[#9A6B3B]/10 text-[11px] text-[#5C3D1E] cursor-pointer"
                  >
                    <span>{dir}</span>
                    <X className="w-2.5 h-2.5" />
                  </button>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-1 border-t border-[#181512]/[0.08]">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3 py-1 rounded-lg bg-[#9A6B3B] text-white text-[11px] font-mono uppercase tracking-wider hover:bg-[#7C5329] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
