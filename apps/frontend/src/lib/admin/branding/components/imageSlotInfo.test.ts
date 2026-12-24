/**
 * The types and limits the editor states for images and font files agree with the rules the server checks uploads against.
 */

import { WOFF2_MAX_BYTES } from '@openvaa/app-shared/fonts';
import { describe, expect, it } from 'vitest';
import { IMAGE_SLOT_RULES, PAGE_HERO_RULE, PARTNER_LOGO_RULES } from '#lib/server/branding/brandingUpload.ts';
import {
  FONT_MAX_SIZE,
  formatSize,
  IMAGE_SLOT_LIMITS,
  imageMaxSizeText,
  imageSizeText,
  imageTypes,
  imageTypesText,
  PARTNER_LOGO_LIMITS,
  PARTNER_LOGO_MAX_BYTES,
  partnerLogoMaxSizeText,
  partnerLogoTypes,
  partnerLogoTypesText,
  SLOT_LABELS
} from './imageSlotInfo';
import en from '../../../../../messages/en/adminApp.branding.json';
import { IMAGE_SLOTS, PAGE_HERO_SLOTS } from '../brandingGroups';

const BYTES = { kilobyte: 1024, megabyte: 1024 * 1024 } as const;
const MIME_OF = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' } as const;

describe('the image slot limits', () => {
  it.each(IMAGE_SLOTS)('%s accepts the types and sizes the server accepts', (slot) => {
    const rules = IMAGE_SLOT_RULES[slot];
    const limits = IMAGE_SLOT_LIMITS[slot];
    expect(imageTypes(slot).accept.split(',').sort()).toEqual(
      Object.keys(rules)
        .map((type) => MIME_OF[type as keyof typeof MIME_OF])
        .sort()
    );
    expect(limits.raster.amount * BYTES[limits.raster.unit]).toBe(rules.png);
    expect(limits.svg ? limits.svgLimit.amount * BYTES[limits.svgLimit.unit] : undefined).toBe(rules.svg);
  });

  it('states the admin poster like the posters and the share image as PNG or JPEG up to 2 MB', () => {
    expect(IMAGE_SLOT_LIMITS.adminPoster).toEqual(IMAGE_SLOT_LIMITS.poster);
    expect(IMAGE_SLOT_LIMITS.shareImage).toEqual({ svg: false, raster: { amount: 2, unit: 'megabyte' } });
    expect(imageTypes('shareImage').accept).toBe('image/png,image/jpeg');
    expect(imageTypesText('shareImage', 'en')).toBe('PNG or JPEG');
    expect(imageTypes('poster').accept).toBe('image/png,image/jpeg,image/webp');
  });

  it('labels the new slots, the share image with its recommended size', () => {
    expect(SLOT_LABELS.adminPoster).toEqual({
      name: 'adminApp.branding.images.slots.adminPoster',
      info: 'adminApp.branding.images.slots.adminPosterInfo'
    });
    expect(SLOT_LABELS.shareImage).toEqual({
      name: 'adminApp.branding.images.slots.shareImage',
      info: 'adminApp.branding.images.slots.shareImageInfo'
    });
    const slots = en['adminApp.branding'].images.slots as Record<string, string>;
    expect(slots.shareImageInfo).toContain('1200 × 630');
  });

  it('joins the type names and formats sizes in the locale', () => {
    expect(imageTypesText('poster', 'en')).toBe('PNG, JPEG, or WebP');
    expect(formatSize({ amount: 5, unit: 'megabyte' }, 'en')).toBe('5 MB');
  });
});

describe('the size a refusal names', () => {
  it('is the SVG limit for an SVG where the slot takes one, else the raster limit', () => {
    expect(imageMaxSizeText('publisherLogo', 'en', true)).toBe('256 kB');
    expect(imageMaxSizeText('publisherLogo', 'en', false)).toBe('2 MB');
    expect(imageMaxSizeText('poster', 'en', true)).toBe('5 MB');
  });
});

describe('the font file limit', () => {
  it('is the size the server accepts', () => {
    expect(FONT_MAX_SIZE.amount * BYTES[FONT_MAX_SIZE.unit]).toBe(WOFF2_MAX_BYTES);
  });
});

describe('the page hero slot limits', () => {
  it.each(PAGE_HERO_SLOTS)('%s accepts the types and sizes the server accepts', (slot) => {
    const limits = IMAGE_SLOT_LIMITS[slot];
    expect(imageTypes(slot).accept.split(',').sort()).toEqual(
      Object.keys(PAGE_HERO_RULE)
        .map((type) => MIME_OF[type as keyof typeof MIME_OF])
        .sort()
    );
    expect(limits).toEqual({ svg: false, raster: { amount: 5, unit: 'megabyte' } });
    expect(limits.raster.amount * BYTES[limits.raster.unit]).toBe(PAGE_HERO_RULE.png);
  });

  it('states PNG, JPEG and WebP up to 5 MB', () => {
    expect(imageTypes('introHero').accept).toBe('image/png,image/jpeg,image/webp');
    expect(imageSizeText('introHero', 'en', (key, params) => `${key}${JSON.stringify(params)}`)).toBe(
      'adminApp.branding.images.sizeInfo{"size":"5 MB"}'
    );
  });

  it('labels each slot under the pages group, with a string in the catalogue', () => {
    expect(SLOT_LABELS.resultsHero).toEqual({
      name: 'adminApp.branding.pages.slots.resultsHero',
      info: 'adminApp.branding.pages.slots.resultsHeroInfo'
    });
    const slots = (en['adminApp.branding'] as unknown as { pages: { slots: Record<string, string> } }).pages.slots;
    for (const slot of PAGE_HERO_SLOTS) {
      expect(slots[slot], slot).toBeTruthy();
      expect(slots[`${slot}Info`], `${slot}Info`).toBeTruthy();
    }
  });
});

describe('the partner logo limits', () => {
  it('accept the types and sizes the server accepts', () => {
    expect(partnerLogoTypes().accept.split(',').sort()).toEqual(
      Object.keys(PARTNER_LOGO_RULES)
        .map((type) => MIME_OF[type as keyof typeof MIME_OF])
        .sort()
    );
    expect(PARTNER_LOGO_LIMITS.raster.amount * BYTES[PARTNER_LOGO_LIMITS.raster.unit]).toBe(PARTNER_LOGO_RULES.png);
    expect(PARTNER_LOGO_LIMITS.svgLimit.amount * BYTES[PARTNER_LOGO_LIMITS.svgLimit.unit]).toBe(PARTNER_LOGO_RULES.svg);
    expect(PARTNER_LOGO_MAX_BYTES).toBe(PARTNER_LOGO_RULES.png);
  });

  it('are stated in the locale', () => {
    expect(partnerLogoTypesText('en')).toBe('PNG, JPEG, WebP, or SVG');
    expect(partnerLogoMaxSizeText('en', false)).toBe('512 kB');
    expect(partnerLogoMaxSizeText('en', true)).toBe('128 kB');
  });
});
