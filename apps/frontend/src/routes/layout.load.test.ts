/**
 * The root universal load forwards the analytics projection. A present universal load hands on only what it returns, so a projection it forgets reads as inactive in every app and sends nothing, with no error.
 *
 * In the browser it also applies the project's default and offered locales the server load returned, before it builds any adapter; on the server it leaves both to the hooks. On both it replaces the translation overrides with the ones it loaded, so an override the project no longer has is not served.
 */

import { DataRoot } from '@openvaa/data';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearOverrides,
  getDefaultLocale,
  getProjectLocales,
  locales,
  setDefaultLocale,
  setProjectLocales,
  t
} from '#lib/i18n/index.ts';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type * as I18nModule from '#lib/i18n/index.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';

const customization = vi.hoisted(() => ({ current: {} as Record<string, unknown> | Error }));

const providers = vi.hoisted(() => ({ create: vi.fn() }));
/** The calls of the locale setters and the adapter factory, in the order they were made. */
const calls = vi.hoisted(() => ({ order: [] as Array<string> }));

vi.mock('#lib/i18n/index.ts', async (importOriginal) => {
  const original = await importOriginal<typeof I18nModule>();
  return {
    ...original,
    setDefaultLocale: vi.fn((...args: Parameters<typeof original.setDefaultLocale>) => {
      calls.order.push('setDefaultLocale');
      return original.setDefaultLocale(...args);
    }),
    setProjectLocales: vi.fn((...args: Parameters<typeof original.setProjectLocales>) => {
      calls.order.push('setProjectLocales');
      return original.setProjectLocales(...args);
    })
  };
});
const universalClient = vi.hoisted(() => ({ id: 'the-universal-client' }));

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: providers.create.mockImplementation(
    () => (
      calls.order.push('createDataProvider'),
      {
        getAppCustomization: async () => {
          if (customization.current instanceof Error) throw customization.current;
          return customization.current;
        },
        getAppSettings: async () => ({}),
        getElectionData: async () => [],
        getConstituencyData: async () => ({ groups: [], constituencies: [] })
      }
    )
  ),
  createSupabaseUniversalClient: vi.fn(() => universalClient)
}));

const environment = vi.hoisted(() => ({ browser: false }));
vi.mock('#lib/paraglide/messages.js', () => ({
  'dynamic.appName': () => 'Compiled name'
}));

vi.mock('$app/env', () => ({
  get browser() {
    return environment.browser;
  },
  dev: true,
  building: false,
  version: 'test'
}));

const { load } = await import('./+layout');

/** The project the root server load returned. */
const PROJECT = '00000000-0000-0000-0000-000000000001';

function runLoad(defaultLocale: string, projectId: string | null = PROJECT, offered: ReadonlyArray<string> = locales) {
  return load({
    data: {
      supabaseCookies: [],
      analytics: { active: false },
      localeRouting: { defaultLocale, locales: offered },
      projectId
    },
    fetch: (async () => new Response()) as typeof fetch
  } as unknown as Parameters<typeof load>[0]);
}

describe('root universal load', () => {
  it('forwards the projection the server load returned', async () => {
    const analytics: AnalyticsProjection = {
      active: true,
      consentMode: 'free',
      visitIdMode: 'none',
      researchPriorConsent: false
    };

    const result = await load({
      data: { supabaseCookies: [], analytics, projectId: PROJECT },
      fetch: (async () => new Response()) as typeof fetch
    } as unknown as Parameters<typeof load>[0]);

    expect(result.analytics).toBe(analytics);
  });

  it.each([PROJECT, null])('forwards the preview the server load returned, with the project %s', async (projectId) => {
    const appPreview = { by: 'grant', voterAppOpenWithoutPreview: false };

    const result = await load({
      data: {
        supabaseCookies: [],
        analytics: { active: false },
        localeRouting: { defaultLocale: getDefaultLocale(), locales },
        projectId,
        appPreview
      },
      fetch: (async () => new Response()) as typeof fetch
    } as unknown as Parameters<typeof load>[0]);

    expect(result.appPreview).toBe(appPreview);
  });
});

describe('the default locale', () => {
  const fallback = getDefaultLocale();
  const other = locales.find((locale) => locale !== fallback)!;

  afterEach(() => {
    environment.browser = false;
    setDefaultLocale(null);
  });

  it('is applied in the browser', async () => {
    environment.browser = true;
    await runLoad(other);

    expect(getDefaultLocale()).toBe(other);
  });

  it('is left to the hooks on the server', async () => {
    await runLoad(other);

    expect(getDefaultLocale()).toBe(fallback);
  });
});

