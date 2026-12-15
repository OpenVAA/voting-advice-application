import type { HTMLFieldsetAttributes } from 'svelte/elements';
import type { SubmitFunction } from '$app/forms';
import type { BrandingImageSummary } from '../brandingAction.type';
import type { ImageSlot } from '../brandingGroups';
import type { SchemeBackgrounds } from './ColourForm.type';

export type ImageSlotProps = HTMLFieldsetAttributes & {
  /**
   * The image slot the component edits.
   */
  imageSlot: ImageSlot;
  /**
   * The slot as stored: its light and dark image URLs and, for a front page image, its alt text by locale.
   */
  current: BrandingImageSummary;
  /**
   * The background each variant's preview is shown on: the `base-100` of the light and the dark scheme. @default the theme's own `base-100`
   */
  previewBackground?: SchemeBackgrounds;
  /**
   * Whether a save of the slot is in progress, which shows its Save button loading.
   */
  pending: boolean;
  /**
   * The version of the settings row the slot was loaded on, posted as `expectedVersion` by its save and its removals. `null` when the project has no row.
   */
  version: string | null;
  /**
   * The id of the visible box that says why this group cannot be saved. While given, Save is blocked and described by that box.
   */
  blockedReasonId?: string;
  /**
   * The enhance callback of the slot's save and removal forms.
   */
  submit: SubmitFunction;
};
