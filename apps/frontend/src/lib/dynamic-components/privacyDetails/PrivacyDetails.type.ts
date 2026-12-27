import type { PrivacyAudience, PrivacySettingsInput } from './privacyDetails';

export type PrivacyDetailsProps = {
  /** The project's effective settings. */
  settings: PrivacySettingsInput;
  /** The app the page is in. */
  audience: PrivacyAudience;
  /** Whether an analytics provider receives usage data. */
  analyticsActive: boolean;
};
