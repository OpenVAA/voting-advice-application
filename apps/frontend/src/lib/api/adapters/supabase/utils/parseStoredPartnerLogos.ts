import { getLocalized, pickLocaleImage } from '@openvaa/app-shared';
import { toPublicAssetUrl } from './storageUrl';
import type { StoredPartnerLogo } from '@openvaa/app-shared';
import type { PartnerLogo } from '#lib/contexts/app/appCustomization.type.ts';
import type { StoredAssetContext } from './storageUrl';

/**
 * Resolve the stored partner logos for one locale, keeping their order.
 *
 * Each entry takes the locale's replacement image when it has one and its default image otherwise ({@link pickLocaleImage}), both as public URLs. The alt is the text of `locale`, falling back to `defaultLocale` and then to any of `locales` holding a text, and is empty when there is none. The link is copied as stored; the stored-customization schema has already refused one that is not an `http:` or `https:` URL.
 * @param stored - The schema-validated stored partner logos, if any.
 * @param context - The API URL and the locales to resolve with.
 * @returns The partner logos, or `undefined` when none is stored.
 */
export function parseStoredPartnerLogos(
  stored: ReadonlyArray<StoredPartnerLogo> | undefined,
  { supabaseUrl, ...localeOptions }: StoredAssetContext
): Array<PartnerLogo> | undefined {
  if (!stored?.length) return undefined;
  return stored.map((entry) => {
    const { id, alt, href } = entry;
    const image = pickLocaleImage(entry, localeOptions.locale);
    const logo: PartnerLogo = {
      id,
      url: toPublicAssetUrl(image.path, supabaseUrl),
      alt: getLocalized(alt, localeOptions) ?? ''
    };
    if (image.pathDark) logo.urlDark = toPublicAssetUrl(image.pathDark, supabaseUrl);
    if (href) logo.href = href;
    return logo;
  });
}
