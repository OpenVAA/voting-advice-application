/**
 * The frontend providers and the `identity-callback` Edge Function must read the same claims.
 *
 * Each provider's claim mapping exists twice: as `PROVIDER_CONFIGS` in the Edge Function's `claimConfig.ts` and as each frontend provider's `authConfig`. The Edge Function turns the value of `identityMatchProp` into the account key, so if the two copies name different claims the frontend and the backend identify a person by different claims. This test fails on any difference of `identityMatchProp`, `firstNameProp` or `lastNameProp`, on a provider keyword present on one side only, and on any field outside those three except the two one-sided ones: `extractClaims`, which the Edge Function does not read, and `identifierProps`, the claims the Edge Function keeps for matching an official nomination list.
 *
 * It lives on the frontend side because only this side can import both copies: `claimConfig.ts` has no Deno imports, and the frontend providers import SvelteKit environment modules. The Edge Function module is imported at run time through a computed URL, so the frontend's TypeScript project, whose file list does not reach `apps/supabase`, does not typecheck it as one of its own files.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { IDENTITY_PROVIDERS } from './index';
import type { AuthConfig, IdentityProvider } from './types';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {}
}));

vi.mock('#lib/server/privateEnv.ts', () => ({
  env: {}
}));

const EDGE_FUNCTION_SIDE = '`PROVIDER_CONFIGS` of identity-callback/claimConfig.ts';
const FRONTEND_SIDE = '`IDENTITY_PROVIDERS` of providers/index.ts';

/** The fields both copies hold and must hold equal. */
const COMPARED_FIELDS = ['identityMatchProp', 'firstNameProp', 'lastNameProp'] as const satisfies ReadonlyArray<
  keyof AuthConfig
>;

/** The frontend extracts these claims, and the Edge Function reads none of them. */
const FRONTEND_ONLY_FIELDS: ReadonlyArray<keyof AuthConfig> = ['extractClaims'];

/** The Edge Function keeps these claims, and the frontend does not. */
const EDGE_FUNCTION_ONLY_FIELDS: ReadonlyArray<string> = ['identifierProps'];

const CLAIM_CONFIG_URL = new URL(
  '../../../../../../../supabase/supabase/functions/identity-callback/claimConfig.ts',
  import.meta.url
).href;

/** The part of the Edge Function module this test reads. */
interface ClaimConfigModule {
  PROVIDER_CONFIGS: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

const { PROVIDER_CONFIGS: edgeFunctionConfigs } = (await import(
  /* @vite-ignore */ CLAIM_CONFIG_URL
)) as ClaimConfigModule;
const frontendProviders: Readonly<Record<string, IdentityProvider>> = IDENTITY_PROVIDERS;

const keywords = [...new Set([...Object.keys(edgeFunctionConfigs), ...Object.keys(frontendProviders)])].sort();
const sharedKeywords = keywords.filter(
  (keyword) => Object.hasOwn(edgeFunctionConfigs, keyword) && Object.hasOwn(frontendProviders, keyword)
);

function sortedFieldsOutside(fields: ReadonlyArray<string>, allowed: ReadonlyArray<string>): Array<string> {
  return fields.filter((field) => !allowed.includes(field)).sort();
}

describe('the identity-callback claim configuration and the frontend providers', () => {
  it.each(keywords)('%s is a provider keyword on both sides', (keyword) => {
    expect(
      Object.hasOwn(edgeFunctionConfigs, keyword),
      `provider keyword ${keyword} is in ${FRONTEND_SIDE} and missing from ${EDGE_FUNCTION_SIDE}`
    ).toBe(true);
    expect(
      Object.hasOwn(frontendProviders, keyword),
      `provider keyword ${keyword} is in ${EDGE_FUNCTION_SIDE} and missing from ${FRONTEND_SIDE}`
    ).toBe(true);
  });

  describe.each(sharedKeywords)('%s', (keyword) => {
    it('is the keyword of the frontend provider it keys', () => {
      expect(frontendProviders[keyword].type, `${FRONTEND_SIDE} keys a provider of another type under ${keyword}`).toBe(
        keyword
      );
    });

    it.each(COMPARED_FIELDS)('reads the same %s on both sides', (field) => {
      const edgeFunctionValue = edgeFunctionConfigs[keyword][field];
      const frontendValue = frontendProviders[keyword].authConfig[field];
      expect(
        frontendValue,
        `${keyword}.${field} differs: ${EDGE_FUNCTION_SIDE} has ${JSON.stringify(edgeFunctionValue)}, ${FRONTEND_SIDE} has ${JSON.stringify(frontendValue)}`
      ).toBe(edgeFunctionValue);
    });

    it('holds no field outside the compared ones, except extractClaims and identifierProps, each on its own side', () => {
      const edgeFunctionExtra = sortedFieldsOutside(Object.keys(edgeFunctionConfigs[keyword]), [
        ...COMPARED_FIELDS,
        ...EDGE_FUNCTION_ONLY_FIELDS
      ]);
      const frontendExtra = sortedFieldsOutside(Object.keys(frontendProviders[keyword].authConfig), [
        ...COMPARED_FIELDS,
        ...FRONTEND_ONLY_FIELDS
      ]);
      expect(edgeFunctionExtra, `${keyword}: ${EDGE_FUNCTION_SIDE} holds fields the frontend does not compare`).toEqual(
        []
      );
      expect(frontendExtra, `${keyword}: ${FRONTEND_SIDE} holds fields the Edge Function lacks`).toEqual([]);
      for (const field of COMPARED_FIELDS) {
        expect(
          Object.hasOwn(edgeFunctionConfigs[keyword], field),
          `${keyword}: ${EDGE_FUNCTION_SIDE} lacks ${field}`
        ).toBe(true);
        expect(
          Object.hasOwn(frontendProviders[keyword].authConfig, field),
          `${keyword}: ${FRONTEND_SIDE} lacks ${field}`
        ).toBe(true);
      }
    });
  });
});
