/**
 * Source-level guard over `index.ts`'s environment READ SITES.
 *
 * `index.ts` cannot be imported by vitest — it imports `jose` through an `npm:` specifier, which only Deno resolves, and its client comes from `_shared/clients.ts`, which does the same for `@supabase/supabase-js`. So the property asserted here ("every required variable is read through a guard that names it when unset") is asserted against the module's SOURCE TEXT, the way this repository already gates call shapes it cannot execute (`scripts/assert-project-scoped-queries.mjs`).
 *
 * Why this exists: a required variable read as `Deno.env.get(...)!` throws incidentally when it is unset -- a `SyntaxError` from `JSON.parse(undefined)`, a `TypeError` from `new URL(undefined)` -- so an operator with a half-configured deployment gets an error naming neither the variable nor configuration as the cause, and the function cannot tell that failure from an outage. Every required read goes through `requireEnv`, and this file is what keeps it so. It also pins the whole set of variables the function reads.
 *
 * The assertions are deliberately about the read site rather than about runtime behaviour, because the runtime behaviour of an unset variable is exactly what cannot be exercised from here.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const INDEX_SOURCE = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');

/**
 * The variables whose absence must produce `ERR_ENV_UNCONFIGURED` naming the variable.
 *
 * `IDENTITY_CALLBACK_SERVER_SECRET` is NOT here: it is handed to `presentsServerCredential`, which guards it, asserted separately below.
 *
 * `IDENTITY_PROVIDER_CLIENT_ID` and `IDENTITY_PROVIDER_ISSUER` are NOT here: they are required too, but they are bound by `requireVerifyClaimBinding` (which throws `ERR_AUDIENCE_UNCONFIGURED` / `ERR_ISSUER_UNCONFIGURED`), asserted separately below.
 *
 * `SUPABASE_URL` and the API keys are NOT here: the function reads none of them itself. Its admin client comes from `secretClient` in `_shared/clients.ts`, which reads the platform's address and takes the secret key from `_shared/apiKeys.ts`, which throws naming the variables when no key can be read.
 */
const REQUIRE_ENV_GUARDED = [
  'IDENTITY_PROVIDER_TYPE',
  'IDENTITY_PROVIDER_DECRYPTION_JWKS',
  'IDENTITY_PROVIDER_JWKS_URI'
] as const;

/** The server's secret, read where it is handed to `presentsServerCredential`, which reads it through `requireEnv` (asserted in `_shared/serverCredential.test.ts`). */
const SERVER_SECRET = 'IDENTITY_CALLBACK_SERVER_SECRET';

const CLAIM_BINDING_GUARDED = ['IDENTITY_PROVIDER_CLIENT_ID', 'IDENTITY_PROVIDER_ISSUER'] as const;

/** The name of every `Deno.env.get('<name>')` read in the source. */
function readNames(): Array<string> {
  return Array.from(
    new Set(Array.from(INDEX_SOURCE.matchAll(/Deno\.env\.get\('([A-Z_]+)'\)/g)).map((m) => m[1]))
  ).sort();
}

describe('identity-callback env read sites', () => {
  it.each(REQUIRE_ENV_GUARDED)('reads %s through requireEnv', (name) => {
    expect(INDEX_SOURCE).toContain(`requireEnv('${name}'`);
  });

  it.each([...REQUIRE_ENV_GUARDED, SERVER_SECRET])('does not read %s with a non-null assertion', (name) => {
    // The shape this guard exists to forbid: `Deno.env.get('X')!`, which discards the unset case and lets the failure surface as whatever the next expression happens to throw.
    expect(INDEX_SOURCE).not.toContain(`Deno.env.get('${name}')!`);
  });

  it.each(CLAIM_BINDING_GUARDED)('passes %s into requireVerifyClaimBinding rather than asserting it', (name) => {
    expect(INDEX_SOURCE).not.toContain(`Deno.env.get('${name}')!`);
    expect(INDEX_SOURCE).toContain(`Deno.env.get('${name}')`);
  });

  it('binds both verification claims through the one guard on the path to jwtVerify', () => {
    expect(INDEX_SOURCE).toContain('requireVerifyClaimBinding(');
  });

  it("reads the identity provider's variables and the server's secret, and nothing else", () => {
    expect(readNames()).toEqual([...REQUIRE_ENV_GUARDED, SERVER_SECRET, ...CLAIM_BINDING_GUARDED].sort());
  });

  it('builds its admin client with the secret key through the shared client factory, unguarded', () => {
    expect(INDEX_SOURCE).toMatch(/import \{[^}]*\bsecretClient\b[^}]*\} from '\.\.\/_shared\/clients\.ts';/);
    expect(INDEX_SOURCE).toMatch(/\bsupabaseAdmin\s*=\s*secretClient\(\s*\)/);
    expect(INDEX_SOURCE).not.toMatch(/\b(createClient|publishableClient)\(/);
    expect(INDEX_SOURCE).not.toMatch(/requireEnv\(\s*'SUPABASE_/);
  });

  it('reads no site origin', () => {
    expect(INDEX_SOURCE).not.toContain("'SITE_URL'");
  });

  it('reads no project from its environment: the project is the one the request names', () => {
    expect(INDEX_SOURCE).not.toContain('PUBLIC_PROJECT_ID');
  });

  it("reads the server's secret once, as the configured value handed to presentsServerCredential", () => {
    const reads = INDEX_SOURCE.split(`Deno.env.get('${SERVER_SECRET}')`).length - 1;
    expect(reads).toBe(1);
    expect(INDEX_SOURCE).toMatch(
      new RegExp(
        `presentsServerCredential\\(\\s*req\\.headers\\.get\\(SERVER_CREDENTIAL_HEADER\\),\\s*Deno\\.env\\.get\\('${SERVER_SECRET}'\\)\\s*\\)`
      )
    );
    expect(INDEX_SOURCE).not.toContain(`requireEnv('${SERVER_SECRET}'`);
  });

  /**
   * Non-vacuity control. The two assertions above are `toContain` / `not.toContain` over a file read at import time; if the read silently produced an empty string they would both pass for every name and this suite would be a clean bill over nothing. Pin the source as non-empty and as actually being the module under test.
   */
  it('read a non-empty index.ts, so the assertions above are not vacuous', () => {
    expect(INDEX_SOURCE.length).toBeGreaterThan(1000);
    expect(INDEX_SOURCE).toContain('Provider-Agnostic Identity Callback Edge Function');
  });
});
