/**
 * The root server load hands the browser the analytics projection and nothing more: exactly three members, and neither the provider's name nor its key anywhere in what it returns. Beside it go the Supabase cookies, the project's default and offered locales the locale handle applied and the request's project.
 *
 * The configuration is resolved at module scope, so each case resets the module registry, mocks the private environment and imports the load afresh.
 *
 * The load reads the `project` route param, which makes SvelteKit rerun it when the Admin App's URL names another project, and reads nothing of the URL. Read-recording proxies over `params` and `url` hold it to both.
 *
 * @vitest-environment node
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { INACTIVE_PROJECTION } from '#lib/analytics/modes.ts';

/** A key value planted to prove it never reaches the hydration payload. */
const PLANTED_KEY = 'phc_planted_zz9';

/** The default locale the hooks put on `locals`, passed through as is. */
const LOCALS_DEFAULT_LOCALE = 'the-applied-default';

/** The offered locales the hooks put on `locals`, passed through as is. */
const LOCALS_LOCALES = ['the-applied-default', 'another-offered-locale'];

/** The project the resolution handle put on `locals`. */
const LOCALS_PROJECT = '00000000-0000-0000-0000-000000000001';

/**
 * Import the root server load against the given private environment and call it with one Supabase cookie and one unrelated cookie.
 *
 * @param privateEnv - The private environment the load's configuration is resolved from.
 * @param locals - The project and the host class the resolution handle put on `locals`.
 * @returns What the load returned.
 */
async function runLoad(
  privateEnv: Record<string, string>,
  locals: { projectId: string | undefined; hostClass?: App.Locals['hostClass'] } = { projectId: LOCALS_PROJECT },
  extra: { params?: Record<string, string>; url?: URL } = {}
) {
  vi.resetModules();
  vi.doMock('#lib/server/privateEnv.ts', () => ({ env: privateEnv }));
  vi.doMock('#lib/api/dataProvider.ts', () => ({ SUPABASE_COOKIE_PREFIX: 'sb-' }));
  const { load } = await import('./+layout.server');
  return load({
    params: extra.params ?? {},
    url: extra.url ?? new URL('http://localhost/'),
    locals: {
      defaultLocale: LOCALS_DEFAULT_LOCALE,
      locales: LOCALS_LOCALES,
      projectId: locals.projectId,
      hostClass: locals.hostClass ?? 'single'
    },
    cookies: {
      getAll: () => [
        { name: 'sb-test-auth-token', value: 'cookie-value' },
        { name: 'oidc_state', value: 'not-for-the-payload' }
      ]
    }
  } as unknown as Parameters<typeof load>[0]);
}

afterEach(() => {
  vi.doUnmock('#lib/server/privateEnv.ts');
  vi.doUnmock('#lib/api/dataProvider.ts');
});

describe('root server load', () => {
  it('returns the projection of a configured provider, with three members and neither the provider nor the key', async () => {
    const result = await runLoad({ ANALYTICS_PROVIDER: 'posthog', ANALYTICS_POSTHOG_KEY: PLANTED_KEY });

    expect(result.analytics).toEqual({ active: true, consentMode: 'gated', visitIdMode: 'memory' });
    expect(Object.keys(result.analytics)).toHaveLength(3);
    const serialised = JSON.stringify(result);
    expect(serialised).not.toContain('posthog');
    expect(serialised).not.toContain(PLANTED_KEY);
  });

  it.each([
    ['names a project', LOCALS_PROJECT],
    ['names none', undefined]
  ])(
    'returns the inactive projection on the deployment host with a configured provider, when the request %s',
    async (_, projectId) => {
      const result = await runLoad(
        { ANALYTICS_PROVIDER: 'posthog', ANALYTICS_POSTHOG_KEY: PLANTED_KEY },
        { projectId, hostClass: 'deployment' }
      );

      expect(result.analytics).toEqual(INACTIVE_PROJECTION);
    }
  );

  it('returns the inactive projection with an empty private environment', async () => {
    const result = await runLoad({});

    expect(result.analytics).toEqual(INACTIVE_PROJECTION);
  });

  it('still returns only the Supabase cookies, the default and offered locales and the project beside the projection', async () => {
    const result = await runLoad({});

    expect(result).toEqual({
      supabaseCookies: [{ name: 'sb-test-auth-token', value: 'cookie-value' }],
      analytics: INACTIVE_PROJECTION,
      defaultLocale: LOCALS_DEFAULT_LOCALE,
      locales: LOCALS_LOCALES,
      projectId: LOCALS_PROJECT
    });
  });

  it("returns the project's offered locales the locale handle put on locals, beside its default", async () => {
    const result = await runLoad({});

    expect(result.locales).toEqual(LOCALS_LOCALES);
    expect(result.defaultLocale).toBe(LOCALS_DEFAULT_LOCALE);
    expect(result.projectId).toBe(LOCALS_PROJECT);
  });

  it("returns the request's project", async () => {
    expect((await runLoad({})).projectId).toBe(LOCALS_PROJECT);
  });

  it('returns a `null` project for a request that names none', async () => {
    expect((await runLoad({}, { projectId: undefined })).projectId).toBeNull();
  });
});

/**
 * Wrap `target` in a proxy that records the name of every property read off it.
 *
 * @param target - The object to watch.
 * @returns The proxy and the names read through it, in order.
 */
function recording<TTarget extends object>(target: TTarget): { proxy: TTarget; reads: Array<string> } {
  const reads: Array<string> = [];
  const proxy = new Proxy(target, {
    get(inner, prop) {
      if (typeof prop === 'string') reads.push(prop);
      const value = Reflect.get(inner, prop, inner);
      return typeof value === 'function' ? value.bind(inner) : value;
    }
  });
  return { proxy, reads };
}

describe('root server load: what it tracks', () => {
  const NAMED_PROJECT = '00000000-0000-0000-0000-000000000002';

  it('reads the project route param, so a switch of the named project reruns it', async () => {
    const params = recording<Record<string, string>>({ project: NAMED_PROJECT });
    await runLoad({}, undefined, { params: params.proxy });
    expect(params.reads).toContain('project');
  });

  it('reads no property of the URL', async () => {
    const url = recording(new URL(`http://localhost/admin/${NAMED_PROJECT}/questions`));
    await runLoad({}, undefined, { params: { project: NAMED_PROJECT }, url: url.proxy });
    expect(url.reads).toEqual([]);
  });

  it('returns the same members whatever project the URL names', async () => {
    const result = await runLoad({}, undefined, { params: { project: NAMED_PROJECT } });
    expect(Object.keys(result).sort()).toEqual([
      'analytics',
      'defaultLocale',
      'locales',
      'projectId',
      'supabaseCookies'
    ]);
    expect(result.projectId).toBe(LOCALS_PROJECT);
  });

  it('the recording proxy records a read (control)', () => {
    const url = recording(new URL('http://localhost/admin'));
    void url.proxy.pathname;
    expect(url.reads).toEqual(['pathname']);
  });
});
