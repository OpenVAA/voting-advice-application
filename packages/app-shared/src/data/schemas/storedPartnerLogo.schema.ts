import { z } from 'zod';
import { isWebUrl } from '../../settings/cssSafe.schema';

/**
 * The most partner logos a project's customization may hold.
 */
export const PARTNER_LOGOS_MAX = 12;

/**
 * A partner logo's replacement image for one locale: a light storage path and an optional dark one.
 */
export const StoredPartnerLogoImageSchema = z.strictObject({
  /** The storage path of the light image, relative to the `public-assets` bucket. */
  path: z.string(),
  /** The storage path of the dark-scheme variant. */
  pathDark: z.string().optional()
});

/**
 * The stored shape of one partner logo of the Voter App front page.
 *
 * ## Stored, not application
 *
 * The images are storage **paths** relative to the `public-assets` bucket, with optional replacements per locale (a co-funding mark that differs by language, for example) and the alt text as a locale object. The Supabase adapter resolves one `{ url, urlDark, alt, href }` per entry for the request's locale.
 *
 * ## Strict at both levels
 *
 * The entry and each `byLocale` image carry their own strict setting, because strictness does not descend; `storedPartnerLogo.schema.test.ts` holds a rejection case for each.
 *
 * The `id` is a UUID that gives the editor a stable handle on an entry while the list is reordered. The `href` must be an `http:` or `https:` URL, so a stored link can never run script.
 */
export const StoredPartnerLogoSchema = z.strictObject({
  /** A stable identifier of the entry. */
  id: z.uuid(),
  /** The storage path of the light image. */
  path: z.string(),
  /** The storage path of the dark-scheme variant. */
  pathDark: z.string().optional(),
  /** Replacement images keyed by locale. */
  byLocale: z.record(z.string(), StoredPartnerLogoImageSchema).optional(),
  /** The alt text per locale. */
  alt: z.record(z.string(), z.string()).optional(),
  /** The page the logo links to, an `http:` or `https:` URL. */
  href: z.string().refine(isWebUrl, 'Expected an http or https URL').optional()
});

/**
 * The stored shape of one partner logo.
 */
export type StoredPartnerLogo = z.infer<typeof StoredPartnerLogoSchema>;

/**
 * The ordered list of partner logos: at most {@link PARTNER_LOGOS_MAX} entries, each `id` used once. A repeated id is reported at the later entry.
 */
export const StoredPartnerLogosSchema = z
  .array(StoredPartnerLogoSchema)
  .max(PARTNER_LOGOS_MAX)
  .superRefine((logos, context) => {
    const seen = new Set<string>();
    logos.forEach(({ id }, index) => {
      if (seen.has(id))
        context.addIssue({ code: 'custom', message: `Duplicate partner logo id ${id}`, path: [index, 'id'] });
      seen.add(id);
    });
  });
