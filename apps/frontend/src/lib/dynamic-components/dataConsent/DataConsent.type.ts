import type { SvelteHTMLElements } from 'svelte/elements';
import type { AnalyticsApp } from '$lib/analytics/modes';
import type { ConsentStatus } from '$lib/contexts/app/userPreferences.type';

export type DataConsentProps = SvelteHTMLElements['div'] & {
  /**
   * The app whose choice is shown and changed. @default the app of the current route
   */
  app?: AnalyticsApp;
  /**
   * Whether to state the current choice above the buttons. @default none
   * - `none`: Don't state it.
   * - `inline`: State the current choice above the buttons.
   */
  description?: 'none' | 'inline';
  /**
   * Callback fired when the user changes their data collection consent.
   */
  onChange?: (consent: ConsentStatus) => void;
};
