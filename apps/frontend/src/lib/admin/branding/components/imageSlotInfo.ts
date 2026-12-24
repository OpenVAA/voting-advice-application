/**
 * What the branding editor tells about each image slot and page hero slot in the browser: its names, the file types it accepts and its size limits; and the same of the partner logos and the font files. The server checks the files against its own rules regardless.
 */

import type { TranslationKey } from '#types/generated/translationKey.ts';
import type { ImageSlot, PageHeroSlot } from '../brandingGroups';

/**
 * An image slot or a page hero slot of the editor.
 */
export type AnyImageSlot = ImageSlot | PageHeroSlot;

/**
 * A size limit: an amount and its unit.
 */
export type SizeLimit = { amount: number; unit: 'kilobyte' | 'megabyte' };

/**
 * What one slot accepts: whether SVG is among the types, and the size limits of raster and SVG files.
 */
export type ImageSlotLimits = { svg: false; raster: SizeLimit } | { svg: true; raster: SizeLimit; svgLimit: SizeLimit };

/**
 * The file types and size limits of each slot, as the editor states them; they mirror the server's rules.
 */
export const IMAGE_SLOT_LIMITS: Readonly<Record<AnyImageSlot, ImageSlotLimits>> = {
  publisherLogo: {
    svg: true,
    raster: { amount: 2, unit: 'megabyte' },
    svgLimit: { amount: 256, unit: 'kilobyte' }
  },
  favicon: { svg: true, raster: { amount: 512, unit: 'kilobyte' }, svgLimit: { amount: 64, unit: 'kilobyte' } },
  poster: { svg: false, raster: { amount: 5, unit: 'megabyte' } },
  contestantPoster: { svg: false, raster: { amount: 5, unit: 'megabyte' } },
  adminPoster: { svg: false, raster: { amount: 5, unit: 'megabyte' } },
  shareImage: { svg: false, raster: { amount: 2, unit: 'megabyte' } },
  aboutHero: { svg: false, raster: { amount: 5, unit: 'megabyte' } },
  infoHero: { svg: false, raster: { amount: 5, unit: 'megabyte' } },
  privacyHero: { svg: false, raster: { amount: 5, unit: 'megabyte' } },
  introHero: { svg: false, raster: { amount: 5, unit: 'megabyte' } },
  resultsHero: { svg: false, raster: { amount: 5, unit: 'megabyte' } }
};

const RASTER_TYPES = [
  { mime: 'image/png', name: 'PNG' },
  { mime: 'image/jpeg', name: 'JPEG' },
  { mime: 'image/webp', name: 'WebP' }
] as const;

const SVG_TYPE = { mime: 'image/svg+xml', name: 'SVG' } as const;

/** The raster types of the slots that do not take every one: the share image takes the two link previews show. */
const SLOT_RASTER_TYPES: Readonly<Partial<Record<AnyImageSlot, ReadonlyArray<(typeof RASTER_TYPES)[number]>>>> = {
  shareImage: RASTER_TYPES.filter(({ name }) => name !== 'WebP')
};

/**
 * The name and the info line of each slot.
 */
export const SLOT_LABELS: Readonly<Record<AnyImageSlot, { name: TranslationKey; info: TranslationKey }>> = {
  publisherLogo: { name: 'adminApp.branding.images.slots.logo', info: 'adminApp.branding.images.slots.logoInfo' },
  favicon: { name: 'adminApp.branding.images.slots.favicon', info: 'adminApp.branding.images.slots.faviconInfo' },
  poster: { name: 'adminApp.branding.images.slots.poster', info: 'adminApp.branding.images.slots.posterInfo' },
  contestantPoster: {
    name: 'adminApp.branding.images.slots.contestantPoster',
    info: 'adminApp.branding.images.slots.contestantPosterInfo'
  },
  adminPoster: {
    name: 'adminApp.branding.images.slots.adminPoster',
    info: 'adminApp.branding.images.slots.adminPosterInfo'
  },
  shareImage: {
    name: 'adminApp.branding.images.slots.shareImage',
    info: 'adminApp.branding.images.slots.shareImageInfo'
  },
  aboutHero: { name: 'adminApp.branding.pages.slots.aboutHero', info: 'adminApp.branding.pages.slots.aboutHeroInfo' },
  infoHero: { name: 'adminApp.branding.pages.slots.infoHero', info: 'adminApp.branding.pages.slots.infoHeroInfo' },
  privacyHero: {
    name: 'adminApp.branding.pages.slots.privacyHero',
    info: 'adminApp.branding.pages.slots.privacyHeroInfo'
  },
  introHero: { name: 'adminApp.branding.pages.slots.introHero', info: 'adminApp.branding.pages.slots.introHeroInfo' },
  resultsHero: {
    name: 'adminApp.branding.pages.slots.resultsHero',
    info: 'adminApp.branding.pages.slots.resultsHeroInfo'
  }
};

