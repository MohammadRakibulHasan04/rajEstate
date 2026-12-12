import React, { useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, ExternalLink, Film, Image as ImageIcon, Plus, Star, Trash2 } from 'lucide-react';
import { MediaImage, OverviewVisual } from '../../types/listing';
import { extractEmbedSrc, isImageUrl, parseImageUrls, parseVideoEmbed } from '../../lib/media';
import { createId } from '../../lib/sections';
import { Field, TextInput } from './fields';

const ROOM_OPTIONS = ['Exterior', 'Living', 'Dining', 'Bedroom', 'Kitchen', 'Bath', 'Balcony', 'Terrace', 'Aerial', 'Amenities', 'Detail'];

const iconBtn = 'p-1.5 rounded-md bg-white/95 text-[#3D362E] hover:text-[#181512] disabled:opacity-30 cursor-pointer shadow-xs';

const Thumb: React.FC<{ url: string; alt: string; contain?: boolean }> = ({ url, alt, contain }) => {
  const [failed, setFailed] = useState(false);
  if (!isImageUrl(url) || failed) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center text-[#9A3B3B] bg-[#F6F2EA] text-[11px] font-mono gap-1">
        <ImageIcon className="w-5 h-5 opacity-60" /> Invalid image
      </div>
    );
  }
  return <img src={url} alt={alt} onError={() => setFailed(true)} className={`absolute inset-0 w-full h-full ${contain ? 'object-contain p-2' : 'object-cover'}`} />;
};

/** Paste one or more URLs (newline, comma or space separated). */
const BulkUrlInput: React.FC<{ onAdd: (urls: string[]) => void; placeholder: string; buttonLabel: string; id: string }> = ({ onAdd, placeholder, buttonLabel, id }) => {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const submit = () => {
    const urls = parseImageUrls(value);
    if (!urls.length) {
      setError('Enter at least one valid https:// image link or /path.');
      return;
    }
    onAdd(urls);
    setValue('');
    setError('');
  };
  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3">
        <textarea
          id={id}
          rows={2}
          className="lux-textarea flex-1 !min-h-0"
          placeholder={placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          aria-invalid={!!error}
        />
        <button type="button" onClick={submit} disabled={!value.trim()} className="btn-gold !py-2.5 !px-5 justify-center sm:self-start">
          <Plus className="w-4 h-4" /> {buttonLabel}
        </button>
      </div>
      {error ? <p className="mt-1.5 text-[12px] text-red-600">{error}</p> : <p className="mt-1.5 text-[12px] text-[#6E6559]">Paste several links at once, one per line.</p>}
    </div>
  );
};

function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/* ── Cover + gallery ───────────────────────────────────────────── */

interface PhotosProps {
  hero: MediaImage;
  gallery: MediaImage[];
  onChange: (next: { hero: MediaImage; gallery: MediaImage[] }) => void;
  /** Shown when the cover is inherited from a parent project. */
  inheritedHeroUrl?: string;
}

