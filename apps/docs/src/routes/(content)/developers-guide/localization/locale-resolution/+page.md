# Locale resolution

The locale of a request is resolved by Paraglide. The options are in [`apps/frontend/paraglide.options.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/paraglide.options.ts), which the Vite plugin and `paraglide:compile` share:

```ts
strategy: ['url', 'cookie', 'baseLocale'];
```

Paraglide tries the strategies in this order:

1. **`url`**: the locale prefix of the URL. The base locale, `en`, has no prefix; the other locales do, for example `/fi/results`. A deployment whose default locale is another one serves that locale without a prefix instead; see [Supported locales](/developers-guide/localization/supported-locales). A request for the base locale's own prefix, `/en/results` here or `/fi/results` on a Finnish-default build, is redirected (307) to the unprefixed address, so each page has one address per locale.
2. **`cookie`**: the locale stored in Paraglide's locale cookie.
3. **`baseLocale`**: the base locale, the default locale of `staticSettings.supportedLocales`. It is `en` in `project.inlang/settings.json`, and a deployment with another default gets a generated project with that one; see [Supported locales](/developers-guide/localization/supported-locales).

The browser's `Accept-Language` header is not one of the strategies, so it does not choose the locale.

## No locale route segment

The locale is not part of any route. Three hooks handle the prefix:

- `reroute` in [`src/hooks.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/hooks.ts) removes the prefix with Paraglide's `deLocalizeUrl` before SvelteKit matches the route, so `/fi/results` is served by the same route as `/results`.
- `basePrefixRedirectHandle` in [`src/lib/server/i18n/basePrefixRedirect.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/i18n/basePrefixRedirect.ts), early in the `sequence` of `src/hooks.server.ts`, answers a GET or HEAD request for `/<base locale>` or `/<base locale>/…` with a 307 to the same path without that segment, the query kept. The base locale is read from Paraglide's runtime, so the rule is the same for every build. Other requests pass on.
- `paraglideHandle` in [`src/hooks.server.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/hooks.server.ts) runs Paraglide's `paraglideMiddleware` on every request. It resolves the locale, stores it in `event.locals.currentLocale`, and writes it into the `lang` attribute of the `<html>` element through the `%lang%` placeholder in `app.html`.

After that, code reads the locale with `getLocale()` from `#lib/paraglide/runtime.js`, or from the `locale` member of the contexts. The root `+layout.ts` passes it to the data provider, so the data is read in the same locale.

## Building localized links

`buildRoute` and the `getRoute` handle of the `AppContext` add the prefix of the current locale with Paraglide's `localizeHref`, so links keep the locale. Pass `locale` to build a link in another locale:

```ts
appCtx.getRoute.current({ locale: 'fi' });
```

Build in-app links from route keys with `buildRoute` or `getRoute`. See [Routing](/developers-guide/frontend/routing).

## Switching the locale

The language menu, `LanguageSelection` in `#lib/dynamic-components/navigation/languages/index.ts`, lists the offered locales when there is more than one. Each item links to the current path localized with `localizeHref`, and the link has `data-sveltekit-reload`, so switching the locale reloads the page. The `locale` in the contexts therefore stays the same for the life of a page.

## Where a message's text comes from

For the resolved locale, the text of a message comes from the first of these that has it:

1. The backend's `translationOverrides` in the app customization, applied at runtime. See [Translations and overrides](/developers-guide/localization/translations-and-overrides).
2. `instance/messages/<locale>.json`, a deployment's overrides, compiled in at build time. See [Instance overlay](/developers-guide/configuration/static-settings#instance-overlay).
3. The frontend catalogue, `apps/frontend/messages/<locale>/`.

## Matching locales in data

When `translate` from `#lib/i18n/index.ts`, or `getLocalized` from `@openvaa/app-shared`, picks a translation from a multi-locale value, it uses `pickLocalized` from `@openvaa/core`: the requested locale, then a soft match with `matchLocale`, then the project's default locale, then the first value, skipping empty strings in every tier. See [Multi-locale data](/developers-guide/localization/storing-multi-locale-data).
