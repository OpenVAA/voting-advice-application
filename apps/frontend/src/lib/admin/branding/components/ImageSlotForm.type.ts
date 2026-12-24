import type { CustomizationValidationIssue } from '@openvaa/app-shared';
import type { HTMLFieldsetAttributes } from 'svelte/elements';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
import type { SubmitFunction } from '$app/forms';
import type { BrandingImageSummary } from '../brandingAction.type';
import type { ImageSlot, PageHeroSlot } from '../brandingGroups';

export type ImageSlotFormProps = HTMLFieldsetAttributes & {
  /**
   * The image slot or content page hero slot the component edits.
   */
  imageSlot: ImageSlot | PageHeroSlot;
  /**
   * The slot as stored: its light and dark image URLs, each locale's replacement image URLs for the logo, a poster or the link preview image, and, for a poster, the link preview image or a page hero, its alt text by locale.
   */
  current: BrandingImageSummary;
  /**
   * Whether a save of the slot is in progress, which shows its Save button loading.
   */
  pending: boolean;
  /**
   * The version of the settings row the slot was loaded on, posted as `expectedVersion` by its save and its removals. `null` when the project has no row.
   */
  version: string | null;
  /**
   * The id of the visible box that says why this group cannot be saved. While given, Save and the removal of each image are blocked and described by that box.
   */
  blockedReasonId?: string;
  /**
   * The outcome of the latest save or removal, shown above Save. The caller announces it from a live region of its own.
   */
  status?: FormStatus;
  /**
   * The validation issues of the latest refused save, shown at the fields they concern, and by path and message above Save where they concern none. The first field in error takes focus. @default []
   */
  issues?: ReadonlyArray<CustomizationValidationIssue>;
  /**
   * The enhance callback of the slot's save and removal forms.
   */
  submit: SubmitFunction;
  /**
   * A note shown before the inputs and describing the slot, e.g. that a page's hero is currently set to a video by import. @default undefined
   */
  note?: string;
};
