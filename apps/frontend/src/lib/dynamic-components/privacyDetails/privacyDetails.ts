import { getEffectiveRegistrationModes } from '@openvaa/app-shared';
import type { DynamicSettings, LocalizedString } from '@openvaa/app-shared';

/** The app whose privacy page shows the details. */
export type PrivacyAudience = 'voter' | 'contestant';

/** A processor line the page generates from the settings. */
export type GeneratedProcessor = 'hosting' | 'mail' | 'analytics' | 'identity' | 'ai';

/** What the privacy pages show of the publisher and its processors. */
export type PrivacyDetails = {
  controllerName?: string;
  contactEmail?: string;
  dataProtectionOfficer?: string;
  /** The generated processor lines, in display order. */
  processors: Array<GeneratedProcessor>;
  /** The publisher's own text on its processors. */
  ownProcessors?: LocalizedString;
  supervisoryAuthority?: string;
  /** Set only for an http or https address. */
  supervisoryAuthorityUrl?: string;
  /** The day, `YYYY-MM-DD`, from which contestants' accounts, invitations, mailings and feedback are deleted. */
  deletionDate?: string;
};

/** The settings the privacy details are worked out from. */
export type PrivacySettingsInput = Pick<Partial<DynamicSettings>, 'privacy' | 'access' | 'contestantApp'> & {
  admin?: { email?: string };
};

/**
 * Work out the privacy details of one app from the project's settings.
 * @param settings - The effective settings.
 * @param audience - The app the page is in. Mail, bank identification and AI processing concern contestants only.
 * @param analyticsActive - Whether an analytics provider receives usage data.
 */
export function privacyDetails({
  settings,
  audience,
  analyticsActive
}: {
  settings: PrivacySettingsInput;
  audience: PrivacyAudience;
  analyticsActive: boolean;
}): PrivacyDetails {
  const privacy = settings.privacy ?? {};
  const processors: Array<GeneratedProcessor> = ['hosting'];
  if (audience === 'contestant') processors.push('mail');
  if (analyticsActive) processors.push('analytics');
  if (audience === 'contestant') {
    const modes = Object.values(getEffectiveRegistrationModes(settings)).flat();
    if (modes.includes('identity_provider')) processors.push('identity');
    if (privacy.aiProcessing === true) processors.push('ai');
  }
  const url = privacy.supervisoryAuthorityUrl;
  return {
    controllerName: privacy.controllerName?.trim() || undefined,
    contactEmail: privacy.contactEmail || settings.admin?.email || undefined,
    dataProtectionOfficer: privacy.dataProtectionOfficer?.trim() || undefined,
    processors,
    ownProcessors: privacy.processors,
    supervisoryAuthority: privacy.supervisoryAuthority?.trim() || undefined,
    supervisoryAuthorityUrl: url && /^https?:\/\//i.test(url) ? url : undefined,
    deletionDate: /^\d{4}-\d{2}-\d{2}$/.test(privacy.deleteContestantDataOn ?? '')
      ? privacy.deleteContestantDataOn
      : undefined
  };
}
