import { getEffectiveRegistrationModes } from '@openvaa/app-shared';
import type { DynamicSettings, LocalizedString } from '@openvaa/app-shared';

/** The app whose privacy page shows the details. */
export type PrivacyAudience = 'voter' | 'contestant';

/** A processor line the page generates from the settings. */
export type GeneratedProcessor = 'hosting' | 'mail' | 'analytics' | 'identity' | 'ai' | 'botCheck';

/** What the privacy pages show of the publisher and its processors. */
export type PrivacyFacts = {
  controllerName?: string;
  contactEmail?: string;
  dataProtectionOfficer?: string;
  /** The generated processor lines, in display order. */
  generatedProcessors: Array<GeneratedProcessor>;
  /** The publisher's own text on its processors, the `privacy.processors` setting. */
  processors?: LocalizedString;
  supervisoryAuthority?: string;
  /** Set only for an http or https address. */
  supervisoryAuthorityUrl?: string;
  /** The day, `YYYY-MM-DD`, from which contestants' accounts, invitations, mailings and feedback are deleted. */
  deleteContestantDataOn?: string;
};

/** The settings the privacy facts are worked out from. */
export type PrivacySettingsInput = Pick<Partial<DynamicSettings>, 'privacy' | 'access' | 'contestantApp'> & {
  admin?: { email?: string };
};

/**
 * Work out the facts a privacy page states of one app from the project's settings.
 * @param settings - The effective settings.
 * @param audience - The app the page is in. Mail, bank identification and AI processing concern contestants only.
 * @param analyticsActive - Whether an analytics provider receives usage data.
 * @param botCheckActive - Whether the deployment's bot check is on. It is asked where a contestant signs in or asks for a link.
 */
export function privacyFacts({
  settings,
  audience,
  analyticsActive,
  botCheckActive = false
}: {
  settings: PrivacySettingsInput;
  audience: PrivacyAudience;
  analyticsActive: boolean;
  botCheckActive?: boolean;
}): PrivacyFacts {
  const privacy = settings.privacy ?? {};
  const generatedProcessors: Array<GeneratedProcessor> = ['hosting'];
  if (audience === 'contestant') generatedProcessors.push('mail');
  if (analyticsActive) generatedProcessors.push('analytics');
  if (audience === 'contestant') {
    const modes = Object.values(getEffectiveRegistrationModes(settings)).flat();
    if (modes.includes('identity_provider')) generatedProcessors.push('identity');
    if (privacy.aiProcessing === true) generatedProcessors.push('ai');
    if (botCheckActive) generatedProcessors.push('botCheck');
  }
  const url = privacy.supervisoryAuthorityUrl;
  return {
    controllerName: privacy.controllerName?.trim() || undefined,
    contactEmail: privacy.contactEmail || settings.admin?.email || undefined,
    dataProtectionOfficer: privacy.dataProtectionOfficer?.trim() || undefined,
    generatedProcessors,
    processors: privacy.processors,
    supervisoryAuthority: privacy.supervisoryAuthority?.trim() || undefined,
    supervisoryAuthorityUrl: url && /^https?:\/\//i.test(url) ? url : undefined,
    deleteContestantDataOn: privacy.deleteContestantDataOn
  };
}
