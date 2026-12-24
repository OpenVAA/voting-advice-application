/**
 * The load of the Admin App's branding page, over a writer the caller passes: the stored customization summarised for the editor.
 */

import {
  isPlainObject,
  log,
  StoredFontSchema,
  StoredPageHeroSchema,
  StoredPartnerLogosSchema,
  ThemeInputSchema
} from '@openvaa/app-shared';
import {
  BRANDING_GROUPS,
  IMAGE_SLOTS,
  isPosterSlot,
  PAGE_HERO_SLOTS,
  pageOfHeroSlot
} from '#lib/admin/branding/brandingGroups.ts';
import { themeFormValues } from '#lib/admin/branding/themeForm.ts';
import { toPublicAssetUrl } from '#lib/api/adminWriter.ts';
import { issuesOf, LOG_PREFIX, readBranding, storedImageOf } from './brandingSave';
import type { CustomizationValidationIssue, StoredLocalizedImage } from '@openvaa/app-shared';
import type {
  BrandingFontSummary,
  BrandingImageSummary,
  BrandingPageHeroSummary,
  BrandingPartnerLogoSummary
} from '#lib/admin/branding/brandingAction.type.ts';
import type { BrandingGroup, ImageSlot, PageHeroSlot } from '#lib/admin/branding/brandingGroups.ts';
import type { ThemeFormValues } from '#lib/admin/branding/themeForm.ts';
import type { CustomizationWriter } from './brandingSave';

/**
 * The branding page's data.
 *
 * - `mayEdit` false: the caller may not edit the project's settings, and nothing was read
 * - `loadFailed`: the row could not be read
 * - otherwise the row's version, the colour form's values, the font, images, partner logos and page heroes as stored, whether each group holds anything, and every issue of the stored row; a member that does not validate is shown as absent
 */
export type BrandingPageData =
  | { mayEdit: false; loadFailed: false }
  | { mayEdit: true; loadFailed: true }
  | {
      mayEdit: true;
      loadFailed: false;
      version: string | null;
      colors: ThemeFormValues;
      font: BrandingFontSummary | null;
      images: Record<ImageSlot, BrandingImageSummary>;
      partnerLogos: Array<BrandingPartnerLogoSummary>;
      pageHeroes: Record<PageHeroSlot, BrandingPageHeroSummary>;
      customized: Record<BrandingGroup, boolean>;
      invalidMembers: Array<CustomizationValidationIssue>;
    };

/**
 * Load the branding page: ask whether the caller may edit the project's settings, and only then read the row. A permission that cannot be asked is logged and not held.
 * @param options.writer - The request's writer.
 * @param options.supabaseUrl - The Supabase API URL the image URLs are built on.
 * @returns The page's data.
 */
export async function loadBranding({
  writer,
  supabaseUrl
}: {
  writer: CustomizationWriter;
  supabaseUrl: string;
}): Promise<BrandingPageData> {
  const mayEdit = await writer.callerMayOnProject('project.edit_app_settings').catch(() => {
    log.error(`${LOG_PREFIX} The permission check did not complete.`, { call: 'user_can' });
    return false;
  });
  if (!mayEdit) return { mayEdit: false, loadFailed: false };
  const current = await readBranding(writer);
  if (current.type !== 'success') return { mayEdit: true, loadFailed: true };
  const { customization, version } = current;

  const theme = ThemeInputSchema.safeParse(customization.theme);
  const images = Object.fromEntries(
    IMAGE_SLOTS.map((slot) => [slot, imageSummary(slot, customization[slot], supabaseUrl)])
  ) as Record<ImageSlot, BrandingImageSummary>;
  const customized = Object.fromEntries(
    (Object.keys(BRANDING_GROUPS) as Array<BrandingGroup>).map((group) => [
      group,
      BRANDING_GROUPS[group].some((member) => customization[member] !== undefined && customization[member] !== null)
    ])
  ) as Record<BrandingGroup, boolean>;

  return {
    mayEdit: true,
    loadFailed: false,
    version,
    colors: themeFormValues(theme.success ? theme.data : undefined),
    font: fontSummary(customization.font),
    images,
    partnerLogos: partnerLogoSummaries(customization.partnerLogos, supabaseUrl),
    pageHeroes: pageHeroSummaries(customization.pages, supabaseUrl),
    customized,
    invalidMembers: issuesOf(customization)
  };
}

