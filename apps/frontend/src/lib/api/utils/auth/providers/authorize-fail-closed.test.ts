/**
 * Fail-closed guards on the provider keyword (`getActiveProvider`) and on the provider's `getAuthorizeUrl`.
 *
 * The defect the `getAuthorizeUrl` cases pin: with a configuration variable unset, `#lib/utils/constants.ts` hands the builder an empty string (it flattens everything with `?? ''` and deliberately never throws). Concatenated, that makes an authorize url such as `https:///oauth2/authorize?…`, or with an endpoint read from configuration a well-formed RELATIVE url `?client_id=&…` that the registration page would resolve against the current document and navigate back to the same page — endpoint 200, nothing thrown, no console error.
 *
 * So the property under test is NOT "rejects for some reason". It is that the url is never BUILT from a blank input, and that the error names the offending variable — that name is the entire difference between a five-second fix and a debugging session. Assertions therefore check the variable name appears in the message, and that no url is returned.
 *
 * Separate from `idura.test.ts` on purpose: those mock `#lib/utils/publicEnv.ts` statically and let the real `constants.ts` read it once at import, which cannot express "this variable is blank for this one case". The mutable `#lib/utils/constants` seam used here is the same one `decryptAndVerifyIdToken.test.ts` uses for its fail-closed `aud`/`iss` cases.
 *
 * @vitest-environment node
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { iduraProvider } from './idura';
import { getActiveProvider } from './index';

// Mutable mocks. `constants.ts` and `server/constants.ts` are eager object literals evaluated once at import, so mutating an `$env` mock after import is invisible — the CONSTANTS modules are the only seam that can vary per test.
const { mockConstants, mockPublicConstants } = vi.hoisted(() => ({
  // Full shape rather than the subset this file reads: a partial object typechecks under vitest (which does not typecheck) and then drifts silently from the real module.
  mockConstants: {
    IDENTITY_PROVIDER_DECRYPTION_JWKS: '[]',
    IDENTITY_PROVIDER_JWKS_URI: '',
    IDENTITY_PROVIDER_ISSUER: '',
    IDURA_SIGNING_JWKS: '[]',
    IDURA_SIGNING_KEY_KID: '',
    IDURA_DOMAIN: 'test.idura.broker',
    LLM_OPENAI_API_KEY: ''
  },
  mockPublicConstants: {
    PUBLIC_IDENTITY_PROVIDER_CLIENT_ID: 'test-client',
    PUBLIC_IDENTITY_PROVIDER_TYPE: 'idura-ftn',
    PUBLIC_DEBUG: false,
    PUBLIC_LOG_LEVEL: '',
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    PUBLIC_PROJECT_ID: '00000000-0000-0000-0000-000000000001'
  }
}));

vi.mock('#lib/server/constants.ts', () => ({ constants: mockConstants }));
vi.mock('#lib/utils/constants.ts', () => ({ constants: mockPublicConstants }));
vi.mock('#lib/utils/publicEnv.ts', () => ({ env: {} }));
vi.mock('#lib/server/privateEnv.ts', () => ({ env: {} }));

// The configured baseline every test starts from, so a case only varies the ONE thing it is about.
const GOOD_PUBLIC = { ...mockPublicConstants };
const GOOD_PRIVATE = { ...mockConstants };

const REDIRECT_URI = 'http://localhost:5173/api/oidc/callback';

/**
 * The boundary neighbours of "unset". A single `''` case would miss the adjacent members of the same equivalence class, and whitespace is the realistic one — `FOO= ` with a stray space is what an env file actually contains after a bad edit, and it is exactly as unusable as `''` while looking populated to a human and to a `!value` check.
 */
const BLANKS: Array<[label: string, value: string | undefined]> = [
  ['empty string', ''],
  ['a single space', ' '],
  ['tabs and spaces', '\t  '],
  ['undefined', undefined]
];

beforeEach(() => {
  Object.assign(mockPublicConstants, GOOD_PUBLIC);
  Object.assign(mockConstants, GOOD_PRIVATE);
});

