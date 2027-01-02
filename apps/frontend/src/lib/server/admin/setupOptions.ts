import { REGISTRATION_MODES, supportedLocaleCodes } from '@openvaa/app-shared';
import { isUnset } from '#lib/server/startup/isUnset.ts';
import { constants } from '#lib/utils/constants.ts';
import type { GettingStartedOptions } from '#lib/admin/setup/gettingStarted.ts';

/** What getting started offers in this deployment: every language of the pool, and signing in with an identity provider only where one is set up. */
export function setupOptions(): GettingStartedOptions {
  return {
    pool: supportedLocaleCodes(),
    modes: REGISTRATION_MODES.filter(
      (mode) => mode !== 'identity_provider' || !isUnset(constants.PUBLIC_IDENTITY_PROVIDER_CLIENT_ID)
    )
  };
}
