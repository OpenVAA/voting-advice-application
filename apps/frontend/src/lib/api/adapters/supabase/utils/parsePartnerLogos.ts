import { getLocalized } from '@openvaa/app-shared';
import { pickLocaleImage, toPublicAssetUrl } from './storageUrl';
import type { StoredPartnerLogo } from '@openvaa/app-shared';
import type { PartnerLogo } from '#lib/contexts/app/appCustomization.type.ts';

/**
 * Resolve the stored partner logos for one locale, keeping their order.
 *
 * Each entry takes the locale's replacement image when it has one and its default image otherwise ({@link pickLocaleImage}), both as public URLs. The alt is the text of `locale`, falling back to `defaultLocale` and then to any locale holding a text, and is empty when there is none. The link is copied as stored; the stored-customization schema has already refused one that is not an `http:` or `https:` URL.
 * @param stored - The schema-validated stored partner logos, if any.
 * @param supabaseUrl - The Supabase API URL.
 * @param locale - The locale to resolve for.
 * @param defaultLocale - The locale to fall back to for the alt text.
 * @returns The partner logos, or `undefined` when none is stored.
 */
export function parseStoredPartnerLogos(
  stored: ReadonlyArray<StoredPartnerLogo> | undefined,
  supabaseUrl: string,
  locale: string,
  defaultLocale: string
): Array<PartnerLogo> | undefined {
  if (!stored?.length) return undefined;
  return stored.map(({ id, path, pathDark, byLocale, alt, href }) => {
    const image = pickLocaleImage({ path, pathDark, byLocale }, locale);
    const logo: PartnerLogo = {
      id,
      url: toPublicAssetUrl(image.path, supabaseUrl),
      alt: getLocalized(alt, locale, defaultLocale) ?? ''
    };
    if (image.pathDark) logo.urlDark = toPublicAssetUrl(image.pathDark, supabaseUrl);
    if (href) logo.href = href;
    return logo;
  });
}