describe('getActiveProvider — fail-closed on the provider keyword', () => {
  const PROVIDERS = [['idura-ftn', iduraProvider]] as const;

  it.each(PROVIDERS)('selects the provider for %s', (keyword, provider) => {
    mockPublicConstants.PUBLIC_IDENTITY_PROVIDER_TYPE = keyword;

    expect(getActiveProvider()).toBe(provider);
  });

  // Derived from the valid keywords so each case is exactly a keyword with its `-ftn` suffix dropped: an env file that still carries the unsuffixed name must throw, never fall through to a provider.
  it.each(PROVIDERS.map(([keyword]) => keyword.replace(/-ftn$/, '')))(
    'throws for %s, a keyword without its -ftn suffix',
    (keyword) => {
      mockPublicConstants.PUBLIC_IDENTITY_PROVIDER_TYPE = keyword;

      expect(() => getActiveProvider()).toThrow(`Unknown identity provider type: ${keyword}.`);
    }
  );

  it.each(['', 'unknown', 'IDURA-FTN'])('throws for %j', (keyword) => {
    mockPublicConstants.PUBLIC_IDENTITY_PROVIDER_TYPE = keyword;

    expect(() => getActiveProvider()).toThrow(/Unknown identity provider type/);
  });

  // A deployment still configured for the Signicat provider, which has no module, must fail naming its value and the keywords there are.
  it('throws for signicat-ftn, naming the value and the supported keywords', () => {
    mockPublicConstants.PUBLIC_IDENTITY_PROVIDER_TYPE = 'signicat-ftn';

    expect(() => getActiveProvider()).toThrow(
      'Unknown identity provider type: signicat-ftn. Expected one of: idura-ftn.'
    );
  });
});

describe('iduraProvider.getAuthorizeUrl — fail-closed on blank configuration', () => {
  describe.each(BLANKS)('with a blank IDURA_DOMAIN (%s)', (_label, value) => {
    it('throws naming IDURA_DOMAIN, not a misleading signing-key error', async () => {
      mockConstants.IDURA_DOMAIN = value as string;

      // The guard is ordered before `getSigningKey()` precisely so this reports the domain. With the mock's empty `IDURA_SIGNING_JWKS`, a guard placed after it would instead say "Idura signing key not found for kid: ", sending the reader to JWKS parsing when the real problem is that no env file was read. Asserting on the caught message rather than with `.rejects.not.toThrow` so that BOTH halves — what it says and what it must not say — are read off one rejection.
      const error = await iduraProvider
        .getAuthorizeUrl({ redirectUri: REDIRECT_URI, state: 'test-state' })
        .then(() => null)
        .catch((e: Error) => e);

      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain('IDURA_DOMAIN');
      expect((error as Error).message).not.toContain('signing key');
    });
  });

  describe.each(BLANKS)('with a blank client id (%s)', (_label, value) => {
    it('throws naming PUBLIC_IDENTITY_PROVIDER_CLIENT_ID', async () => {
      mockPublicConstants.PUBLIC_IDENTITY_PROVIDER_CLIENT_ID = value as string;

      await expect(iduraProvider.getAuthorizeUrl({ redirectUri: REDIRECT_URI, state: 'test-state' })).rejects.toThrow(
        /PUBLIC_IDENTITY_PROVIDER_CLIENT_ID/
      );
    });
  });

  it('never builds an https:/// url from a blank domain', async () => {
    mockConstants.IDURA_DOMAIN = '';

    let resolved: string | undefined;
    try {
      resolved = (await iduraProvider.getAuthorizeUrl({ redirectUri: REDIRECT_URI, state: 'test-state' })).authorizeUrl;
    } catch {
      // Throwing is the pass condition.
    }

    expect(resolved).toBeUndefined();
  });
});

describe('requireConfigured — the error message contract', () => {
  it('reports variable NAMES and never a value', async () => {
    // The message is logged server-side and surfaced in a 500, so it must stay safe to print. A guard that helpfully echoed the resolved value would leak a client secret the first time it was reused elsewhere.
    mockPublicConstants.PUBLIC_IDENTITY_PROVIDER_CLIENT_ID = '';

    const error = await iduraProvider
      .getAuthorizeUrl({ redirectUri: REDIRECT_URI, state: 'test-state' })
      .then(() => null)
      .catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('PUBLIC_IDENTITY_PROVIDER_CLIENT_ID');
    expect((error as Error).message).not.toContain('test.idura.broker');
    // Points at the canonical env file, which is the actual remedy.
    expect((error as Error).message).toContain('.env');
  });
});
