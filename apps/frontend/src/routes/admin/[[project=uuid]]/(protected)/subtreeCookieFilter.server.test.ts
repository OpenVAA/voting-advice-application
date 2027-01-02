/**
 * The two admin feature subtrees' own cookie-array server loaders (see phase 158).
 *
 * ## What these loads are for
 *
 * `routes/admin/[[project=uuid]]/(protected)/argument-condensation/+layout.ts` and its `question-info` sibling build their Supabase client from data they have SYNCHRONOUSLY, with no `parent()` await for the client. `parent()` does not resolve until the ROOT load has finished, and the root load makes four Supabase round-trips, so a client taken from it would SERIALISE both feature loads behind them. Each subtree's own `+layout.server.ts` — this spec's subject — is what supplies that data. `routes/(voters)/(located)/+layout.server.ts` is the in-tree analog of the shape.
 *
 * ## Why this spec exists, and what it would catch
 *
 * Everything a server load returns is serialised into the hydration payload in the HTML body. `cookies.getAll()` yields the request's WHOLE jar, which includes every cookie this application sets `httpOnly: true` — the two OIDC replay/CSRF guards, the identity provider's entity-type cookie, the identity provider's locale cookie and its arrival marker. Serialising any of those defeats the flag outright. The filter is therefore a data-protection boundary, and this spec is what makes it a checked one.
 *
 * ⚠ AN ABSENCE-ONLY ASSERTION PASSES TRIVIALLY AGAINST AN EMPTY ARRAY, and an empty array is exactly what a broken filter produces — a spelled prefix literal that stopped matching would empty it, `createServerClient` would find no session, and the server-rendered pass would silently go anonymous with no throw, no log and no failing test. Every case below therefore carries its POSITIVE CONTROL inside the same `expect`: the absences and the forwarded array are compared as one object, so a load that returned `[]` fails on the presence half. A stub load returning `{ supabaseCookies: [] }` passes every absence and fails every presence.
 *
 * ## ⚠ Why the prefix is INJECTED rather than read from the real constant
 *
 * Under this workspace's vitest configuration `SUPABASE_COOKIE_PREFIX` resolves to the three-character `'sb-'` FALLBACK, because `$app/env/public` supplies no `PUBLIC_SUPABASE_URL` in a unit run and `resolveSupabaseCookiePrefix` degrades rather than throwing (it is evaluated at module scope, and a throw there would take the SSR process down at server start). Against that fallback the decoy below — a name that begins with the vendor prefix but is NOT the storage key — genuinely matches, so a spec written against the ambient constant would pass in production and fail here, i.e. it would be environment-dependent. This project treats an intermittently-failing test as a defect, not as a flake to annotate.
 *
 * Mocking the module the loads import the constant FROM removes the environment from the question and makes a strictly STRONGER claim: the decoy case now fails unless the load actually reads `SUPABASE_COOKIE_PREFIX` at request time. A load that spelled `'sb-'` as a literal would ignore the injected storage key, forward the decoy, and be caught here: that is the fail-open shape this spec exists for.
 *
 * ## Both loads, from one file
 *
 * The two loads are byte-identical, and a spec that pinned only one would let the other drift into a second idiom for one problem. Every case runs against both.
 */

import { isHttpError } from '@sveltejs/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COOKIE } from '#lib/cookies/index.ts';
import { load as argumentCondensationUniversalLoad } from './argument-condensation/+layout';
import { load as argumentCondensationLoad } from './argument-condensation/+layout.server';
import { load as questionInfoUniversalLoad } from './question-info/+layout';
import { load as questionInfoLoad } from './question-info/+layout.server';

/**
 * The storage key injected in place of the real constant, in the production shape `@supabase/supabase-js` computes (`sb-${hostname.split('.')[0]}-auth-token`). Hoisted because `vi.mock`'s factory is lifted above every import and cannot close over an ordinary module-scope binding.
 */
const { STORAGE_KEY } = vi.hoisted(() => ({ STORAGE_KEY: 'sb-testproject-auth-token' }));