/**
 * The file types a slot accepts.
 * @param slot - The image slot or page hero slot.
 * @returns The `accept` attribute of its file inputs and the types' names.
 */
export function imageTypes(slot: AnyImageSlot): { accept: string; names: Array<string> } {
  const raster = SLOT_RASTER_TYPES[slot] ?? RASTER_TYPES;
  const types = IMAGE_SLOT_LIMITS[slot].svg ? [...raster, SVG_TYPE] : [...raster];
  return { accept: types.map(({ mime }) => mime).join(','), names: types.map(({ name }) => name) };
}

/**
 * The names of the file types a slot accepts as one phrase of the locale, e.g. "PNG, JPEG or WebP".
 * @param slot - The image slot or page hero slot.
 * @param locale - The locale to join the names in.
 */
export function imageTypesText(slot: AnyImageSlot, locale: string): string {
  return new Intl.ListFormat(locale, { type: 'disjunction' }).format(imageTypes(slot).names);
}

/**
 * The size limits of a slot as the info line of its file inputs says them.
 * @param slot - The image slot or page hero slot.
 * @param locale - The locale the sizes are formatted in.
 * @param t - The translation function.
 */
export function imageSizeText(
  slot: AnyImageSlot,
  locale: string,
  t: (key: TranslationKey, params?: Record<string, unknown>) => string
): string {
  const rule = IMAGE_SLOT_LIMITS[slot];
  const size = formatSize(rule.raster, locale);
  return rule.svg
    ? t('adminApp.branding.images.sizeInfoSvg', { size, svgSize: formatSize(rule.svgLimit, locale) })
    : t('adminApp.branding.images.sizeInfo', { size });
}

/**
 * The largest file a slot accepts, formatted in the locale, as a refusal of a too large file names it.
 * @param slot - The image slot or page hero slot.
 * @param locale - The locale the size is formatted in.
 * @param svg - Whether the refused file is an SVG, whose limit is lower where the slot takes one.
 */
export function imageMaxSizeText(slot: AnyImageSlot, locale: string, svg: boolean): string {
  const rule = IMAGE_SLOT_LIMITS[slot];
  return formatSize(svg && rule.svg ? rule.svgLimit : rule.raster, locale);
}

/**
 * A size formatted in the locale, e.g. "2 MB".
 * @param limit - The amount and its unit.
 * @param locale - The locale.
 */
export function formatSize({ amount, unit }: SizeLimit, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short' }).format(amount);
}

/**
 * The largest file a slot accepts, in bytes: its raster limit, which is never below its SVG limit.
 * @param slot - The image slot or page hero slot.
 * @returns The limit in bytes.
 */
export function imageMaxBytes(slot: AnyImageSlot): number {
  const { amount, unit } = IMAGE_SLOT_LIMITS[slot].raster;
  return amount * (unit === 'megabyte' ? 1024 * 1024 : 1024);
}

/**
 * The file types and size limits of every partner logo file, as the editor states them; they mirror the server's rule.
 */
export const PARTNER_LOGO_LIMITS: Readonly<{ svg: true; raster: SizeLimit; svgLimit: SizeLimit }> = {
  svg: true,
  raster: { amount: 512, unit: 'kilobyte' },
  svgLimit: { amount: 128, unit: 'kilobyte' }
};

/**
 * The file types a partner logo file may be.
 * @returns The `accept` attribute of its file inputs and the types' names.
 */
export function partnerLogoTypes(): { accept: string; names: Array<string> } {
  const types = [...RASTER_TYPES, SVG_TYPE];
  return { accept: types.map(({ mime }) => mime).join(','), names: types.map(({ name }) => name) };
}

/**
 * The names of the file types a partner logo file may be as one phrase of the locale, e.g. "PNG, JPEG, WebP or SVG".
 * @param locale - The locale to join the names in.
 */
export function partnerLogoTypesText(locale: string): string {
  return new Intl.ListFormat(locale, { type: 'disjunction' }).format(partnerLogoTypes().names);
}

/**
 * The largest partner logo file of its kind, formatted in the locale, as a refusal of a too large file names it.
 * @param locale - The locale the size is formatted in.
 * @param svg - Whether the refused file is an SVG, whose limit is lower.
 */
export function partnerLogoMaxSizeText(locale: string, svg: boolean): string {
  return formatSize(svg ? PARTNER_LOGO_LIMITS.svgLimit : PARTNER_LOGO_LIMITS.raster, locale);
}

/**
 * The largest partner logo file, in bytes: the raster limit, which is above the SVG limit.
 */
export const PARTNER_LOGO_MAX_BYTES = PARTNER_LOGO_LIMITS.raster.amount * 1024;

/**
 * The largest font file, as the editor states it; it mirrors the server's rule.
 */
export const FONT_MAX_SIZE: Readonly<SizeLimit> = { amount: 2, unit: 'megabyte' };
