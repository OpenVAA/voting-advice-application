/**
 * The groups of the Admin App's branding editor and the stored customization members each one saves: the colours, the font, the six image slots, the five page hero slots and the partner logo list.
 */

import { CONTENT_PAGES } from '@openvaa/app-shared';
import type { ContentPage, CustomizationValidationIssue, StoredCustomization } from '@openvaa/app-shared';

/**
 * The customization members each branding group saves. A group's save replaces exactly these members and keeps every other.
 */
export const BRANDING_GROUPS = {
  colors: ['theme'],
  font: ['font'],
  images: ['publisherLogo', 'favicon', 'poster', 'contestantPoster', 'adminPoster', 'shareImage'],
  partnerLogos: ['partnerLogos'],
  pages: ['pages']
} as const satisfies Record<string, ReadonlyArray<keyof StoredCustomization>>;

/**
 * A group of the branding editor.
 */
export type BrandingGroup = keyof typeof BRANDING_GROUPS;

/**
 * The image members of the customization, one image slot of the editor each.
 */
export const IMAGE_SLOTS = BRANDING_GROUPS.images;

/**
 * An image slot of the editor, see {@link IMAGE_SLOTS}.
 */
export type ImageSlot = (typeof IMAGE_SLOTS)[number];

/**
 * The poster-shaped image slots, whose alt text is stored by locale.
 */
export const POSTER_SLOTS = [
  'poster',
  'contestantPoster',
  'adminPoster',
  'shareImage'
] as const satisfies ReadonlyArray<ImageSlot>;

/**
 * A content page's hero image slot, see {@link PAGE_HERO_SLOTS}.
 */
export type PageHeroSlot = `${ContentPage}Hero`;

/**
 * The hero image slots of the content pages, one per page, in the order of `CONTENT_PAGES`. Each saves `customization.pages.<page>.hero`.
 */
export const PAGE_HERO_SLOTS: ReadonlyArray<PageHeroSlot> = CONTENT_PAGES.map((page) => `${page}Hero` as const);

/**
 * The content page a hero image slot belongs to.
 * @param slot - The slot, e.g. `resultsHero`.
 * @returns The page, e.g. `results`.
 */
export function pageOfHeroSlot(slot: PageHeroSlot): ContentPage {
  return slot.slice(0, -'Hero'.length) as ContentPage;
}

/**
 * The file inputs of the font form: the regular and bold faces and their italics.
 */
export const FONT_SLOTS = ['regular', 'bold', 'italic', 'boldItalic'] as const;

/**
 * A file input of the font form, see {@link FONT_SLOTS}.
 */
export type FontSlot = (typeof FONT_SLOTS)[number];

/**
 * Whether a value names an image slot.
 * @param value - Any value, e.g. a posted form field.
 */
export function isImageSlot(value: unknown): value is ImageSlot {
  return typeof value === 'string' && (IMAGE_SLOTS as ReadonlyArray<string>).includes(value);
}

/**
 * Whether a slot is one of the {@link POSTER_SLOTS}.
 * @param slot - An image slot or a page hero slot.
 */
export function isPosterSlot(slot: ImageSlot | PageHeroSlot): boolean {
  return (POSTER_SLOTS as ReadonlyArray<string>).includes(slot);
}

/**
 * Whether a slot may hold a replacement image per locale: every image slot but the favicon. A page hero's replacements come from an import, and the editor keeps them.
 * @param slot - An image slot or a page hero slot.
 */
export function isLocalizedSlot(slot: ImageSlot | PageHeroSlot): boolean {
  return isImageSlot(slot) && slot !== 'favicon';
}

/**
 * Whether a value names a content page's hero image slot.
 * @param value - Any value, e.g. a posted form field.
 */
export function isPageHeroSlot(value: unknown): value is PageHeroSlot {
  return typeof value === 'string' && (PAGE_HERO_SLOTS as ReadonlyArray<string>).includes(value);
}

/**
 * The branding group a customization member belongs to.
 * @param member - A top-level member name, e.g. the first segment of an issue path.
 * @returns The group, or `undefined` for a member no branding group saves.
 */
export function groupOfMember(member: string): BrandingGroup | undefined {
  return (Object.keys(BRANDING_GROUPS) as Array<BrandingGroup>).find((group) =>
    (BRANDING_GROUPS[group] as ReadonlyArray<string>).includes(member)
  );
}

/**
 * The validation issues a group's save does not replace: those whose member lies outside the group. An issue at `(root)` lies outside every group. While any remains, saving the group would still write an invalid customization.
 * @param issues - The issues of the stored customization.
 * @param group - The group being saved.
 * @returns The issues outside the group, in their order.
 */
export function issuesOutsideGroup(
  issues: ReadonlyArray<CustomizationValidationIssue>,
  group: BrandingGroup
): Array<CustomizationValidationIssue> {
  return issues.filter(({ path }) => groupOfMember(path.split('.')[0]) !== group);
}
