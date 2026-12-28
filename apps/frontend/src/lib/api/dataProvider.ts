import { createSupabaseBrowserClient } from '#lib/supabase/browser.ts';
import { SupabaseDataProvider } from './adapters/supabase/dataProvider/supabaseDataProvider';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  DataWriterConfig,
  SupabaseAdapterConfig,
  SupabaseDatabase
} from './adapters/supabase/supabaseAdapter.type';
import type { DataProvider } from './base/dataProvider.type';

// Routes may not import `#lib/supabase/universal` (the adapter-boundary lint rule bans it outside its allowlist), so the root `+layout.server.ts` and `+layout.ts` reach the cookie prefix and the universal client factory through these re-exports.
export type { UniversalCookie } from '#lib/supabase/universal.ts';
export { createSupabaseUniversalClient, SUPABASE_COOKIE_PREFIX } from '#lib/supabase/universal.ts';

// The code that deliberately runs without a session — the registration guard, the identity provider's endpoints and its error screen's load — reaches the named anonymous client through this re-export for the same reason. `grep -rn 'createSupabaseAnonClient'` lists every site that runs without a session.
export { createSupabaseAnonClient } from '#lib/supabase/anon.ts';

// The server's host memo asks which project a host serves through this re-export for the same reason, since `.rpc` is called only inside the adapter tree.
export { readProjectForHost } from './adapters/supabase/utils/projectForHost';

// The server's analytics memo reports the settings refusals the provider's public analytics read answers, once for each change, through this re-export for the same reason.
export { reportPublicAnalyticsRefusal } from './adapters/supabase/dataProvider/supabaseDataProvider';

// The admin job features reach the job client through this re-export for the same reason. `grep -rn 'createSupabaseJobClient'` lists every site that runs under a token of its own rather than the request's session.
export { createSupabaseJobClient } from '#lib/supabase/job.ts';

/**
 * The places an adapter's Supabase client can come from, one arm per runtime that reaches an adapter.
 *
 * Every arm names exactly one client source and no arm lacks one, so a caller that supplies no client does not compile instead of silently getting an anonymous client. A route that genuinely wants no session says so with `createSupabaseAnonClient` and passes the result through the `client` arm.
 *
 * - **`locals`**: a server load, form action or endpoint. `hooks.server.ts` builds one cookie-bearing client per request on `event.locals`, and this arm reads it. The read happens here rather than in the route because the adapter-boundary lint rule bans `locals.supabase` outside its allowlist, and the selector modules are on it. The arm also carries the request's own verification, `locals.safeGetSession`, which the writer reuses so that a request verifies its token once.
 * - **`client`**: a caller that holds a finished client. A universal load has no `event`, so it receives one from `await parent()`, built per pass with `createSupabaseUniversalClient`. A long-running admin job builds its own with `createSupabaseJobClient`, because the request's client stops being the right authority once the job outlives the response. The arms name where a client came from, not how long it lives, so a job needs no arm of its own.
 * - **`browser`**: a browser-only context. The client is the tab's singleton from `#lib/supabase/browser`: one client per tab means one auth listener and one cookie sync, while the adapters around it stay per call. The browser arm of `createSupabaseUniversalClient` returns the same singleton.
 *
 * Every arm also names the request's project, which comes from the project-resolution handle (`locals.projectId`), from the root data (`projectId` beside `client` in a universal load), from the page (`browser`) or from the caller's own question (memo readers, jobs). A `locals` source whose request names no project builds no adapter. Only a data writer may be built without a project, from a {@link DataWriterSource}.
 */
export type AdapterSource =
  | ({
      fetch: Fetch;
      locals: {
        supabase: SupabaseClient<SupabaseDatabase>;
        safeGetSession?: App.Locals['safeGetSession'];
        projectId: App.Locals['projectId'];
      };
      /** The project comes from `locals`; only a {@link DataWriterSource} may replace it, with `null`. */
      projectId?: never;
    } & AdapterLocales)
  | ({ fetch: Fetch; client: SupabaseClient<SupabaseDatabase>; projectId: string } & AdapterLocales)
  | ({ fetch: Fetch; browser: true; projectId: string } & AdapterLocales);