/** The provider factory the universal loads build with, spied for the project they name. */
const providers = vi.hoisted(() => ({
  create: vi.fn(() => ({ getQuestionData: async () => ({ questions: [] }) }))
}));

/** The project the resolution handle put on `locals`. */
const PROJECT = '00000000-0000-0000-0000-000000000001';

// The seam the two loads import the prefix through — `#lib/api/dataProvider`, never `#lib/supabase/universal`, because the adapter-boundary guard bans the direct module path at every route. Replacing the module here is what makes the decoy case below deterministic AND load-bearing; see the docstring's fourth section for the measurement behind it.
vi.mock('#lib/api/dataProvider.ts', () => ({
  SUPABASE_COOKIE_PREFIX: STORAGE_KEY,
  createDataProvider: providers.create,
  createSupabaseUniversalClient: () => ({ id: 'the-subtree-client' })
}));

/** One cookie as the request jar carries it. The real jar also carries `path` and friends; they are present here so the projection has something to drop. */
type RequestCookie = { name: string; value: string; path: string };

/** The shape either load is driven with. The two loads' generated event types are typed against DIFFERENT route ids, so neither is assignable to the other; this is the surface they genuinely share. */
type FakeEvent = {
  cookies: { getAll: () => Array<RequestCookie> };
  locals: { projectId: string | undefined };
  params: { project?: string };
};
type LoadFn = (
  event: FakeEvent
) => Promise<{ supabaseCookies: Array<{ name: string; value: string }>; projectId: string | null }>;
/** The surface either universal load touches. */
type UniversalLoadFn = (event: {
  data: { supabaseCookies: Array<{ name: string; value: string }>; projectId: string | null };
  fetch: typeof fetch;
}) => Promise<{ questionData: Promise<unknown> }>;

/**
 * Every cookie name this application CHOOSES, taken from the one registry that declares them rather than spelled here. A newly registered cookie fails the set assertion below instead of silently escaping the fixture jar.
 */
const APPLICATION_COOKIE_NAMES = Object.values(COOKIE);

/** A distinctive value per `httpOnly` cookie, so a leak is findable in the serialised payload by substring rather than only by key. */
function secretValueFor(name: string): string {
  return `HTTPONLY-SECRET-${name}-MUST-NOT-CROSS`;
}

/** The application's `httpOnly` cookies as they would arrive in a real admin request's jar. */
const httpOnlyJarEntries: Array<RequestCookie> = APPLICATION_COOKIE_NAMES.map((name) => ({
  name,
  value: secretValueFor(name),
  path: '/'
}));

/** The values that must never appear anywhere in what a load returns. */
const FORBIDDEN_VALUES = APPLICATION_COOKIE_NAMES.map(secretValueFor);

/** The auth-storage cookie, and the value the positive control looks for. */
const SENTINEL: RequestCookie = { name: STORAGE_KEY, value: 'the-session-blob', path: '/' };

/** A name beginning with the two-character vendor prefix that is NOT the auth storage key. Forwarding it would be the bare-`sb-` over-match the storage-key narrowing exists to close. */
const DECOY: RequestCookie = { name: 'sb-feature-flags', value: 'decoy-value', path: '/' };

/**
 * A request context exposing only the surface either load touches. Every call builds its own jar and its own object, so nothing is shared between invocations — which is what the concurrency case leans on.
 * @param jar - The cookies this request arrives with.
 * @param locals - The project the resolution handle put on `locals`.
 * @returns The fake event.
 */
function eventWithJar(
  jar: Array<RequestCookie>,
  locals: { projectId: string | undefined } = { projectId: PROJECT }
): FakeEvent {
  return { cookies: { getAll: () => jar }, locals, params: {} };
}

/**
 * The leak report the primary assertion compares. Returned as data rather than asserted piecemeal so the absences and the positive control land in ONE expectation.
 * @param supabaseCookies - What the load returned.
 * @returns The forbidden values that crossed, and the array that did.
 */
