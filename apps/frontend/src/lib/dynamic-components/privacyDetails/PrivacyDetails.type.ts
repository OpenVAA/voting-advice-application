import type { PrivacyAudience, PrivacySettingsInput } from '#lib/privacy/index.ts';

export type PrivacyDetailsProps = {
  /** The project's effective settings. */
  settings: PrivacySettingsInput;
  /** The app the page is in. */
  audience: PrivacyAudience;
  /** Whether an analytics provider receives usage data. */
  analyticsActive: boolean;
  /** Classes of the section headings, for a page whose own layout does not space them. */
  headingClass?: string;
};
