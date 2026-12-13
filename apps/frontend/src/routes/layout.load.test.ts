/**
 * The root universal load forwards the analytics projection. A present universal load hands on only what it returns, so a projection it forgets reads as inactive in every app and sends nothing, with no error.
 *
 * In the browser it also applies the project's default locale the server load returned; on the server it leaves the default to the hooks.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDefaultLocale, locales, setDefaultLocale } from '#lib/i18n/index.ts';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';

vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider: () => ({
    getAppCustomization: async () => ({}),
    getAppSettings: async () => ({}),
    getElectionData: async () => [],
    getConstituencyData: async () => ({ groups: [], constituencies: [] })
  }),
  createSupabaseUniversalClient: vi.fn(() => ({}))
}));

const environment = vi.hoisted(() => ({ browser: false }));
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
