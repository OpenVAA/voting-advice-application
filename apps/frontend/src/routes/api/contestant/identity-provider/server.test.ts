/**
 * The identity-provider registration endpoint hands the registration the requesting project's locales: the locales a name may have text in are the project's offered ones and the locale a name must have text in is the project's default, both read for the request.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityProviderRegistrationDeps } from '#lib/server/contestant/identityProviderRegistration.ts';

const mocks = vi.hoisted(() => ({
  handleIdentityProviderRegistration: vi.fn(),
  createDataWriter: vi.fn()
}));

vi.mock('#lib/server/contestant/identityProviderRegistration.ts', () => ({
  handleIdentityProviderRegistration: mocks.handleIdentityProviderRegistration
}));
vi.mock('#lib/api/dataWriter.ts', () => ({ createDataWriter: mocks.createDataWriter }));
vi.mock('#lib/api/dataProvider.ts', () => ({ createDataProvider: vi.fn() }));

const { POST } = await import('./+server');
const { getDefaultLocale, setDefaultLocale, setProjectLocales } = await import('#lib/i18n/init.ts');
const { runInI18nScope } = await import('#lib/server/i18n/requestScope.ts');

/** Run a callback inside an i18n scope holding a project's default and offered locales. */
function inProject<TResult>(defaultLocale: string, locales: Array<string> | null, callback: () => TResult): TResult {
  return runInI18nScope({ overrides: {} }, () => {
    setDefaultLocale(defaultLocale);
    setProjectLocales(locales);
    return callback();
  });
}

/** Post to the endpoint and answer the locales it handed the registration, which the stubbed registration echoes as its body. */
async function depsOfPost(): Promise<Pick<IdentityProviderRegistrationDeps, 'defaultLocale' | 'supportedLocales'>> {
  const event = {
    request: new Request('http://localhost/api/contestant/identity-provider', { method: 'POST' }),
    locals: { currentLocale: 'fi', safeGetSession: vi.fn() },
    cookies: { delete: vi.fn() },
    fetch: vi.fn(),
    url: new URL('http://localhost/api/contestant/identity-provider')
  };
  const response = await POST(event as unknown as Parameters<typeof POST>[0]);
  return response.json();
}

beforeEach(() => {
  mocks.handleIdentityProviderRegistration.mockReset();
  mocks.handleIdentityProviderRegistration.mockImplementation(
    async (_request: Request, { defaultLocale, supportedLocales }: IdentityProviderRegistrationDeps) => ({
      status: 200,
      body: { defaultLocale, supportedLocales }
    })
  );
  mocks.createDataWriter.mockReset();
  // The writer takes the request's default locale when it is built, as the Supabase adapter does.
  mocks.createDataWriter.mockImplementation(() => ({ defaultLocale: getDefaultLocale() }));
});

describe('the identity-provider registration endpoint', () => {
  it("hands the registration the requesting project's offered locales and its default", async () => {
    const deps = await inProject('fi', ['fi', 'en'], depsOfPost);
    expect(deps.supportedLocales).toEqual(['fi', 'en']);
    expect(deps.defaultLocale).toBe('fi');
  });

  it('reads the locales of each request in its own scope', async () => {
    const [subset, pool] = await Promise.all([
      inProject('fi', ['fi', 'en'], depsOfPost),
      inProject('en', null, depsOfPost)
    ]);
    expect(subset.supportedLocales).toEqual(['fi', 'en']);
    expect(pool.supportedLocales).toEqual(['en', 'fi', 'sv']);
  });
});
