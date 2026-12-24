import type { CustomizationValidationIssue } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
import type { SubmitFunction } from '$app/forms';
import type { BrandingFontSummary } from '../brandingAction.type';

export type FontFormProps = SvelteHTMLElements['form'] & {
  /**
   * The stored font, or `null` when the app uses the default font. The fields take their initial values from it once, when the form is created; whether a Regular file is required follows it.
   */
  font: BrandingFontSummary | null;
  /**
   * Whether a submit of the form is in progress, which shows the Save button loading.
   */
  pending: boolean;
  /**
   * The version of the settings row the form was loaded on, posted as `expectedVersion`. `null` when the project has no row.
   */
  version: string | null;
  /**
   * The id of the visible box that says why this group cannot be saved. While given, Save is blocked and described by that box.
   */
  blockedReasonId?: string;
  /**
   * The outcome of the latest save, shown above Save. The caller announces it from a live region of its own.
   */
  status?: FormStatus;
  /**
   * The validation issues of the latest refused save, shown at the fields they concern, and by path and message above Save where they concern none. The first field in error takes focus. @default []
   */
  issues?: ReadonlyArray<CustomizationValidationIssue>;
  /**
   * The enhance callback of the form.
   */
  submit: SubmitFunction;
};
