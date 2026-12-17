/* ------------------------------------------------------------------
   LISTING COMPLETENESS
   A checklist that tells editors what is still missing. Optional
   sections only count when they are switched on.
------------------------------------------------------------------- */
import { Listing } from '../types/listing';
import { effectivePrice } from './significance';
import { isSectionEnabled } from './sections';
import { listingOverviewVisuals } from './media';

export interface ScoreTip {
  label: string;
  done: boolean;
  weight: number;
  /** Editor section id to jump to. */
  target: string;
}

export function scoreListing(l: Listing): { score: number; tips: ScoreTip[] } {
  const price = effectivePrice(l);
  const isLand = l.category === 'land';
  const specsDone =
    l.kind === 'project'
      ? l.units.length > 0
      : isLand
        ? !!(l.core.landKatha || l.core.sizeSqft)
        : !!(l.core.sizeSqft && l.core.beds && l.core.baths);

  const hasTitle = l.titleMode === 'price' ? price.amount > 0 || !!l.title.trim() : !!l.title.trim();

  const tips: ScoreTip[] = [
    {
      label: 'Title and description (120+ characters)',
      done: hasTitle && l.summary.trim().length >= 120,
      weight: 14,
      target: !hasTitle ? 'header-title' : 'overview-description',
    },
    { label: 'Area and full address', done: !!l.location.area.trim() && !!l.location.address.trim(), weight: 10, target: 'location' },
    {
      label: l.kind === 'project' ? 'Unit inventory added' : isLand ? 'Land size' : 'Size, bedrooms and bathrooms',
      done: specsDone,
      weight: 12,
      target: l.kind === 'project' ? 'units' : 'specs',
    },
    { label: 'Price set', done: price.amount > 0, weight: 8, target: 'header-title' },
    { label: 'Cover photo', done: !!l.media.hero.url.trim(), weight: 12, target: 'media' },
    { label: 'At least 5 gallery photos', done: l.media.gallery.length >= 5, weight: 10, target: 'media' },
    { label: 'Owner linked', done: !!l.ownerId?.trim(), weight: 6, target: 'owner' },
    { label: 'Contact person and phone', done: !!l.contact.name?.trim() && !!l.contact.phone.trim(), weight: 14, target: 'contact' },
  ];

  tips.push({
    label: 'Overview visuals added',
    done: listingOverviewVisuals(l).length > 0 || l.units.some((u) => !!u.floorPlanUrl),
    weight: 7,
    target: 'overview-visuals',
  });
  if (isSectionEnabled(l, 'amenities')) {
    tips.push({ label: '3+ amenities', done: l.amenities.filter((a) => a.label.trim()).length >= 3, weight: 7, target: 'section-amenities' });
  }
  if (isSectionEnabled(l, 'location')) {
    tips.push({
      label: 'Map pin or 3+ nearby places',
      done:
        l.nearby.length >= 3 ||
        Boolean(l.location.mapFrom?.trim()) ||
        Boolean(l.location.geo && Number.isFinite(l.location.geo.lat)),
      weight: 6,
      target: 'section-location',
    });
  }
  if (isSectionEnabled(l, 'legal')) {
    tips.push({
      label: 'Developer and RAJUK approval',
      done: !!l.trust.developer.trim() && !!l.trust.rajukApproval?.trim(),
      weight: 6,
      target: 'section-legal',
    });
  }
  if (isSectionEnabled(l, 'verification')) {
    tips.push({
      label: 'Verification checks added',
      done: (l.verification ?? []).some((v) => v.label.trim() && v.checked),
      weight: 6,
      target: 'section-verification',
    });
  }

  const total = tips.reduce((s, t) => s + t.weight, 0);
  const earned = tips.reduce((s, t) => s + (t.done ? t.weight : 0), 0);
  return { score: total ? Math.round((earned / total) * 100) : 0, tips };
}