/**
 * The places a data writer's client can come from: every arm of {@link AdapterSource}, and each arm with a `null` project, for a page or request that names none. What such a writer serves is stated on `projectId` of {@link DataWriterConfig}.
 */
export type DataWriterSource =
  | AdapterSource
  | (Pick<Extract<AdapterSource, { locals: unknown }>, 'fetch' | 'locals'> & { projectId: null } & AdapterLocales)
  | ({ fetch: Fetch; client: SupabaseClient<SupabaseDatabase>; projectId: string | null } & AdapterLocales)
  | ({ fetch: Fetch; browser: true; projectId: string | null } & AdapterLocales);

/**
 * The locales an adapter extracts JSONB in, carried on every arm of {@link AdapterSource}.
 *
 * A caller that knows the request's language sets them once, at construction, and each read method's `options.locale` overrides them. Both are optional, because a caller that passes `{ locale }` to every read needs neither.
 */
type AdapterLocales = {
  /** The locale JSONB columns are extracted in when a read method names none. */
  locale?: string;
  /** The locale `getLocalized` falls back to when a column carries no entry for `locale`. When it is absent, the adapter mixin falls back to `getDefaultLocale()` from `#lib/i18n/index.ts`, the project's default locale. */
  defaultLocale?: string;
};

/**
 * Turn a named source into the configuration an adapter is constructed from.
 *
 * It lives in this module, and the other selectors import it, because it must both import `@supabase/supabase-js` types and read `.supabase`, and the adapter-boundary lint rule allows both only in the selector modules.
 *
 * {@link SupabaseAdapterConfig} requires the fetch, the client and the project, so every arm is a total answer: no configuration can be built without a client, and there is nothing for a fallback to fall back to.
 * @param source - The named client source.
 * @returns The configuration carrying that request's own fetch, its own client and its project, which is `null` only for a {@link DataWriterSource} that names none.
 * @throws When a `locals` source's request names no project and the source does not say so with a `null` one.
 */
export function resolveAdapterConfig(source: AdapterSource): SupabaseAdapterConfig;
export function resolveAdapterConfig(source: DataWriterSource): DataWriterConfig;
export function resolveAdapterConfig(source: DataWriterSource): DataWriterConfig {
  // Every arm forwards the same locales.
  const locales = { locale: source.locale, defaultLocale: source.defaultLocale };
  if ('locals' in source) {
    const projectId = source.projectId === null ? null : source.locals.projectId;
    if (source.projectId !== null && projectId == null)
      throw new Error('No project for this request: the request names no project, so no adapter is built for it.');
    return {
      ...locales,
      fetch: source.fetch,
      client: source.locals.supabase,
      verifySession: source.locals.safeGetSession,
      projectId: projectId ?? null
    };
  }
  const projectId = source.projectId;
  if ('client' in source) return { ...locales, fetch: source.fetch, client: source.client, projectId };
  // The browser arm is matched explicitly rather than reached by `else`. A source that names no client (through an `as AdapterSource` cast, a JS caller, a spread that dropped an `undefined` `client`, or a new arm without a branch here) would otherwise get the process-lifetime browser client and, on the server, share one session across requests. It reaches the throw instead.
  if ('browser' in source) return { ...locales, fetch: source.fetch, client: createSupabaseBrowserClient(), projectId };
  throw new Error('resolveAdapterConfig: no client source named. Pass { locals }, { client } or { browser: true }.');
}

/**
 * Obtain a `DataProvider` for one request.
 *
 * Every call returns a fresh instance, so a request that awaits cannot resume to find another request's client on its provider; `supabaseAdapter.concurrency.test.ts` covers this.
 * @param source - Where this request's client comes from.
 * @returns A provider nothing else holds a reference to.
 */
export function createDataProvider(source: AdapterSource): DataProvider {
  return new SupabaseDataProvider(resolveAdapterConfig(source));
}