function report(supabaseCookies: Array<{ name: string; value: string }>) {
  const serialised = JSON.stringify(supabaseCookies);
  return {
    leaked: FORBIDDEN_VALUES.filter((secret) => serialised.includes(secret)),
    forwarded: supabaseCookies
  };
}

const LOADS: Array<[string, LoadFn]> = [
  ['argument-condensation', argumentCondensationLoad as unknown as LoadFn],
  ['question-info', questionInfoLoad as unknown as LoadFn]
];

describe('the registry this spec derives its forbidden set from', () => {
  it('declares exactly the cookies the fixture jar carries', () => {
    // If another cookie is registered, this fails and the fixture jar must grow with it, rather than the new cookie escaping the spec unnoticed. A new `httpOnly` cookie also joins `HTTP_ONLY_COOKIE_NAMES` in `tests/tests/specs/admin/admin-access.spec.ts`, the end-to-end copy of the names, which nothing checks against this list.
    expect([...APPLICATION_COOKIE_NAMES].sort()).toEqual([
      'identity_provider_arrival',
      'logout-deadline',
      'logout-pending',
      'oidc_entity_type',
      'oidc_intent',
      'oidc_locale',
      'oidc_nonce',
      'oidc_state',
      'openvaa-preview',
      'registered',
      'voter-session'
    ]);
  });

  it('names no cookie any reachable value of the prefix could admit', () => {
    // `resolveSupabaseCookiePrefix` returns `sb-${…}-auth-token` or, on an unparseable URL, the `'sb-'` fallback. Every value it can produce starts with `sb-`, so no registered application cookie is reachable by the filter under ANY environment — which is why the absences below are environment-independent even though the decoy case is not.
    expect(APPLICATION_COOKIE_NAMES.filter((name) => name.startsWith('sb-'))).toEqual([]);
  });
});

describe.each(LOADS)('%s subtree server load — the payload filter', (_feature, load) => {
  it('forwards exactly the auth-storage cookie, with the httpOnly values absent and the sentinel present in one expectation', async () => {
    const { supabaseCookies } = await load(eventWithJar([...httpOnlyJarEntries, SENTINEL, DECOY]));

    // ONE expectation, both halves. `leaked: []` alone would pass against `supabaseCookies: []`; `forwarded` is the positive control that makes the empty array fail. `toEqual` is exact on keys, so a forwarded `path` or `httpOnly` also fails here.
    expect(report(supabaseCookies)).toEqual({
      leaked: [],
      forwarded: [{ name: STORAGE_KEY, value: 'the-session-blob' }]
    });
  });

  it('forwards the chunked and PKCE companion cookies the client writes, and still nothing else', async () => {
    const chunked: Array<RequestCookie> = [
      { name: `${STORAGE_KEY}.0`, value: 'chunk-0', path: '/' },
      { name: `${STORAGE_KEY}.1`, value: 'chunk-1', path: '/' },
      { name: `${STORAGE_KEY}-code-verifier`, value: 'pkce', path: '/' }
    ];

    const { supabaseCookies } = await load(eventWithJar([...httpOnlyJarEntries, ...chunked, DECOY]));

    expect(report(supabaseCookies)).toEqual({
      leaked: [],
      forwarded: [
        { name: `${STORAGE_KEY}.0`, value: 'chunk-0' },
        { name: `${STORAGE_KEY}.1`, value: 'chunk-1' },
        { name: `${STORAGE_KEY}-code-verifier`, value: 'pkce' }
      ]
    });
  });

  it('excludes a decoy that begins with the vendor prefix but is not the storage key', async () => {
    // Non-vacuous by construction: the storage-key cookie is in the same jar, so an empty return fails this case too. A load that spelled `'sb-'` rather than reading the constant forwards the decoy and fails here.
    const { supabaseCookies } = await load(eventWithJar([DECOY, SENTINEL]));

    expect(supabaseCookies).toEqual([{ name: STORAGE_KEY, value: 'the-session-blob' }]);
  });

  it('returns an empty array, and does not throw, on an empty jar', async () => {
    await expect(load(eventWithJar([]))).resolves.toEqual({ supabaseCookies: [], projectId: PROJECT });
  });

  it('returns an empty array when the jar carries only httpOnly cookies', async () => {
    const { supabaseCookies } = await load(eventWithJar(httpOnlyJarEntries));

    expect(supabaseCookies).toEqual([]);
  });

  it('keeps two concurrent requests independent — neither jar contributes to the other payload', async () => {
    const jarA: Array<RequestCookie> = [{ name: STORAGE_KEY, value: 'request-a-session', path: '/' }];
    const jarB: Array<RequestCookie> = [{ name: STORAGE_KEY, value: 'request-b-session', path: '/' }];

    // Issued together rather than in sequence: the load holds no module-level state, and a load that did would be visible as one request's value appearing in the other's array.
    const [a, b] = await Promise.all([load(eventWithJar(jarA)), load(eventWithJar(jarB))]);

    expect({ a: a.supabaseCookies, b: b.supabaseCookies }).toEqual({
      a: [{ name: STORAGE_KEY, value: 'request-a-session' }],
      b: [{ name: STORAGE_KEY, value: 'request-b-session' }]
    });
  });
});

