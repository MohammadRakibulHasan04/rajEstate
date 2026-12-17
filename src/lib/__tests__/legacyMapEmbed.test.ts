import { describe, expect, it } from 'vitest';
import {
  buildExternalDirectionsUrl,
  buildLegacyPinEmbedUrl,
  buildLegacyRouteEmbedUrl,
  computeLegacyRouteZoom,
  isGoogleMyMapsUrl,
  isSafeLegacyMapInput,
  isShortGoogleMapsUrl,
  normalizeLegacyEmbedUrl,
  parseGoogleMapInput,
  parseGoogleMyMapsEmbedUrl,
  resolveLegacyPropertyFrom,
  resolveNearbyDestination,
  summarizeParsedPoint,
} from '../legacyMapEmbed';
import { emptyListing } from '../../types/listing';
import { sanitizeListing } from '../listings';
import { sectionHasContent } from '../sections';
import { withParent } from '../hierarchy';
import { prepareDuplicateListing } from '../listingCopy';

describe('legacyMapEmbed parser & URL builder', () => {
  it('builds the legacy route iframe URL with a route-fitting default zoom for plain place names', () => {
    const url = buildLegacyRouteEmbedUrl('Rajshahi Railway Station', 'Shaheb Bazar, Rajshahi');
    expect(url).toBe(
      'https://maps.google.com/maps?saddr=Rajshahi+Railway+Station&daddr=Shaheb+Bazar%2C+Rajshahi&z=13&output=embed'
    );
  });

  it('supports driving, walking, satellite, and full-route auto-zoom query params in route embeds', () => {
    const walkUrl = buildLegacyRouteEmbedUrl('24.3792, 88.6228', '24.3806, 88.6214', {
      mode: 'walk',
      mapType: 'k',
    });
    expect(walkUrl).toBe(
      'https://maps.google.com/maps?saddr=24.3792%2C88.6228&daddr=24.3806%2C88.6214&dirflg=w&t=k&z=16&output=embed'
    );

    const driveUrl = buildLegacyRouteEmbedUrl('24.3792, 88.6228', '24.3759, 88.6097', {
      mode: 'drive',
    });
    expect(driveUrl).toBe(
      'https://maps.google.com/maps?saddr=24.3792%2C88.6228&daddr=24.3759%2C88.6097&dirflg=d&z=14&output=embed'
    );
  });

  it('scales default zoom smoothly by route distance and viewport size so the entire route stays visible', () => {
    const shortZoom = computeLegacyRouteZoom({ lat: 24.3792, lng: 88.6228 }, { lat: 24.3806, lng: 88.6214 });
    const medZoom = computeLegacyRouteZoom({ lat: 24.3792, lng: 88.6228 }, { lat: 24.3759, lng: 88.6097 });
    const longZoom = computeLegacyRouteZoom({ lat: 24.3792, lng: 88.6228 }, { lat: 24.3636, lng: 88.5872 });
    const farZoom = computeLegacyRouteZoom({ lat: 24.3792, lng: 88.6228 }, { lat: 24.442, lng: 88.616 });

    expect(shortZoom).toBeGreaterThan(medZoom);
    expect(medZoom).toBeGreaterThanOrEqual(longZoom);
    expect(longZoom).toBeGreaterThan(farZoom);

    // Compact mobile viewport zooms out to keep the full route visible
    const desktopZoom = computeLegacyRouteZoom(
      { lat: 24.3792, lng: 88.6228 },
      { lat: 24.3759, lng: 88.6097 },
      { viewport: { width: 760, height: 580 } }
    );
    const mobileZoom = computeLegacyRouteZoom(
      { lat: 24.3792, lng: 88.6228 },
      { lat: 24.3759, lng: 88.6097 },
      { viewport: { width: 360, height: 460 } }
    );
    expect(mobileZoom).toBeLessThanOrEqual(desktopZoom);

    // Plain-text nearby place fallback scales by travel time and mode
    const shortWalkZ = computeLegacyRouteZoom(undefined, undefined, { estimatedMinutes: 3, mode: 'walk' });
    const longDriveZ = computeLegacyRouteZoom(undefined, undefined, { estimatedMinutes: 12, mode: 'drive' });
    expect(shortWalkZ).toBeGreaterThan(longDriveZ);
  });

  it('extracts pinpoint !8m2!3d...!4d... coordinates and label from Google Maps place URLs', () => {
    const placeUrl =
      'https://www.google.com/maps/place/Rajshahi+Railway+Station/@24.3758963,88.6071199,17z/data=!3m1!4b1!4m6!3m5!1s0x39fbef1b027b8633:0x9c8b41e530db55e6!8m2!3d24.3758914!4d88.6096948!16s%2Fm%2F0g9w9r5';
    const parsed = parseGoogleMapInput(placeUrl);
    expect(parsed).not.toBeNull();
    expect(parsed!.coords?.lat).toBeCloseTo(24.3758914, 6);
    expect(parsed!.coords?.lng).toBeCloseTo(88.6096948, 6);
    expect(parsed!.query).toBe('24.375891,88.609695');
    expect(parsed!.label).toBe('Rajshahi Railway Station');
    expect(summarizeParsedPoint(parsed)).toContain('Rajshahi Railway Station');
  });

  it('extracts coordinates and label from pasted Google Maps <iframe src="...embed?pb=..."> HTML', () => {
    const snippet =
      '<iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3634.3!2d88.6096948!3d24.3758914!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39fbef1b027b8633%3A0x9c8b41e530db55e6!2sRajshahi%20Railway%20Station!5e0" width="600" height="450"></iframe>';
    const parsed = parseGoogleMapInput(snippet);
    expect(parsed).not.toBeNull();
    expect(parsed!.coords?.lat).toBeCloseTo(24.3758914, 6);
    expect(parsed!.coords?.lng).toBeCloseTo(88.6096948, 6);
    expect(parsed!.label).toBe('Rajshahi Railway Station');
  });

  it('extracts both From and To endpoints from Google Maps directions URLs', () => {
    const dirPath =
      'https://www.google.com/maps/dir/Rajshahi+Railway+Station/Shaheb+Bazar,+Rajshahi/@24.3712,88.6050,15z';
    const parsedDir = parseGoogleMapInput(dirPath);
    expect(parsedDir?.routeEndpoints).toEqual({
      from: 'Rajshahi Railway Station',
      to: 'Shaheb Bazar, Rajshahi',
    });

    const legacyDir =
      'https://maps.google.com/maps?saddr=Rajshahi+Railway+Station&daddr=Shaheb+Bazar,+Rajshahi&output=embed';
    const parsedLegacy = parseGoogleMapInput(legacyDir);
    expect(parsedLegacy?.routeEndpoints).toEqual({
      from: 'Rajshahi Railway Station',
      to: 'Shaheb Bazar, Rajshahi',
    });
  });

  it('parses DMS coordinates and raw decimal coordinates', () => {
    const dms = parseGoogleMapInput(`24°22'45.1"N 88°37'22.1"E`);
    expect(dms?.coords?.lat).toBeCloseTo(24.379194, 4);
    expect(dms?.coords?.lng).toBeCloseTo(88.622806, 4);

    const dec = parseGoogleMapInput('24.3792, 88.6228');
    expect(dec?.query).toBe('24.3792,88.6228');
  });

  it('flags shortened Google Maps links (maps.app.goo.gl / goo.gl) cleanly', () => {
    expect(isShortGoogleMapsUrl('https://maps.app.goo.gl/abc123XYZ')).toBe(true);
    expect(isShortGoogleMapsUrl('Shaheb Bazar https://goo.gl/maps/xyz789')).toBe(true);
    expect(isShortGoogleMapsUrl('https://www.google.com/maps/place/Rajshahi/@24.37,88.60,15z')).toBe(false);

    const parsed = parseGoogleMapInput('https://maps.app.goo.gl/abc123XYZ');
    expect(parsed?.isShortLink).toBe(true);
    expect(parsed?.shortUrl).toBe('https://maps.app.goo.gl/abc123XYZ');
    expect(buildLegacyRouteEmbedUrl('https://maps.app.goo.gl/abc123XYZ', 'Shaheb Bazar')).toBeNull();
  });

  it('rejects unsafe schemes', () => {
    expect(isSafeLegacyMapInput('javascript:alert(1)')).toBe(false);
    expect(isSafeLegacyMapInput('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(parseGoogleMapInput('javascript:alert(1)')).toBeNull();
    expect(isSafeLegacyMapInput('Shaheb Bazar, Rajshahi')).toBe(true);
  });

  it('normalizes legacy embed URLs and converts regular Google Maps URLs into embeddable URLs', () => {
    const existingEmbed = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3634!2d88.60!3d24.37';
    expect(normalizeLegacyEmbedUrl(existingEmbed)).toBe(existingEmbed);

    const shareUrl = 'https://www.google.com/maps/place/Padma+R%2FA/@24.3792,88.6228,17z/data=!8m2!3d24.3792!4d88.6228';
    expect(normalizeLegacyEmbedUrl(shareUrl)).toBe(
      'https://maps.google.com/maps?q=24.3792%2C88.6228&output=embed'
    );

    const pinUrl = buildLegacyPinEmbedUrl('24.3792, 88.6228', { mapType: 'k' });
    expect(pinUrl).toBe('https://maps.google.com/maps?q=24.3792%2C88.6228&t=k&output=embed');
  });

  it('supports Google My Maps embed iframes, embed URLs, and viewer/edit share links', () => {
    const iframeSnippet =
      '<iframe src="https://www.google.com/maps/d/embed?mid=13k0J4QqKszevZlnJfS3z1HTqtzH7_Y8&ehbc=2E312F" width="640" height="480"></iframe>';
    expect(isGoogleMyMapsUrl(iframeSnippet)).toBe(true);
    expect(parseGoogleMyMapsEmbedUrl(iframeSnippet)).toBe(
      'https://www.google.com/maps/d/embed?mid=13k0J4QqKszevZlnJfS3z1HTqtzH7_Y8&ehbc=2E312F'
    );
    expect(normalizeLegacyEmbedUrl(iframeSnippet)).toBe(
      'https://www.google.com/maps/d/embed?mid=13k0J4QqKszevZlnJfS3z1HTqtzH7_Y8&ehbc=2E312F'
    );

    const viewerUrl =
      'https://www.google.com/maps/d/u/0/viewer?mid=13k0J4QqKszevZlnJfS3z1HTqtzH7_Y8&usp=sharing';
    expect(parseGoogleMyMapsEmbedUrl(viewerUrl)).toBe(
      'https://www.google.com/maps/d/embed?mid=13k0J4QqKszevZlnJfS3z1HTqtzH7_Y8'
    );
    expect(normalizeLegacyEmbedUrl(viewerUrl)).toBe(
      'https://www.google.com/maps/d/embed?mid=13k0J4QqKszevZlnJfS3z1HTqtzH7_Y8'
    );

    // My Maps URLs should not be misparsed as single From/To coordinates
    expect(parseGoogleMapInput(iframeSnippet)).toBeNull();
  });

  it('builds external directions links and resolves property/nearby endpoints', () => {
    const ext = buildExternalDirectionsUrl('24.3792,88.6228', 'Shaheb Bazar, Rajshahi', 'walk');
    expect(ext).toBe(
      'https://www.google.com/maps/dir/?api=1&origin=24.3792%2C88.6228&destination=Shaheb+Bazar%2C+Rajshahi&travelmode=walking'
    );

    const listing = emptyListing('u1');
    listing.location.area = 'Padma R/A';
    listing.location.city = 'Rajshahi';
    listing.location.mapFrom = 'https://www.google.com/maps/@24.3792,88.6228,17z';
    expect(resolveLegacyPropertyFrom(listing)).toBe('https://www.google.com/maps/@24.3792,88.6228,17z');

    expect(
      resolveNearbyDestination({ name: 'Shaheb Bazar', type: 'market', minutes: 6, mode: 'drive' }, 'Rajshahi')
    ).toBe('Shaheb Bazar, Rajshahi');

    expect(
      resolveNearbyDestination(
        {
          name: 'Shaheb Bazar',
          type: 'market',
          minutes: 6,
          mode: 'drive',
          mapUrl: 'https://maps.google.com/?q=24.3666,88.6004',
        },
        'Rajshahi'
      )
    ).toBe('https://maps.google.com/?q=24.3666,88.6004');
  });
});

describe('legacy route fields persistence, sync, visibility & duplication', () => {
  it('preserves mapFrom, mapTo, and nearby[].mapUrl through sanitize, sectionHasContent, withParent, and duplicate', () => {
    const project = emptyListing('admin');
    project.id = 'proj-1';
    project.kind = 'project';
    project.title = 'Test Project';
    project.slug = 'test-project';
    project.location = {
      area: 'Padma R/A',
      city: 'Rajshahi',
      address: 'Road 4',
      mapFrom: '  https://maps.google.com/?q=24.3792,88.6228  ',
      mapTo: '  Shaheb Bazar, Rajshahi  ',
    };
    project.nearby = [
      {
        name: '  Rajshahi Railway Station  ',
        type: 'transit',
        minutes: 8,
        mode: 'drive',
        mapUrl: '  https://maps.google.com/?q=24.3759,88.6097  ',
      },
    ];

    const sanitized = sanitizeListing(project);
    expect(sanitized.location.mapFrom).toBe('https://maps.google.com/?q=24.3792,88.6228');
    expect(sanitized.location.mapTo).toBe('Shaheb Bazar, Rajshahi');
    expect(sanitized.nearby[0].mapUrl).toBe('https://maps.google.com/?q=24.3759,88.6097');

    // Section visibility should count mapFrom/mapTo even without nearby or mapEmbedUrl
    const routeOnly = emptyListing('admin');
    routeOnly.location.mapFrom = 'Rajshahi Railway Station';
    routeOnly.location.mapTo = 'Shaheb Bazar, Rajshahi';
    expect(sectionHasContent(routeOnly, { id: 'location', type: 'location', enabled: true })).toBe(true);

    // Linked unit inherits mapFrom, mapTo, and nearby[].mapUrl when location sync is on
    const child = emptyListing('admin');
    child.id = 'unit-1';
    child.kind = 'single';
    child.parent = { id: project.id };
    const resolved = withParent(child, sanitized);
    expect(resolved.location.mapFrom).toBe('https://maps.google.com/?q=24.3792,88.6228');
    expect(resolved.location.mapTo).toBe('Shaheb Bazar, Rajshahi');
    expect(resolved.nearby[0].mapUrl).toBe('https://maps.google.com/?q=24.3759,88.6097');

    // Duplicating preserves mapFrom, mapTo, and nearby[].mapUrl
    const dup = prepareDuplicateListing(sanitized, { uid: 'admin', slug: 'test-project-copy' });
    expect(dup.listing.location.mapFrom).toBe('https://maps.google.com/?q=24.3792,88.6228');
    expect(dup.listing.location.mapTo).toBe('Shaheb Bazar, Rajshahi');
    expect(dup.listing.nearby[0].mapUrl).toBe('https://maps.google.com/?q=24.3759,88.6097');
  });
});