describe("the project's offered locales", () => {
  const fallback = getDefaultLocale();
  const other = locales.find((locale) => locale !== fallback)!;

  afterEach(() => {
    environment.browser = false;
    setDefaultLocale(null);
    setProjectLocales(null);
    calls.order.length = 0;
    vi.mocked(setDefaultLocale).mockClear();
    vi.mocked(setProjectLocales).mockClear();
  });

  it('are applied in the browser with the default, both before any adapter is built', async () => {
    environment.browser = true;
    calls.order.length = 0;
    await runLoad(other, PROJECT, [other]);

    expect(setProjectLocales).toHaveBeenCalledWith([other]);
    expect(setDefaultLocale).toHaveBeenCalledWith(other);
    expect(getProjectLocales()).toEqual([other]);
    const firstAdapter = calls.order.indexOf('createDataProvider');
    expect(firstAdapter).toBeGreaterThan(-1);
    expect(calls.order.indexOf('setProjectLocales')).toBeGreaterThan(-1);
    expect(calls.order.indexOf('setProjectLocales')).toBeLessThan(firstAdapter);
    expect(calls.order.indexOf('setDefaultLocale')).toBeLessThan(firstAdapter);
  });

  it('are left to the hooks on the server, with the default', async () => {
    calls.order.length = 0;
    await runLoad(other, PROJECT, [other]);

    expect(setProjectLocales).not.toHaveBeenCalled();
    expect(setDefaultLocale).not.toHaveBeenCalled();
    expect(getProjectLocales()).toEqual(locales);
  });
});

describe('the translation overrides', () => {
  const KEY = 'dynamic.appName' as TranslationKey;

  afterEach(() => {
    environment.browser = false;
    customization.current = {};
    clearOverrides();
  });

  for (const browser of [false, true]) {
    describe(browser ? 'in the browser' : 'on the server', () => {
      it('are served while the project has them', async () => {
        environment.browser = browser;
        customization.current = { translationOverrides: { dynamic: { appName: 'Overridden name' } } };
        await runLoad(getDefaultLocale());

        expect(t(KEY)).toBe('Overridden name');
      });

      it('give way to the compiled message once the project no longer has them', async () => {
        environment.browser = browser;
        customization.current = { translationOverrides: { dynamic: { appName: 'Overridden name' } } };
        await runLoad(getDefaultLocale());
        customization.current = {};
        await runLoad(getDefaultLocale());

        expect(t(KEY)).toBe('Compiled name');
      });

      it('give way to the compiled message when the customization fails to load', async () => {
        environment.browser = browser;
        customization.current = { translationOverrides: { dynamic: { appName: 'Overridden name' } } };
        await runLoad(getDefaultLocale());
        customization.current = new Error('down');
        await runLoad(getDefaultLocale());

        expect(t(KEY)).toBe('Compiled name');
      });
    });
  }
});

describe("the request's project", () => {
  afterEach(() => {
    providers.create.mockClear();
    customization.current = {};
    clearOverrides();
  });

  it('builds every adapter for it and forwards it', async () => {
    const result = await runLoad(getDefaultLocale());

    expect(providers.create).toHaveBeenCalled();
    for (const [source] of providers.create.mock.calls) expect(source).toMatchObject({ projectId: PROJECT });
    expect(result.projectId).toBe(PROJECT);
  });

  it('builds no adapter for a request that names none, and returns the empty payload', async () => {
    customization.current = { translationOverrides: { dynamic: { appName: 'Overridden name' } } };
    await runLoad(getDefaultLocale());
    providers.create.mockClear();
    const analytics = { active: false };

    const result = await load({
      data: {
        supabaseCookies: [],
        analytics,
        localeRouting: { defaultLocale: getDefaultLocale(), locales },
        projectId: null
      },
      fetch: (async () => new Response()) as typeof fetch
    } as unknown as Parameters<typeof load>[0]);

    expect(providers.create).not.toHaveBeenCalled();
    // The root layout provides the payload's data to the data root on every page, the projectless ones included.
    const dataRoot = new DataRoot();
    expect(() => {
      dataRoot.provideElectionData(result.electionData);
      dataRoot.provideConstituencyData(result.constituencyData);
    }).not.toThrow();
    expect(result).toEqual({
      projectId: null,
      supabaseClient: universalClient,
      appCustomizationData: {},
      appSettingsData: {},
      electionData: [],
      constituencyData: { groups: [], constituencies: [] },
      analytics
    });
    expect(result.supabaseClient).toBe(universalClient);
    expect(t('dynamic.appName' as TranslationKey)).toBe('Compiled name');
  });
});
