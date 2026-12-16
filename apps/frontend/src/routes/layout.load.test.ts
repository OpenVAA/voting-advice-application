/**
 * The root universal load forwards the analytics projection. A present universal load hands on only what it returns, so a projection it forgets reads as inactive in every app and sends nothing, with no error.
 *
 * In the browser it also applies the project's default locale the server load returned; on the server it leaves the default to the hooks. On both it replaces the translation overrides with the ones it loaded, so an override the project no longer has is not served.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearOverrides, getDefaultLocale, locales, setDefaultLocale, t } from '#lib/i18n/index.ts';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';

const customization = vi.hoisted(() => ({ current: {} as Record<string, unknown> | Error }));

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({
    getAppCustomization: async () => {
      if (customization.current instanceof Error) throw customization.current;
      return customization.current;
    },
    getAppSettings: async () => ({}),
    getElectionData: async () => [],
    getConstituencyData: async () => ({ groups: [], constituencies: [] })
  }),
  createSupabaseUniversalClient: vi.fn(() => ({}))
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

function runLoad(defaultLocale: string) {
  return load({
    data: { supabaseCookies: [], analytics: { active: false }, defaultLocale },
    fetch: (async () => new Response()) as typeof fetch
  } as unknown as Parameters<typeof load>[0]);
}

describe('root universal load', () => {
  it('forwards the projection the server load returned', async () => {
    const analytics: AnalyticsProjection = { active: true, consentMode: 'free', visitIdMode: 'none' };

    const result = await load({
      data: { supabaseCookies: [], analytics },
      fetch: (async () => new Response()) as typeof fetch
    } as unknown as Parameters<typeof load>[0]);

    expect(result.analytics).toBe(analytics);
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
