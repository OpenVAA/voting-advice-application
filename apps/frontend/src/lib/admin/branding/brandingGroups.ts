/**
 * The groups of the Admin App's branding editor and the stored customization members each one saves: the colours, the font, the six image slots and the partner logo list.
 */

import type { CustomizationValidationIssue, StoredCustomization } from '@openvaa/app-shared';

/**
 * The customization members each branding group saves. A group's save replaces exactly these members and keeps every other.
 */
export const BRANDING_GROUPS = {
  colours: ['theme'],
  font: ['font'],
  images: ['publisherLogo', 'favicon', 'poster', 'contestantPoster', 'adminPoster', 'shareImage'],
  partnerLogos: ['partnerLogos']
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
