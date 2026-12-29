import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDefaultLocale, locales, setDefaultLocale } from '#lib/i18n/index.ts';
import { createDataProvider, resolveAdapterConfig } from './dataProvider';
import type { SupabaseDataProvider } from './adapters/supabase/dataProvider/supabaseDataProvider';
import type { AdapterSource } from './dataProvider';

/**
 * `resolveAdapterConfig`'s three arms are EXHAUSTIVE at runtime, not only in the type.
 *
 * The module argues at length that "a caller that supplies none does not compile" and that "a silent fallback is not something this type forbids by convention — it is something it cannot express". Were the third arm an unguarded `else` that never read the `browser: true` discriminant, anything reaching the function without `locals` and without `client` — an `as AdapterSource` cast, a JS consumer, a spread that dropped an `undefined` `client` key, a fourth arm added to the union without a branch — would silently receive the browser client. On the server that client is process-lifetime shared, which is the cross-request contamination that per-request adapters exist to prevent.
 *
 * The last case is the one that matters, and it is written against a deliberately malformed source because a well-typed one cannot express the state under test.
 */

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

const browserMocks = vi.hoisted(() => ({ client: { id: 'the-tab-singleton' } }));
vi.mock('#lib/supabase/browser.ts', () => ({
  createSupabaseBrowserClient: () => browserMocks.client
}));

/** The project the `locals` arm's cases name. */
const PROJECT = '00000000-0000-0000-0000-000000000001';

/** A stand-in client. Only its identity is ever asserted, so its shape is irrelevant. */
function fakeClient(id: string) {
  return { id } as unknown as never;
}

