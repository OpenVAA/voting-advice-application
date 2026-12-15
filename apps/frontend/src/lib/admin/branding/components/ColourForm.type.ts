import type { SvelteHTMLElements } from 'svelte/elements';
import type { ThemeFormValues } from '../themeForm';

export type ColourFormProps = SvelteHTMLElements['form'] & {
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
   * The version of the settings row the form was loaded on, posted as `expectedVersion`. `null` when the project has no row.
   */
  version: string | null;
  /**
   * The id of the visible box that says why this group cannot be saved, such as an invalid member of the stored settings outside it. While given, Save is blocked and described by that box.
   */
  blockedReasonId?: string;
  /**
   * Called with the `base-100` of the light and the dark scheme, as the form's current colours resolve them, once the form is created and after every committed change that the check can evaluate. A dark scheme that is derived is reported as derived.
   */
  onBackgrounds?: (backgrounds: SchemeBackgrounds) => void;
};

/**
 * The page background of each colour scheme, a `#rrggbb` colour.
 */
export type SchemeBackgrounds = { light: string; dark: string };
