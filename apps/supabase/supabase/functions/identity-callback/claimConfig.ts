/**
 * Provider claim configuration and extraction logic.
 *
 * Pure functions of the identity-callback Edge Function, kept out of `index.ts` so they can be tested. This module has NO Deno imports (no Deno.env, no Deno.serve, no URL imports from deno.land) so it can be imported by both the Edge Function and vitest.
 *
 * WHAT IS READ FROM A TOKEN. The match value, the two name parts and the configured personal identifiers, and nothing else. The account stores the provider, the match property and the match value; the names go to the account's user metadata and to a candidate's row. The identifiers the provider's `identifierProps` names -- for Idura the birth date, and never the personal identity code -- are answered apart, by {@link extractIdentifiers}, for the one database call that keeps them in a table no API role reads: they never reach the account's `app_metadata`, which rides in every access token, nor a log line or an answer.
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
  /** Which claims are kept for matching an official nomination list, by kind of identifier. */
  identifierProps: Partial<Record<PersonalIdentifierKind, string>>;
}

/** The kinds of personal identifier `public.identity_identifiers_store` keeps. */
export const IDENTIFIER_KINDS = ['birth_date', 'other'] as const;
export type PersonalIdentifierKind = (typeof IDENTIFIER_KINDS)[number];

/** The longest identifier `public.identity_identifiers_store` takes. */
const MAX_IDENTIFIER_LENGTH = 64;

/**
 * The `IDENTITY_PROVIDER_TYPE` keywords this function accepts.
 *
 * Signicat, or another OIDC provider, is supported by adding its keyword here and its entry to `PROVIDER_CONFIGS`, together with the frontend's provider module, and configuring it separately.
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
    lastNameProp: 'family_name',
    identifierProps: { birth_date: 'birthdate' }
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
 * Throws if any of the three is missing.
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

/**
 * The personal identifiers the token carries, trimmed, by kind. A claim that is absent, not a string, blank or too long is left out: a sign-in needs none of them.
 *
 * @param payload - Decoded JWT payload as a record
 * @param config - Provider-specific claim configuration
 */
export function extractIdentifiers(
  payload: Record<string, unknown>,
  config: ProviderClaimConfig
): Partial<Record<PersonalIdentifierKind, string>> {
  return Object.fromEntries(
    Object.entries(config.identifierProps).flatMap(([kind, claim]) => {
      const value = payload[claim];
      const text = typeof value === 'string' ? value.trim() : '';
      return text && text.length <= MAX_IDENTIFIER_LENGTH ? [[kind, text]] : [];
    })
  );
}