/** The stored font, summarised, or null when none is stored or it does not validate. */
function fontSummary(stored: unknown): BrandingFontSummary | null {
  const parsed = StoredFontSchema.safeParse(stored);
  if (!parsed.success) return null;
  const font = parsed.data;
  return font.source === 'upload'
    ? { source: 'upload', family: font.family, style: font.style, faces: font.faces.length }
    : { source: 'stylesheet', family: font.family, style: font.style, stylesheetUrl: font.stylesheetUrl };
}

/** A slot with no image. */
const EMPTY_IMAGE = { url: null, urlDark: null, byLocale: {}, alt: null } as const satisfies BrandingImageSummary;

/** The public URLs of a stored image's light and dark files. */
function assetUrls(
  { path, pathDark }: { path: string; pathDark?: string },
  supabaseUrl: string
): { url: string; urlDark: string | null } {
  return {
    url: toPublicAssetUrl(path, supabaseUrl),
    urlDark: pathDark ? toPublicAssetUrl(pathDark, supabaseUrl) : null
  };
}

/** The public URLs of each locale's replacement image. */
function localeAssetUrls(
  byLocale: Readonly<Record<string, StoredLocalizedImage>> | undefined,
  supabaseUrl: string
): Record<string, { url: string; urlDark: string | null }> {
  return Object.fromEntries(
    Object.entries(byLocale ?? {}).map(([locale, image]) => [locale, assetUrls(image, supabaseUrl)])
  );
}

/** A stored image slot, summarised; a slot out of shape is shown as empty. */
function imageSummary(slot: ImageSlot, stored: unknown, supabaseUrl: string): BrandingImageSummary {
  const image = storedImageOf(slot, stored);
  if (!image) return EMPTY_IMAGE;
  return {
    ...assetUrls(image, supabaseUrl),
    byLocale: localeAssetUrls(image.byLocale, supabaseUrl),
    alt: isPosterSlot(slot) && typeof image.alt === 'object' ? image.alt : null
  };
}

/** Each content page's stored hero, summarised for its slot; a hero out of shape is shown as absent. */
function pageHeroSummaries(stored: unknown, supabaseUrl: string): Record<PageHeroSlot, BrandingPageHeroSummary> {
  const pages = isPlainObject(stored) ? stored : {};
  return Object.fromEntries(
    PAGE_HERO_SLOTS.map((slot) => {
      const page = pages[pageOfHeroSlot(slot)];
      const hero = StoredPageHeroSchema.safeParse(isPlainObject(page) ? page.hero : undefined);
      if (!hero.success) return [slot, { ...EMPTY_IMAGE, heroType: undefined }];
      if (hero.data.type !== 'image') return [slot, { ...EMPTY_IMAGE, heroType: hero.data.type }];
      const { image } = hero.data;
      return [
        slot,
        {
          ...assetUrls(image, supabaseUrl),
          byLocale: localeAssetUrls(image.byLocale, supabaseUrl),
          alt: image.alt ?? null,
          heroType: 'image'
        }
      ];
    })
  ) as Record<PageHeroSlot, BrandingPageHeroSummary>;
}

/** The stored partner logos, summarised in their order; a list out of shape is shown as empty. */
function partnerLogoSummaries(stored: unknown, supabaseUrl: string): Array<BrandingPartnerLogoSummary> {
  const parsed = StoredPartnerLogosSchema.safeParse(stored ?? []);
  if (!parsed.success) return [];
  return parsed.data.map(({ id, path, pathDark, byLocale, alt, href }) => ({
    id,
    ...assetUrls({ path, pathDark }, supabaseUrl),
    byLocale: localeAssetUrls(byLocale, supabaseUrl),
    alt: alt ?? null,
    href: href ?? null
  }));
}
