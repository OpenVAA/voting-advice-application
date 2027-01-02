/**
 * Load data used by the whole app:
 * - translations (via Paraglide -- compiled, no loading needed)
 * - `AppSettings`
 * - `AppCustomization`
 * - `ElectionData`
 * - `ConstituencyData`
 *
 * All data is awaited before returning to ensure SvelteKit serializes it for the client (instead of streaming promises which can cause hydration issues in Svelte 5 legacy mode).
 *
 * ## This is also where the app's isomorphic Supabase client is built, once per pass
 *
 * A universal load runs on the server and in the browser and has no `event`, so it cannot reach the per-request cookie-bearing client on `event.locals`. `routes/+layout.server.ts` hands down the request's Supabase auth cookies — the only form that survives a server load's serialization requirement — and this file rebuilds a real client from them. Returning a live client from HERE is legal precisely because a universal load's return value is NOT serialized and may carry custom classes; the same value could not have been returned from the server load. TWO nested universal loads take the finished client from `await parent()` — `routes/(voters)/nominations/+layout.ts` and `routes/admin/[[project=uuid]]/(protected)/+layout.ts` — and both await `parent()` unconditionally for other data, so neither pays for the client. The other three rebuild their own from their own `+layout.server.ts`, because taking the client from `parent()` SERIALISES a nested read behind this load's four round-trips; the cost accepted for that is a reconstruction per server-load boundary rather than per request.
 */
import { createDataProvider, createSupabaseUniversalClient } from '#lib/api/dataProvider.ts';
import { setDefaultLocale, setProjectLocales } from '#lib/i18n/index.ts';
import { clearOverrides, setOverrides } from '#lib/i18n/overrides.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { browser } from '$app/env';
import type { DynamicSettings } from '@openvaa/app-shared';

export async function load({ data, fetch }) {
  // The browser's `#lib/i18n`, and every adapter built after these lines, follow the project's default and offered locales; on the server the hooks have already put both in the request's i18n scope. Neither is forwarded: both live in `#lib/i18n`.
  if (browser) {
    setDefaultLocale(data.localeRouting.defaultLocale);
    setProjectLocales(data.localeRouting.locales);
  }
  const lang = getLocale();
  const supabaseClient = createSupabaseUniversalClient({ fetch, cookies: data.supabaseCookies });

  // A deployment-host request that names no project builds no adapter: its pages (the Admin App's login and recovery pages, the confirm page) read no project data, and the root layout admits the empty payload. The client is still forwarded, because building it needs no project and the Admin App's refusal signs the caller out through it.
  if (data.projectId === null) {
    clearOverrides();
    return {
      projectId: null,
      // Forwarded for the same reason as the members of the payload below.
      supabaseClient,
      appCustomizationData: {},
      // reason: a stored layer is a deep partial of the settings, and the merge over the shipped defaults fills an empty one.
      appSettingsData: {} as DynamicSettings,
      electionData: [],
      constituencyData: { groups: [], constituencies: [] },
      analytics: data.analytics,
      appPreview: data.appPreview
    };
  }

  // `locale` is set ONCE here so every read below inherits the request's language; each method's own `options.locale` remains an override. Without it, `this.locale` would be `''` on every adapter in production.
  const dataProvider = createDataProvider({ fetch, client: supabaseClient, locale: lang, projectId: data.projectId });

  // Load app customization first, because it may contain translation overrides
  const appCustomizationData = await dataProvider.getAppCustomization({ locale: lang }).catch((e) => e);

  // Replace the translation overrides with this load's: in the request's i18n scope on the server, in the tab's in the browser. They are cleared first, so an override the project no longer has, or a customization that failed to load, leaves the compiled message.
  clearOverrides();
  if (appCustomizationData && !(appCustomizationData instanceof Error)) {
    const overrides = appCustomizationData.translationOverrides;
    if (overrides) setOverrides(lang, overrides, appCustomizationData.translationOverrideLocales);
  }

  // Await all remaining data in parallel
  const [appSettingsData, electionData, constituencyData] = await Promise.all([
    dataProvider.getAppSettings().catch((e) => e),
    dataProvider.getElectionData({ locale: lang }).catch((e) => e),
    dataProvider.getConstituencyData({ locale: lang }).catch((e) => e)
  ]);

  return {
    // ⚠ FORWARDED DELIBERATELY. The presence of this file suppresses the automatic pass-through — a missing `+layout.ts` behaves as `({ data }) => data`, but a present one hands on only what it explicitly returns, so anything omitted here vanishes for every descendant in the app. The cookie array is deliberately NOT forwarded: no descendant needs it, and it is consumed one line above to build the client. There is no `session` to forward: the root server load returns none, because a `Session` carries a refresh token and everything a server load returns is serialised into the HTML; `authContext`'s `page.data.session` comes from `admin/+layout.server.ts` and `contestant/+layout.server.ts`, and a session published app-wide would flip that read on voter routes.
    supabaseClient,
    appCustomizationData,
    appSettingsData,
    electionData,
    constituencyData,
    // Forwarded for the same reason as the members above; a projection dropped here reads as inactive in every app.
    analytics: data.analytics,
    // Forwarded for the same reason: the nested universal loads that take their client from `parent()` build their adapters for this project.
    projectId: data.projectId,
    // Forwarded for the same reason: the root layout lets a previewer past the maintenance page and shows the Preview button.
    appPreview: data.appPreview
  };
}
