import React, { useState } from 'react';
import { Eye, FilePlus2, Link2, Lock, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import { Listing, Unit, UnitStatus } from '../../types/listing';
import { formatBdt, formatNumber } from '../../lib/format';
import { formatFacings, parseFacings, resolveFacings } from '../../lib/facing';
import { syncUnitFromListing } from '../../lib/hierarchy';
import { Link } from '../../lib/router';
import { FacingCellPicker, FacingChips } from './FacingPicker';

interface Props {
  units: Unit[];
  onChange: (u: Unit[]) => void;
  /** unitId → apartment listing with its own detail page. */
  unitPages?: Record<string, Listing>;
  /** Creates a dedicated apartment listing linked to this unit. */
  onCreateUnitPage?: (u: Unit) => void;
  creatingUnitId?: string | null;
  /** Optional confirmation callback before navigating to a linked apartment editor. */
  onBeforeNavigate?: (e: React.MouseEvent) => void;
}

const uid = () => Math.random().toString(36).slice(2, 9);

const syncedCellCls =
  'inline-flex items-center w-full rounded-lg border border-[#9A6B3B]/20 bg-[#F6F2EA]/85 px-2.5 py-1.5 text-[13px] text-[#3D362E] font-medium select-text';

/** Units table with a bulk generator for whole floors. */
export const UnitsEditor: React.FC<Props> = ({
  units,
  onChange,
  unitPages = {},
  onCreateUnitPage,
  creatingUnitId,
  onBeforeNavigate,
}) => {
  const [gen, setGen] = useState({
    fromFloor: 2,
    toFloor: 10,
    letters: 'A,B',
    sizeSqft: 1500,
    beds: 3,
    baths: 3,
    balconies: 2,
    facings: ['South'] as string[],
    basePrice: 15000000,
    perFloor: 200000,
  });
  const [open, setOpen] = useState(units.length === 0);

  const linkedCount = units.filter((u) => Boolean(unitPages[u.id])).length;

  const update = (id: string, patch: Partial<Unit>) =>
    onChange(units.map((u) => (u.id === id ? { ...u, ...patch } : u)));

  const removeUnit = (u: Unit, page: Listing | undefined) => {
    if (
      page &&
      !window.confirm(
        `Unit ${u.code} is linked to "${page.title}". Removing it from this project will unlink the unit slot while keeping the single apartment/flat page and all its specs intact. Continue?`
      )
    ) {
      return;
    }
    onChange(units.filter((x) => x.id !== u.id));
  };

  const generate = () => {
    const letters = gen.letters.split(',').map((s) => s.trim()).filter(Boolean);
    const existing = new Set(units.map((u) => u.code.trim().toLowerCase()));
    const facings = parseFacings(gen.facings);
    const facing = formatFacings(facings);
    const created: Unit[] = [];
    for (let f = gen.fromFloor; f <= gen.toFloor; f++) {
      for (const L of letters) {
        const code = `${f}${L}`;
        if (existing.has(code.toLowerCase())) continue;
        created.push({
          id: uid(),
          code,
          floor: f,
          sizeSqft: gen.sizeSqft,
          beds: gen.beds,
          baths: gen.baths,
          balconies: gen.balconies,
          facing,
          facings,
          price: gen.basePrice + (f - gen.fromFloor) * gen.perFloor,
          status: 'available',
        });
      }
    }
    onChange([...units, ...created].sort((a, b) => a.floor - b.floor || a.code.localeCompare(b.code)));
    setOpen(false);
  };

  const num = (v: string) => (v === '' ? 0 : Math.max(0, Number(v)));
  const g = (k: Exclude<keyof typeof gen, 'facings'>, v: string) =>
    setGen({ ...gen, [k]: k === 'letters' ? v : num(v) });

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#9A6B3B]/30 bg-[#9A6B3B]/[0.05] p-5">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 text-sm text-[#684724] font-medium cursor-pointer">
          <Wand2 className="w-4 h-4 text-[#9A6B3B]" /> Generate units for a range of floors
        </button>
        {open && (
          <div className="mt-5 grid grid-cols-2 md:grid-cols-5 gap-3">
            {(
              [
                ['fromFloor', 'From floor'],
                ['toFloor', 'To floor'],
                ['letters', 'Unit letters'],
                ['sizeSqft', 'Size (sq ft)'],
                ['beds', 'Beds'],
                ['baths', 'Baths'],
                ['balconies', 'Balconies'],
                ['basePrice', 'Base price ৳'],
                ['perFloor', '+ per floor ৳'],
              ] as [Exclude<keyof typeof gen, 'facings'>, string][]
            ).map(([k, label]) => (
              <label key={k} className="block">
                <span className="mono-label block mb-1.5">{label}</span>
                <input className="lux-input !py-2.5" value={gen[k]} onChange={(e) => g(k, e.target.value)} type={k === 'letters' ? 'text' : 'number'} />
              </label>
            ))}
            <div className="col-span-2 md:col-span-5 pt-1">
              <span className="mono-label block mb-2">
                Facing (Select one or more){gen.facings.length > 0 ? ` · ${formatFacings(gen.facings)}` : ''}
              </span>
              <FacingChips
                compact
                allowCustom={false}
                value={gen.facings}
                onChange={(facings) => setGen({ ...gen, facings })}
              />
            </div>
            <div className="col-span-2 md:col-span-5 flex items-center justify-between gap-4 pt-2">
              <span className="text-[12px] text-[#6E6559]">
                Creates {Math.max(0, gen.toFloor - gen.fromFloor + 1) * gen.letters.split(',').filter((s) => s.trim()).length} units. Existing codes are skipped. Run again with a different size or facing for &ldquo;B&rdquo; units.
              </span>
              <button type="button" id="units-generate" onClick={generate} className="btn-gold !py-3">Generate</button>
            </div>
          </div>
        )}
      </div>

      {linkedCount > 0 && (
        <div className="rounded-xl border border-[#9A6B3B]/30 bg-[#FAF6EE] px-4 py-3 flex items-start gap-2.5 text-xs text-[#4A433B] leading-relaxed">
          <Link2 className="w-4 h-4 text-[#9A6B3B] shrink-0 mt-0.5" />
          <span>
            <strong>
              {linkedCount} linked {linkedCount === 1 ? 'unit' : 'units'}
            </strong>{' '}
            sync sq ft, bed, bath, balcony, and price from their single apartment/flat page (single source of truth). Click{' '}
            <strong>Edit</strong> on a linked row to update those specs. Code, floor, facing, status, and plan URL stay editable here and sync to the linked unit page.
          </span>
        </div>
      )}

      {units.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[#181512]/10 bg-[#FCFBF8]">
          <table className="w-full text-sm min-w-[1080px]">
            <thead>
              <tr className="text-left border-b border-[#181512]/10 bg-[#F3EFE7]">
                {['Code', 'Floor', 'Sq ft', 'Bed', 'Bath', 'Balcony', 'Facing', 'Price ৳', 'Status', 'Plan URL', 'Detail Page', ''].map((h) => (
                  <th key={h} className="px-3 py-3 mono-label font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {units.map((u) => {
                const page = unitPages[u.id];
                const d = page ? syncUnitFromListing(u, page) : u;
                const syncTip = page ? `Synced from "${page.title}" — edit on the unit page` : undefined;
                const pageBadge = page
                  ? page.publish === 'published'
                    ? 'Live'
                    : page.publish === 'archived'
                      ? 'Archived'
                      : 'Draft'
                  : '';

                return (
                  <tr
                    key={u.id}
                    className={`border-b border-[#181512]/[0.06] ${
                      page ? 'bg-[#FAF6EE]/65 hover:bg-[#FAF6EE]' : 'hover:bg-[#FAF6EE]'
                    }`}
                  >
                    <td className="px-2 py-1.5 w-20">
                      <input
                        className="lux-input !py-1.5 !px-2 !text-[13px]"
                        value={u.code}
                        onChange={(e) => update(u.id, { code: e.target.value })}
                        aria-label={`Unit code for ${u.code}`}
                      />
                    </td>

                    <td className="px-2 py-1.5 w-20">
                      <input
                        type="number"
                        min={0}
                        className="lux-input !py-1.5 !px-2 !text-[13px]"
                        value={u.floor}
                        onChange={(e) => update(u.id, { floor: num(e.target.value) })}
                        aria-label={`Floor for unit ${u.code}`}
                      />
                    </td>

                    {page ? (
                      <>
                        <td className="px-2 py-1.5 w-24" title={syncTip}>
                          <span className={syncedCellCls}>{formatNumber(d.sizeSqft)}</span>
                        </td>
                        <td className="px-2 py-1.5 w-16" title={syncTip}>
                          <span className={syncedCellCls}>{d.beds}</span>
                        </td>
                        <td className="px-2 py-1.5 w-16" title={syncTip}>
                          <span className={syncedCellCls}>{d.baths}</span>
                        </td>
                        <td className="px-2 py-1.5 w-16" title={syncTip}>
                          <span className={syncedCellCls}>{d.balconies ?? 0}</span>
                        </td>
                        <td className="px-2 py-1.5 w-40">
                          <FacingCellPicker
                            value={resolveFacings(u)}
                            ariaLabel={`Facings for unit ${u.code}`}
                            onChange={(facings) =>
                              update(u.id, {
                                facings,
                                facing: formatFacings(facings),
                              })
                            }
                          />
                        </td>
                        <td className="px-2 py-1.5 w-36" title={syncTip}>
                          <span className={`${syncedCellCls} justify-between gap-1`}>
                            <span className="truncate">{d.price > 0 ? formatNumber(d.price) : '—'}</span>
                            <Lock className="w-3 h-3 text-[#9A6B3B] shrink-0" aria-hidden="true" />
                          </span>
                          <span lang="bn" className="block text-xs font-nakkhatra text-[#786F63] mt-0.5 px-1">
                            {formatBdt(d.price, { short: true })}
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-2 py-1.5 w-24">
                          <input
                            type="number"
                            min={0}
                            className="lux-input !py-1.5 !px-2 !text-[13px]"
                            value={u.sizeSqft}
                            onChange={(e) => update(u.id, { sizeSqft: num(e.target.value) })}
                          />
                        </td>
                        <td className="px-2 py-1.5 w-16">
                          <input
                            type="number"
                            min={0}
                            className="lux-input !py-1.5 !px-2 !text-[13px]"
                            value={u.beds}
                            onChange={(e) => update(u.id, { beds: num(e.target.value) })}
                          />
                        </td>
                        <td className="px-2 py-1.5 w-16">
                          <input
                            type="number"
                            min={0}
                            className="lux-input !py-1.5 !px-2 !text-[13px]"
                            value={u.baths}
                            onChange={(e) => update(u.id, { baths: num(e.target.value) })}
                          />
                        </td>
                        <td className="px-2 py-1.5 w-16">
                          <input
                            type="number"
                            min={0}
                            className="lux-input !py-1.5 !px-2 !text-[13px]"
                            value={u.balconies ?? 0}
                            onChange={(e) => update(u.id, { balconies: num(e.target.value) })}
                          />
                        </td>
                        <td className="px-2 py-1.5 w-40">
                          <FacingCellPicker
                            value={resolveFacings(u)}
                            ariaLabel={`Facings for unit ${u.code}`}
                            onChange={(facings) =>
                              update(u.id, {
                                facings,
                                facing: formatFacings(facings),
                              })
                            }
                          />
                        </td>
                        <td className="px-2 py-1.5 w-36">
                          <input
                            type="number"
                            min={0}
                            className="lux-input !py-1.5 !px-2 !text-[13px]"
                            value={u.price}
                            onChange={(e) => update(u.id, { price: num(e.target.value) })}
                          />
                          <span lang="bn" className="block text-xs font-nakkhatra text-[#786F63] mt-0.5 px-1">
                            {formatBdt(u.price, { short: true })}
                          </span>
                        </td>
                      </>
                    )}

                    <td className="px-2 py-1.5 w-32">
                      <select
                        className={`lux-select !py-1.5 !px-2 !text-[13px] ${
                          u.status === 'available' ? '!text-[#5C3D1E] font-medium' : u.status === 'sold' ? '!text-[#8C8275]' : ''
                        }`}
                        value={u.status}
                        onChange={(e) => update(u.id, { status: e.target.value as UnitStatus })}
                      >
                        <option value="available">Available</option>
                        <option value="booked">Booked</option>
                        <option value="sold">Sold</option>
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        className="lux-input !py-1.5 !px-2 !text-[13px]"
                        placeholder="https://"
                        value={u.floorPlanUrl ?? ''}
                        onChange={(e) => update(u.id, { floorPlanUrl: e.target.value || undefined })}
                      />
                    </td>
                    <td className="px-2 py-1.5 w-44">
                      {page ? (
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/manage/edit/${page.id}`}
                            onClick={onBeforeNavigate}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono uppercase tracking-wider transition-colors ${
                              page.publish === 'published'
                                ? 'border-emerald-700/40 bg-emerald-600/10 text-emerald-800 hover:border-emerald-600'
                                : page.publish === 'archived'
                                  ? 'border-[#181512]/20 bg-[#181512]/[0.06] text-[#4A433B] hover:border-[#9A6B3B]'
                                  : 'border-[#9A6B3B]/40 bg-[#9A6B3B]/10 text-[#5C3D1E] hover:border-[#9A6B3B]'
                            }`}
                            title={`Edit unit specs & page: ${page.title} (${page.publish})`}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{pageBadge}</span>
                          </Link>
                          <a
                            href={`/property/${page.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg border border-[#181512]/12 bg-[#F6F2EA] text-[#4A433B] hover:text-[#181512] hover:border-[#9A6B3B] transition-colors"
                            title="Preview unit detail page"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      ) : onCreateUnitPage ? (
                        <button
                          type="button"
                          disabled={creatingUnitId === u.id}
                          onClick={() => onCreateUnitPage(u)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#181512]/15 bg-[#F6F2EA] hover:border-[#9A6B3B] hover:text-[#5C3D1E] text-[11px] font-mono uppercase tracking-wider text-[#3D362E] transition-colors cursor-pointer disabled:opacity-50"
                          title={`Create dedicated detail page for Unit ${u.code}`}
                        >
                          <FilePlus2 className="w-3.5 h-3.5 text-[#9A6B3B]" />
                          <span>{creatingUnitId === u.id ? 'Creating…' : '+ Page'}</span>
                        </button>
                      ) : null}
                    </td>
                    <td className="px-2 py-1.5 w-10">
                      <button
                        type="button"
                        onClick={() => removeUnit(u, page)}
                        className="p-1.5 text-[#786F63] hover:text-red-600 cursor-pointer"
                        aria-label={`Remove unit ${u.code}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          id="unit-add"
          onClick={() => {
            const last = units[units.length - 1];
            const lastDisplay = last && unitPages[last.id] ? syncUnitFromListing(last, unitPages[last.id]) : last;
            const lastFacings = lastDisplay ? resolveFacings(lastDisplay) : ['South'];
            onChange([
              ...units,
              lastDisplay
                ? {
                    ...lastDisplay,
                    id: uid(),
                    code: `${lastDisplay.floor + 1}${lastDisplay.code.replace(/^\d+/, '')}`,
                    floor: lastDisplay.floor + 1,
                    facing: formatFacings(lastFacings),
                    facings: lastFacings,
                    status: 'available',
                  }
                : {
                    id: uid(),
                    code: '1A',
                    floor: 1,
                    sizeSqft: 1200,
                    beds: 3,
                    baths: 2,
                    balconies: 2,
                    facing: 'South',
                    facings: ['South'],
                    price: 0,
                    status: 'available',
                  },
            ]);
          }}
          className="btn-quiet"
        >
          <Plus className="w-3.5 h-3.5" /> Add unit
        </button>
        {units.length > 0 && (
          <span className="text-[11px] font-mono tracking-[0.18em] uppercase text-[#786F63]">
            {units.length} units · {units.filter((u) => u.status === 'available').length} available
            {linkedCount > 0 ? ` · ${linkedCount} synced from unit ${linkedCount === 1 ? 'page' : 'pages'}` : ''}
          </span>
        )}
      </div>
    </div>
  );
};
