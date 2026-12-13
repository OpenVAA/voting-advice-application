/**
 * Provider factory.
 *
 * Returns the active identity provider based on the `PUBLIC_IDENTITY_PROVIDER_TYPE` environment variable. The `'idura-ftn'` default for an unset variable is applied once, at `#lib/utils/constants.ts`; this module applies none of its own.
 *
 * Usage:
 * ```typescript
 * import { getActiveProvider } from '#lib/api/utils/auth/providers/index.ts';
 * const provider = getActiveProvider();
 * const result = await provider.getAuthorizeUrl({ redirectUri });
 * ```
 */

import { constants } from '#lib/utils/constants.ts';
import { iduraProvider } from './idura';
import type { IdentityProvider, ProviderType } from './types';

/**
 * The identity providers, keyed by their `type`. `getActiveProvider` selects the active one from it.
 *
 * Idura is the one provider supported here. Signicat, or another OIDC provider, can be supported by adding a provider module that implements `IdentityProvider`, its keyword to `ProviderType` and to the `identity-callback` Edge Function's `PROVIDER_CONFIGS`, and configuring it separately. A Signicat implementation existed but was removed, because it had been tested against an older version of Signicat's API.
 */
export const IDENTITY_PROVIDERS = {
  'idura-ftn': iduraProvider
} satisfies Record<ProviderType, IdentityProvider>;

/**
 * Get the active identity provider based on environment configuration.
 *
 * Reads `PUBLIC_IDENTITY_PROVIDER_TYPE` from public constants and returns the corresponding provider implementation. The constant is already defaulted to `'idura-ftn'` when the env var is unset, so an explicitly empty value, an unknown value or a keyword without its `-ftn` suffix is a misconfiguration and throws rather than silently selecting a provider. Own keys only: an inherited name such as `constructor` or `__proto__` is not a provider.
 *
 * @throws {Error} If `PUBLIC_IDENTITY_PROVIDER_TYPE` contains an unsupported value.
 */
export function getActiveProvider(): IdentityProvider {
  const providerType = constants.PUBLIC_IDENTITY_PROVIDER_TYPE;
  if (!isProviderType(providerType)) {
    throw new Error(
      `Unknown identity provider type: ${providerType}. Expected one of: ${Object.keys(IDENTITY_PROVIDERS).join(', ')}.`
    );
  }
  return IDENTITY_PROVIDERS[providerType];
}

function isProviderType(value: string): value is ProviderType {
  return Object.hasOwn(IDENTITY_PROVIDERS, value);
}

export type { AuthConfig, IdentityProvider, ProviderType } from './types';
