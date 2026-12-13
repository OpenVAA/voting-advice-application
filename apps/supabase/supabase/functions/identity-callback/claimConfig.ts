/**
 * Provider claim configuration and extraction logic.
 *
 * Pure functions of the identity-callback Edge Function, kept out of `index.ts` so they can be tested. This module has NO Deno imports (no Deno.env, no Deno.serve, no URL imports from deno.land) so it can be imported by both the Edge Function and vitest.
 *
 * WHAT IS READ FROM A TOKEN. The match value and the two name parts, and nothing else. The account stores the provider, the match property and the match value; the names go to the account's user metadata and to a candidate's row. No other claim of the token -- a personal identity code or a birth date among them -- is read here, so none can reach the account's `app_metadata`, which rides in every access token.
 *
 * THE NAMES ARE SMART-CASED. A provider may send a name all in capitals; {@link extractIdentityClaims} answers such a name name-cased, each word upper-case first, and any other name as it was sent (`nameCase.ts`). The match value is never changed.
 */

import { smartNameCase } from './nameCase.ts';

/**
 * Provider configuration interface.
 * Maps provider-specific claim names to a common interface.
 */
export interface ProviderClaimConfig {
  /** Which id_token claim to use as the identity key. MUST be unique per person -- see PROVIDER_CONFIGS. */
  identityMatchProp: string;
  /** Which claim maps to first name */
  firstNameProp: string;
  /** Which claim maps to last name */
  lastNameProp: string;
}

/**
 * The `IDENTITY_PROVIDER_TYPE` keywords this function accepts.
 *
 * Signicat, or another OIDC provider, is supported by adding its keyword here and its entry to `PROVIDER_CONFIGS`, together with the frontend's provider module, and configuring it separately. A Signicat configuration existed but was removed, because it had been tested against an older version of Signicat's API.
 */
export type ProviderKeyword = 'idura-ftn';

/**
 * Per-provider claim configurations, keyed by the `IDENTITY_PROVIDER_TYPE` keyword. `'idura-ftn'` is a Finnish Trust Network mapping, hence the `-ftn` suffix.
 *
 * - `'idura-ftn'`: Uses `sub` (persistent pseudonym) for identity matching.
 *
 * `identityMatchProp` MUST name a claim that is unique per person. It is not merely a lookup hint: its value becomes `app_metadata.identity_match_value` (the key `public.identity_account_find` matches on) AND the local part of the placeholder email the auth user is created with, so two people whose claim values collide resolve to ONE Supabase account -- the second to authenticate is silently logged in as the first.
 * `birthdate` is the worked counter-example: keying on it makes that collision a certainty for any realistic candidate population rather than a corner case. Never key on a claim that is not an identifier.
 *
 */
export const PROVIDER_CONFIGS = {
  'idura-ftn': {
    identityMatchProp: 'sub',
    firstNameProp: 'given_name',
    lastNameProp: 'family_name'
  }
} satisfies Record<ProviderKeyword, ProviderClaimConfig>;

/**
 * Whether a string is a key of `PROVIDER_CONFIGS`. Own keys only: a plain `in` or index would accept an inherited name such as `constructor` or `__proto__`.
 */
export function isProviderKeyword(value: string): value is ProviderKeyword {
  return Object.hasOwn(PROVIDER_CONFIGS, value);
}

/**
 * The claim configuration for an `IDENTITY_PROVIDER_TYPE` keyword, or `undefined` when the keyword is not a key of `PROVIDER_CONFIGS` -- which includes a keyword without its `-ftn` suffix.
 */
export function resolveProviderConfig(providerType: string): ProviderClaimConfig | undefined {
  return isProviderKeyword(providerType) ? PROVIDER_CONFIGS[providerType] : undefined;
}

/**
 * Extract the match value and the two name parts from the JWT payload based on provider configuration.
 * Throws if any of the three is missing. No other claim of the payload is read.
 *
 * @param payload - Decoded JWT payload as a record
 * @param config - Provider-specific claim configuration
 * @returns The match value as sent and the two name parts smart-cased
 * @throws {Error} If any required claim (identity match, first name, last name) is missing
 */
export function extractIdentityClaims(
  payload: Record<string, unknown>,
  config: ProviderClaimConfig
): {
  matchValue: string;
  firstName: string;
  lastName: string;
} {
  const firstName = payload[config.firstNameProp] as string | undefined;
  const lastName = payload[config.lastNameProp] as string | undefined;
  const matchValue = payload[config.identityMatchProp] as string | undefined;

  if (!firstName || !lastName || !matchValue) {
    throw new Error(
      'Missing required identity claims. ' +
        `${config.firstNameProp}=${firstName ? 'present' : 'missing'}, ` +
        `${config.lastNameProp}=${lastName ? 'present' : 'missing'}, ` +
        `${config.identityMatchProp}=${matchValue ? 'present' : 'missing'}`
    );
  }

  return { matchValue, firstName: smartNameCase(firstName), lastName: smartNameCase(lastName) };
}