describe('resolveAdapterConfig — every arm is named, and the fourth is a throw', () => {
  it('takes the request-scoped client from the `locals` arm', () => {
    const client = fakeClient('per-request');
    const config = resolveAdapterConfig({ fetch: globalThis.fetch, locals: { supabase: client, projectId: PROJECT } });
    expect(config.client).toBe(client);
    expect(config.fetch).toBe(globalThis.fetch);
  });

  it("forwards the request's own verification from the `locals` arm, and no other arm carries one", () => {
    const client = fakeClient('per-request');
    const safeGetSession = vi.fn(async () => ({ session: null, user: null }));
    const config = resolveAdapterConfig({
      fetch: globalThis.fetch,
      locals: { supabase: client, safeGetSession, projectId: PROJECT }
    });
    expect(config.verifySession).toBe(safeGetSession);
    expect(resolveAdapterConfig({ fetch: globalThis.fetch, client, projectId: PROJECT }).verifySession).toBeUndefined();
    expect(
      resolveAdapterConfig({ fetch: globalThis.fetch, browser: true, projectId: PROJECT }).verifySession
    ).toBeUndefined();
  });

  it('takes the finished client from the `client` arm', () => {
    const client = fakeClient('from-parent');
    const config = resolveAdapterConfig({ fetch: globalThis.fetch, client, projectId: PROJECT });
    expect(config.client).toBe(client);
  });

  it('reads the `browser` discriminant rather than falling through to it', () => {
    const config = resolveAdapterConfig({ fetch: globalThis.fetch, browser: true, projectId: PROJECT });
    expect(config.client).toBe(browserMocks.client);
  });

  // `SupabaseAdapterConfig` declares these and the mixin reads them, so every arm must forward them: otherwise `this.locale` is permanently `''` in production and only the provider's own tests can reach the Finnish-extraction path.
  it('forwards the locales on every arm, so the mixin fallback is live rather than dead configuration', () => {
    const client = fakeClient('from-parent');
    expect(
      resolveAdapterConfig({ fetch: globalThis.fetch, client, projectId: PROJECT, locale: 'fi', defaultLocale: 'sv' })
    ).toMatchObject({
      locale: 'fi',
      defaultLocale: 'sv'
    });
    expect(
      resolveAdapterConfig({ fetch: globalThis.fetch, locals: { supabase: client, projectId: PROJECT }, locale: 'fi' })
    ).toMatchObject({ locale: 'fi' });
    expect(
      resolveAdapterConfig({ fetch: globalThis.fetch, browser: true, projectId: PROJECT, locale: 'fi' })
    ).toMatchObject({
      locale: 'fi'
    });
  });

  it('leaves both locales undefined when the caller names neither, and the adapter built from it falls back to #lib/i18n', () => {
    const source = { fetch: globalThis.fetch, client: fakeClient('from-parent'), projectId: PROJECT };
    const config = resolveAdapterConfig(source);
    expect(config.locale).toBeUndefined();
    expect(config.defaultLocale).toBeUndefined();
    const provider = createDataProvider(source) as SupabaseDataProvider;
    expect(provider.locale).toBe('');
    expect(provider.defaultLocale).toBe(getDefaultLocale());
  });

  describe('once the project default is applied', () => {
    afterEach(() => {
      setDefaultLocale(null);
    });

    it('gives the adapter built from every arm the applied default locale', () => {
      const other = locales.find((locale) => locale !== getDefaultLocale());
      expect(other).toBeDefined();
      setDefaultLocale(other);
      const client = fakeClient('from-parent');
      const sources: Array<AdapterSource> = [
        { fetch: globalThis.fetch, client, projectId: PROJECT },
        { fetch: globalThis.fetch, locals: { supabase: client, projectId: PROJECT } },
        { fetch: globalThis.fetch, browser: true, projectId: PROJECT }
      ];
      for (const source of sources) {
        expect(resolveAdapterConfig(source).defaultLocale).toBeUndefined();
        expect((createDataProvider(source) as SupabaseDataProvider).defaultLocale).toBe(other);
      }
    });

    it("keeps a caller's own default locale", () => {
      const other = locales.find((locale) => locale !== getDefaultLocale());
      setDefaultLocale(other);
      const own = locales.find((locale) => locale !== other);
      expect(
        resolveAdapterConfig({ fetch: globalThis.fetch, browser: true, projectId: PROJECT, defaultLocale: own })
          .defaultLocale
      ).toBe(own);
    });
  });

  describe("the request's project", () => {
    const P = '00000000-0000-0000-0000-0000000000aa';

    it('takes the project from the `locals` arm', () => {
      const config = resolveAdapterConfig({
        fetch: globalThis.fetch,
        locals: { supabase: fakeClient('r'), projectId: P }
      });
      expect(config.projectId).toBe(P);
    });

    it('builds no adapter for a `locals` source with no project', () => {
      expect(() =>
        resolveAdapterConfig({ fetch: globalThis.fetch, locals: { supabase: fakeClient('r'), projectId: undefined } })
      ).toThrow('No project for this request');
    });

    it('takes the project from the `client` and `browser` arms', () => {
      expect(resolveAdapterConfig({ fetch: globalThis.fetch, client: fakeClient('c'), projectId: P }).projectId).toBe(
        P
      );
      expect(resolveAdapterConfig({ fetch: globalThis.fetch, browser: true, projectId: P }).projectId).toBe(P);
    });

    it('passes a session-only `null` project on as `null` from the `client` and `browser` arms', () => {
      expect(
        resolveAdapterConfig({ fetch: globalThis.fetch, client: fakeClient('c'), projectId: null }).projectId
      ).toBeNull();
      expect(resolveAdapterConfig({ fetch: globalThis.fetch, browser: true, projectId: null }).projectId).toBeNull();
    });

    it("takes an explicit `null` project beside `locals`, over the request's own client", () => {
      const client = fakeClient('r');
      const config = resolveAdapterConfig({
        fetch: globalThis.fetch,
        locals: { supabase: client, projectId: undefined },
        projectId: null
      });
      expect(config.projectId).toBeNull();
      expect(config.client).toBe(client);
    });

    it('builds no adapter for a `locals` source given an `undefined` project beside a request with none', () => {
      expect(() =>
        resolveAdapterConfig({
          fetch: globalThis.fetch,
          locals: { supabase: fakeClient('r'), projectId: undefined },
          projectId: undefined
        })
      ).toThrow('No project for this request');
    });

    it('builds no adapter for a `locals` source whose request names a `null` project and which does not ask for one', () => {
      expect(() =>
        resolveAdapterConfig({
          fetch: globalThis.fetch,
          locals: { supabase: fakeClient('r'), projectId: null as unknown as undefined }
        })
      ).toThrow('No project for this request');
    });
  });

  it('throws on a source naming no client, instead of handing back the shared browser client', () => {
    // reason: this is exactly the state the union cannot express; the cast is the point of the case.
    const unnamed = { fetch: globalThis.fetch } as unknown as AdapterSource;
    expect(() => resolveAdapterConfig(unnamed)).toThrow('no client source named');
  });
});
