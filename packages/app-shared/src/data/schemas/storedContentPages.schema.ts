import { z } from 'zod';
import { StoredLocalizedPosterSchema } from './storedImage.schema';
import { StoredVideoFieldSchema } from './storedVideo.schema';

/**
 * The Voter App pages whose hero a project sets in `customization.pages`.
 */
export const CONTENT_PAGES = ['about', 'info', 'privacy', 'intro', 'results'] as const;

/**
 * One of {@link CONTENT_PAGES}.
 */
export type ContentPage = (typeof CONTENT_PAGES)[number];

/**
 * The stored hero of a content page: exactly one of an emoji, an image, a video or none.
 *
 * - `emoji` shows the page's emoji from its translation key, as an absent hero does.
 * - `image` is a poster with per-locale replacement images and a localized alt.
 * - `video` plays in the layout's video player with its captions and transcript. On the results page it keeps playing across the results' own tab and drawer navigations.
 * - `none` shows no hero.
 *
 * Each variant is strict, because strictness does not descend into union members.
 */
export const StoredPageHeroSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('emoji') }),
  z.strictObject({
    type: z.literal('image'),
    /** The hero image. */
    image: StoredLocalizedPosterSchema
  }),
  z.strictObject({
    type: z.literal('video'),
    /** The hero video in its stored form, resolved per locale by the player. */
    video: StoredVideoFieldSchema
  }),
  z.strictObject({ type: z.literal('none') })
]);

/**
 * The stored hero of a content page.
 */
export type StoredPageHero = z.infer<typeof StoredPageHeroSchema>;

/**
 * The stored settings of one content page.
 */
export const StoredContentPageSchema = z.strictObject({
  /** The page's hero. Absent shows the page's emoji. */
  hero: StoredPageHeroSchema.optional()
});

/**
 * The stored settings of one content page.
 */
export type StoredContentPage = z.infer<typeof StoredContentPageSchema>;

/**
 * The stored shape of `customization.pages`: the hero of each content page.
 *
 * ## Stored, not application
 *
 * Image heroes hold storage **paths** with per-locale replacements, which the Supabase adapter resolves to URLs for the request's locale; a video stays in its stored form and the player resolves it per locale. The texts of the pages are not here: they stay on their translation keys and are set through `translationOverrides`.
 *
 * ## Strict at every level
 *
 * The pages object, each page, each hero variant and each `byLocale` image carry their own strict setting; `storedContentPages.schema.test.ts` holds a rejection case for each.
 */
export const StoredContentPagesSchema = z.strictObject({
  /** The About page. */
  about: StoredContentPageSchema.optional(),
  /** The election information page. */
  info: StoredContentPageSchema.optional(),
  /** The privacy page. */
  privacy: StoredContentPageSchema.optional(),
  /** The intro page. */
  intro: StoredContentPageSchema.optional(),
  /** The results page. */
  results: StoredContentPageSchema.optional()
});

/**
 * The stored shape of `customization.pages`.
 */
export type StoredContentPages = z.infer<typeof StoredContentPagesSchema>;
