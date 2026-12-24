import type { CustomizationValidationIssue } from '@openvaa/app-shared';
import type { HTMLFieldsetAttributes } from 'svelte/elements';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
import type { SubmitFunction } from '$app/forms';
import type { BrandingPartnerLogoSummary } from '../brandingAction.type';

export type PartnerLogoFormProps = HTMLFieldsetAttributes & {
  /**
   * The stored partner logo the form edits, or none for a new one.
   */
  entry?: BrandingPartnerLogoSummary;
  /**
   * The entry's position in the list, counted from 1, or the one a new entry would take. It names a stored entry in the legend, and tells the entry's issues from another's.
   */
  position?: number;
  /**
   * The version of the settings row the form was loaded on, posted as `expectedVersion` by its save and its removals. `null` when the project has no row.
   */
  version: string | null;
  /**
   * Whether a save of this entry is in progress, which shows its Save button loading.
   */
  pending: boolean;
  /**
   * The id of the visible box that says why the partner logos cannot be saved. While given, Save and the removal of each image are blocked and described by that box.
   */
  blockedReasonId?: string;
  /**
   * The outcome of the latest save or image removal, shown above Save. The caller announces it from a live region of its own.
   */
  status?: FormStatus;
  /**
   * The validation issues of the latest refused save, shown at the fields they concern, and by path and message above Save where they concern none. The first field in error takes focus. @default []
   */
  issues?: ReadonlyArray<CustomizationValidationIssue>;
  /**
   * The enhance callback of the form's save and removal forms.
   */
  submit: SubmitFunction;
  /**
   * Called when Cancel is pressed.
   */
  onCancel?: () => void;
};