describe.each(LOADS)("%s subtree server load — the request's project", (_feature, load) => {
  it("returns the request's project beside the cookies", async () => {
    expect((await load(eventWithJar([SENTINEL]))).projectId).toBe(PROJECT);
  });

  it('returns a `null` project for a request that names none', async () => {
    expect((await load(eventWithJar([SENTINEL], { projectId: undefined }))).projectId).toBeNull();
  });

  it('reads the `project` param, so that SvelteKit reruns it when the URL names another project', async () => {
    const reads: Array<string | symbol> = [];
    const params = new Proxy<FakeEvent['params']>(
      {},
      {
        get(target, key, receiver) {
          reads.push(key);
          return Reflect.get(target, key, receiver);
        }
      }
    );
    await load({ ...eventWithJar([SENTINEL]), params });
    expect(reads).toEqual(['project']);
  });
});

const UNIVERSAL_LOADS: Array<[string, UniversalLoadFn]> = [
  ['argument-condensation', argumentCondensationUniversalLoad as unknown as UniversalLoadFn],
  ['question-info', questionInfoUniversalLoad as unknown as UniversalLoadFn]
];

describe.each(UNIVERSAL_LOADS)("%s subtree universal load — the request's project", (_feature, load) => {
  afterEach(() => {
    providers.create.mockClear();
  });

  it('builds its provider for the project its own server load returned', async () => {
    await load({ data: { supabaseCookies: [], projectId: PROJECT }, fetch: globalThis.fetch });

    expect(providers.create).toHaveBeenCalledWith(expect.objectContaining({ projectId: PROJECT }));
  });

  it('answers 404 and builds nothing for a request that names no project', async () => {
    const thrown = await load({ data: { supabaseCookies: [], projectId: null }, fetch: globalThis.fetch }).then(
      () => undefined,
      (e: unknown) => e
    );

    expect(isHttpError(thrown, 404)).toBe(true);
    expect(providers.create).not.toHaveBeenCalled();
  });
});

describe('the two subtree loads do not diverge', () => {
  it('returns deep-equal payloads for the same jar', async () => {
    const jar = [...httpOnlyJarEntries, SENTINEL, DECOY];

    const [argumentCondensation, questionInfo] = await Promise.all([
      (argumentCondensationLoad as unknown as LoadFn)(eventWithJar(jar)),
      (questionInfoLoad as unknown as LoadFn)(eventWithJar(jar))
    ]);

    // The byte-level half of this claim is a `diff` in the plan's verify block; this is the behavioural half, and it fails if one file is edited without the other.
    expect(argumentCondensation).toEqual(questionInfo);
    expect(argumentCondensation.supabaseCookies).toEqual([{ name: STORAGE_KEY, value: 'the-session-blob' }]);
  });
});