export const PhotosEditor: React.FC<PhotosProps> = ({ hero, gallery, onChange, inheritedHeroUrl }) => {
  const existing = new Set([hero.url, ...gallery.map((g) => g.url)].filter(Boolean));
  const setGallery = (g: MediaImage[]) => onChange({ hero, gallery: g });

  const add = (urls: string[]) => {
    const fresh = urls.filter((u) => !existing.has(u));
    if (!fresh.length) return;
    if (!hero.url) {
      const [first, ...rest] = fresh;
      onChange({ hero: { url: first, room: 'Exterior' }, gallery: [...gallery, ...rest.map((url) => ({ url }))] });
    } else {
      setGallery([...gallery, ...fresh.map((url) => ({ url }))]);
    }
  };

  const makeCover = (i: number) => {
    const picked = gallery[i];
    const rest = gallery.filter((_, j) => j !== i);
    onChange({ hero: picked, gallery: hero.url ? [hero, ...rest] : rest });
  };

  return (
    <div className="space-y-6">
      <BulkUrlInput id="photos-add" onAdd={add} buttonLabel="Add Photos" placeholder="https://…/front.jpg" />

      <div>
        <div className="mono-label mb-3">Cover Photo</div>
        {hero.url ? (
          <div className="grid sm:grid-cols-[minmax(0,320px)_1fr] gap-4 items-start">
            <div className="relative aspect-[16/10] rounded-xl overflow-hidden border border-[#181512]/12 bg-[#EAE3D7]">
              <Thumb url={hero.url} alt="Cover" />
            </div>
            <div className="space-y-3">
              <TextInput value={hero.url} onChange={(url) => onChange({ hero: { ...hero, url }, gallery })} aria-label="Cover photo URL" className="!text-xs" />
              <TextInput value={hero.caption} placeholder="Caption (e.g. Front elevation)" onChange={(caption) => onChange({ hero: { ...hero, caption }, gallery })} aria-label="Cover caption" className="!text-xs" />
              <button type="button" onClick={() => onChange({ hero: { url: '' }, gallery })} className="btn-quiet !py-2 !text-[10.5px]">
                <Trash2 className="w-3.5 h-3.5" /> Remove Cover
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#181512]/15 bg-[#F6F2EA]/50 p-6 text-sm text-[#786F63]">
            {inheritedHeroUrl ? 'No cover set. The project cover photo will be used.' : 'No cover photo yet. The first photo you add becomes the cover.'}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="mono-label">Gallery</span>
          <span className="text-[11px] font-mono text-[#786F63]">{gallery.length} photos</span>
        </div>
        {gallery.length === 0 ? (
          <p className="text-sm text-[#6E6559] italic">No gallery photos yet.</p>
        ) : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {gallery.map((item, i) => (
              <li key={item.url + i} className="rounded-xl border border-[#181512]/10 bg-[#FCFBF8] overflow-hidden">
                <div className="relative aspect-[4/3] bg-[#EAE3D7]">
                  <Thumb url={item.url} alt={item.caption || `Photo ${i + 1}`} />
                  <div className="absolute top-2 right-2 flex gap-1">
                    <button type="button" className={iconBtn} onClick={() => makeCover(i)} title="Set as cover" aria-label={`Set photo ${i + 1} as cover`}>
                      <Star className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" className={iconBtn} disabled={i === 0} onClick={() => setGallery(move(gallery, i, -1))} aria-label={`Move photo ${i + 1} earlier`}>
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" className={iconBtn} disabled={i === gallery.length - 1} onClick={() => setGallery(move(gallery, i, 1))} aria-label={`Move photo ${i + 1} later`}>
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" className={`${iconBtn} !text-red-600`} onClick={() => setGallery(gallery.filter((_, j) => j !== i))} aria-label={`Delete photo ${i + 1}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="p-3 grid grid-cols-[110px_1fr] gap-2">
                  <select
                    className="lux-select !py-1.5 !text-xs"
                    value={item.room || ''}
                    onChange={(e) => setGallery(gallery.map((g, j) => (j === i ? { ...g, room: e.target.value || undefined } : g)))}
                    aria-label="Room"
                  >
                    <option value="">Room…</option>
                    {ROOM_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <TextInput
                    className="!py-1.5 !text-xs"
                    placeholder="Caption"
                    value={item.caption}
                    onChange={(caption) => setGallery(gallery.map((g, j) => (j === i ? { ...g, caption } : g)))}
                    aria-label="Caption"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

/* ── Project Overview Video ─────────────────────────────────────── */

export const VideoEditor: React.FC<{
  url?: string;
  onChange: (url: string) => void;
  inheritedUrl?: string;
  isProject?: boolean;
}> = ({ url, onChange, inheritedUrl, isProject = false }) => {
  const cleanUrl = url?.trim() || '';
  const meta = parseVideoEmbed(cleanUrl || inheritedUrl);

  const handleInput = (raw: string) => {
    // Automatically extract src if user pastes a full <iframe ...> embed snippet
    const next = /<iframe/i.test(raw) ? extractEmbedSrc(raw) : raw;
    onChange(next);
  };

  return (
    <div id="project-video" className="scroll-mt-28 rounded-xl border border-[#181512]/12 bg-[#F6F2EA]/65 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Film className="w-4 h-4 text-[#9A6B3B]" />
          <span className="mono-label text-[#181512]">
            {isProject ? 'Project Overview Video (Multi-Unit Project)' : 'Project Overview Video'}
          </span>
        </div>
        {cleanUrl ? (
          meta ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600/12 border border-emerald-700/30 text-[10px] font-mono uppercase tracking-wider text-emerald-800">
              <CheckCircle2 className="w-3 h-3" /> {meta.providerLabel} Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-700/30 text-[10px] font-mono uppercase tracking-wider text-amber-800">
              External Video Link
            </span>
          )
        ) : inheritedUrl ? (
          <span className="text-[11px] font-mono text-[#6E6559]">Inheriting project overview video</span>
        ) : null}
      </div>

      <Field
        label="Video URL or Embed Code"
        htmlFor="video-url"
        hint={
          cleanUrl
            ? meta
              ? isProject
                ? 'Embedded player ready. Shown at the top of the Overview section on the project page, and automatically inherited by unit pages.'
                : 'Embedded player ready. Shown at the top of the Overview section on the property page.'
              : 'Not a direct embed link — visitors will see a button to open the video.'
            : isProject
              ? 'Paste a YouTube, Vimeo, Google Drive, Facebook, direct MP4 link, or <iframe> embed code for the overall description of this project. Linked apartment/flat unit pages will also inherit this video.'
              : 'Paste a YouTube, Vimeo, Google Drive, Facebook, direct MP4 link, or a full <iframe> embed code for the overall project description.'
        }
      >
        <div className="flex gap-2.5">
          <TextInput
            id="video-url"
            className="flex-1"
            value={url}
            placeholder={inheritedUrl || 'https://www.youtube.com/watch?v=… or paste <iframe> embed code'}
            onChange={handleInput}
          />
          {cleanUrl && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="btn-quiet !py-2 !px-3.5 shrink-0"
              title="Remove video"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
        </div>
      </Field>

      {meta && (
        <div className="rounded-xl overflow-hidden border border-[#181512]/15 bg-[#141210] shadow-md">
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#181512] border-b border-white/10 text-[10px] font-mono uppercase tracking-[0.2em] text-[#E5D2B3]">
            <span>Embedded Player Preview · {meta.providerLabel}</span>
            <a
              href={meta.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-white/70 hover:text-white transition-colors"
            >
              Open Source <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="aspect-video w-full bg-black">
            {meta.provider === 'direct' ? (
              <video src={meta.embedUrl} controls playsInline preload="metadata" className="w-full h-full object-contain" />
            ) : (
              <iframe
                src={meta.embedUrl}
                title="Project overview video preview"
                className="w-full h-full border-0"
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* ── Overview Visual Frames (Generic Heading + Static Photo) ──── */

const OVERVIEW_VISUAL_PRESETS = ['Floor Plan', 'Satellite Image', 'Site Plan', 'Location Map'];

export const OverviewVisualsEditor: React.FC<{
  items: OverviewVisual[];
  onChange: (next: OverviewVisual[]) => void;
  inheritedCount?: number;
}> = ({ items, onChange, inheritedCount = 0 }) => {
  const list = Array.isArray(items) ? items : [];

  const updateAt = (index: number, patch: Partial<OverviewVisual>) => {
    onChange(list.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const addItem = (title = '') => {
    onChange([
      ...list,
      {
        id: createId('ov'),
        title,
        url: '',
      },
    ]);
  };

  return (
    <div id="overview-visuals" className="scroll-mt-28 rounded-xl border border-[#181512]/12 bg-[#F6F2EA]/65 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="mono-label flex items-center gap-2 text-[#181512]">
            <ImageIcon className="w-4 h-4 text-[#9A6B3B]" /> Overview Visuals
          </span>
          <p className="mt-1 text-[12px] text-[#6E6559]">
            Add static photo frames (e.g. Floor Plan, Satellite Image) with a heading to display inside the Overview section.
          </p>
        </div>
        <button type="button" onClick={() => addItem('')} className="btn-quiet !py-2 !px-3.5 !text-[10.5px] shrink-0">
          <Plus className="w-3.5 h-3.5 text-[#9A6B3B]" /> Add Photo Frame
        </button>
      </div>

      {/* Quick preset headings */}
      <div className="flex flex-wrap gap-2">
        {OVERVIEW_VISUAL_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => addItem(preset)}
            className="chip !py-1.5 !px-3 !normal-case !tracking-normal !font-sans !text-xs"
          >
            <Plus className="w-3 h-3 text-[#9A6B3B]" /> {preset}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#181512]/15 bg-white/70 p-5 text-xs text-[#786F63]">
          {inheritedCount > 0
            ? `Inheriting ${inheritedCount} overview visual${inheritedCount === 1 ? '' : 's'} from the parent project. Add items above to override.`
            : 'No overview visuals added yet. Click a quick heading above (like Floor Plan or Satellite Image) or "Add Photo Frame".'}
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((item, i) => (
            <li
              key={item.id || `${item.url}-${i}`}
              className="rounded-xl border border-[#181512]/10 bg-white p-3.5 grid sm:grid-cols-[128px_1fr_auto] gap-4 items-start"
            >
              <div className="relative aspect-[4/3] w-full sm:w-[128px] rounded-lg overflow-hidden border border-[#181512]/10 bg-[#FAF7F2] shrink-0">
                {item.url.trim() ? (
                  <Thumb url={item.url} alt={item.title || `Overview visual ${i + 1}`} contain />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-[#8C8275]">
                    <ImageIcon className="w-5 h-5 opacity-50" />
                  </div>
                )}
              </div>

              <div className="space-y-2.5 min-w-0">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <TextInput
                    className="!py-2 !text-xs"
                    placeholder="Heading / Title (e.g. Floor Plan, Satellite Image)"
                    value={item.title}
                    onChange={(title) => updateAt(i, { title })}
                    aria-label="Visual heading"
                    maxLength={80}
                  />
                  <TextInput
                    className="!py-2 !text-xs"
                    placeholder="Caption (optional)"
                    value={item.caption || ''}
                    onChange={(caption) => updateAt(i, { caption: caption || undefined })}
                    aria-label="Visual caption"
                    maxLength={160}
                  />
                </div>
                <TextInput
                  className="!py-2 !text-xs"
                  placeholder="Photo URL (https://… or /listings/…)"
                  value={item.url}
                  onChange={(url) => updateAt(i, { url })}
                  aria-label="Visual photo URL"
                />
              </div>

              <div className="flex sm:flex-col items-center justify-end gap-1">
                <button
                  type="button"
                  className="p-1.5 text-[#786F63] hover:text-[#181512] disabled:opacity-25 cursor-pointer"
                  disabled={i === 0}
                  onClick={() => onChange(move(list, i, -1))}
                  aria-label="Move visual up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="p-1.5 text-[#786F63] hover:text-[#181512] disabled:opacity-25 cursor-pointer"
                  disabled={i === list.length - 1}
                  onClick={() => onChange(move(list, i, 1))}
                  aria-label="Move visual down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="p-1.5 text-[#786F63] hover:text-red-600 cursor-pointer"
                  onClick={() => onChange(list.filter((_, j) => j !== i))}
                  aria-label="Remove visual"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
