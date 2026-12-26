import { isFeatureAllowed, isPlainObject, REGISTRATION_MODE } from '@openvaa/app-shared';
import type { StoredSettings } from '@openvaa/app-shared';

/** The customization members that the feature `branding` allows. */
const BRANDING_MEMBERS = ['theme', 'font', 'favicon', 'publisherLogo'];

/**
 * The stored settings without what asks for a feature the project may not use: hiding the credit in the footer, and registering with an identity provider.
 * @param settings - The parsed settings.
 * @param allowed - The features the project may use, or null for every one.
 * @returns The settings that apply.
 */
export function settingsWithin(settings: StoredSettings, allowed: ReadonlyArray<string> | null): StoredSettings {
  const within = { ...settings };
  if (!isFeatureAllowed(allowed, 'hide_credit')) delete within.footer;
  const served = within.contestantApp?.servedEntityTypes;
  if (served && !isFeatureAllowed(allowed, 'bank_auth'))
    within.contestantApp = {
      ...within.contestantApp,
      servedEntityTypes: Object.fromEntries(
        Object.entries(served).map(([type, { registrationModes }]) => [
          type,
          { registrationModes: registrationModes.filter((mode) => mode !== REGISTRATION_MODE.IdentityProvider) }
        ])
      )
    };
  return within;
}

/**
 * The stored customization without the project's own look when the project may not use `branding`.
 * @param customization - The unvalidated stored customization.
 * @param allowed - The features the project may use, or null for every one.
 * @returns The customization that applies, still unvalidated.
 */
export function customizationWithin(customization: unknown, allowed: ReadonlyArray<string> | null): unknown {
  if (isFeatureAllowed(allowed, 'branding') || !isPlainObject(customization)) return customization;
  return Object.fromEntries(Object.entries(customization).filter(([member]) => !BRANDING_MEMBERS.includes(member)));
}
