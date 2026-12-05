import React from 'react';
import { Check, ChevronDown, ChevronUp, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { VerificationEvent } from '../../types/listing';
import { createId } from '../../lib/sections';
import { TextInput } from './fields';

interface VerificationPreset {
  label: string;
  note: string;
}

const VERIFICATION_PRESETS: VerificationPreset[] = [
  { label: 'Site Visited', note: 'Property physically visited and inspected on site' },
  { label: 'Seller Identity', note: 'Seller identity and contact verified' },
  { label: 'Ownership Documents', note: 'Deed and ownership papers reviewed' },
  { label: 'Physical Measurement', note: 'Area, rooms and layout checked on site' },
  { label: 'RAJUK / Plan Approval', note: 'Building plan and approval documents reviewed' },
  { label: 'Utility & Tax Clearance', note: 'Gas, water, electricity and tax status checked' },
  { label: 'Neighborhood Check', note: 'Approach road and surroundings verified' },
  { label: 'Market Price Check', note: 'Asking price reviewed against local market' },
];

interface VerificationEditorProps {
  value: VerificationEvent[];
  onChange: (next: VerificationEvent[]) => void;
}

export const VerificationEditor: React.FC<VerificationEditorProps> = ({ value, onChange }) => {
  const items = Array.isArray(value) ? value : [];

  const updateAt = (index: number, patch: Partial<VerificationEvent>) => {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const removeAt = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [picked] = next.splice(index, 1);
    next.splice(target, 0, picked);
    onChange(next);
  };

  const addCustom = () => {
    onChange([
      ...items,
      {
        id: createId('ver'),
        label: '',
        checked: false,
      },
    ]);
  };

  const togglePreset = (preset: VerificationPreset) => {
    const existingIdx = items.findIndex(
      (i) => i.label.trim().toLowerCase() === preset.label.trim().toLowerCase()
    );
    if (existingIdx >= 0) {
      removeAt(existingIdx);
    } else {
      onChange([
        ...items,
        {
          id: createId('ver'),
          label: preset.label,
          checked: true,
          note: preset.note,
        },
      ]);
    }
  };

  return (
    <div className="space-y-5">
      {/* Quick-add preset verification events */}
      <div className="rounded-2xl border border-[#181512]/10 bg-[#F6F2EA]/75 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="mono-label !text-[9.5px] text-[#6E6559]">
            Quick Add Verification Events (Click to toggle)
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {VERIFICATION_PRESETS.map((preset) => {
            const active = items.some(
              (i) => i.label.trim().toLowerCase() === preset.label.trim().toLowerCase()
            );
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => togglePreset(preset)}
                data-active={active}
                className="chip !py-1.5 !px-3 !normal-case !tracking-normal !font-sans !text-xs"
              >
                <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-emerald-700' : 'text-[#9A6B3B]'}`} />
                <span>{preset.label}</span>
                {active && <Check className="w-3 h-3 text-emerald-700 ml-0.5" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Verification Event List */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#181512]/15 bg-[#F6F2EA]/50 p-6 text-center text-xs text-[#786F63]">
          No verification events yet. Click a quick-add event above (like Site Visited or Seller Identity) or add a custom event below.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={item.id || idx}
              className={`rounded-2xl border p-3.5 sm:p-4 transition-colors ${
                item.checked
                  ? 'border-emerald-700/25 bg-emerald-50/35 hover:border-emerald-700/40'
                  : 'border-[#181512]/10 bg-[#FCFBF8] hover:border-[#9A6B3B]/45'
              }`}
            >
              <div className="grid sm:grid-cols-[auto_1.2fr_1.1fr_135px_auto] gap-3 items-center">
                {/* Interactive Check Button */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.checked}
                  aria-label={`Mark "${item.label || `Event ${idx + 1}`}" as ${item.checked ? 'unverified' : 'verified'}`}
                  onClick={() => updateAt(idx, { checked: !item.checked })}
                  className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-mono uppercase tracking-wider transition-all cursor-pointer shrink-0 ${
                    item.checked
                      ? 'border-emerald-700/40 bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
                      : 'border-[#181512]/15 bg-white text-[#5C5346] hover:border-[#9A6B3B] hover:text-[#181512]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                      item.checked
                        ? 'border-white/50 bg-white/20 text-white'
                        : 'border-[#181512]/25 bg-[#F8F7F4]'
                    }`}
                  >
                    {item.checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span>{item.checked ? 'Verified' : 'Check'}</span>
                </button>

                {/* Event Name */}
                <TextInput
                  className="!py-2.5 !text-xs"
                  placeholder="Event (e.g. Site Visited, Seller Identity)"
                  value={item.label}
                  onChange={(label) => updateAt(idx, { label })}
                  aria-label="Verification event"
                  maxLength={100}
                />

                {/* Optional Note */}
                <TextInput
                  className="!py-2.5 !text-xs"
                  placeholder="Short note (optional)"
                  value={item.note || ''}
                  onChange={(note) => updateAt(idx, { note: note.trim() ? note : undefined })}
                  aria-label="Verification note"
                  maxLength={180}
                />

                {/* Optional Date */}
                <TextInput
                  type="date"
                  className="!py-2.5 !text-xs"
                  value={item.date || ''}
                  onChange={(date) => updateAt(idx, { date: date || undefined })}
                  aria-label="Verification date"
                />

                {/* Row Actions */}
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => move(idx, -1)}
                    disabled={idx === 0}
                    className="p-2 rounded-lg text-[#6E6559] hover:text-[#181512] disabled:opacity-25 cursor-pointer"
                    title="Move up"
                    aria-label="Move event up"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, 1)}
                    disabled={idx === items.length - 1}
                    className="p-2 rounded-lg text-[#6E6559] hover:text-[#181512] disabled:opacity-25 cursor-pointer"
                    title="Move down"
                    aria-label="Move event down"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeAt(idx)}
                    className="p-2 rounded-lg text-[#6E6559] hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                    title="Remove event"
                    aria-label="Remove event"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        id="verification-add"
        onClick={addCustom}
        className="btn-quiet !py-2.5 !px-4"
      >
        <Plus className="w-3.5 h-3.5 text-[#9A6B3B]" />
        <span>Add Verification Event</span>
      </button>
    </div>
  );
};
