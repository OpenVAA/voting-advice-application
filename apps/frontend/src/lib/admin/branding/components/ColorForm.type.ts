import type { SvelteHTMLElements } from 'svelte/elements';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
import type { BrandingSend } from '../brandingSend';
import type { ThemeFormValues } from '../themeForm';

export type ColorFormProps = SvelteHTMLElements['form'] & {
  /**
   * The form's initial values, from `themeFormValues` of the stored theme. Read once, when the form is created.
   */
  values: ThemeFormValues;
  /**
   * Whether the stored theme pins any colour with an override, which opens the Advanced section from the start.
   */
  hasStoredOverrides: boolean;
  /**
   * Whether a submit of the form is in progress, which shows the Save button loading.
   */
  pending: boolean;
  /**
   * The version of the settings row the form was loaded on, sent as `expectedVersion`. `null` when the project has no row.
   */
  version: string | null;
  /**
   * How the form calls its Command.
   */
  send: BrandingSend;
  /**
   * The id of the visible box that says why this group cannot be saved, such as an invalid member of the stored settings outside it. While given, Save is blocked and described by that box.
   */
  blockedReasonId?: string;
  /**
   * The outcome of the latest save, shown above Save. The caller announces it from a live region of its own.
   */
  status?: FormStatus;
};
