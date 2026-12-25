# Locale resolution

The locale of a request is decided per project, at run time. Each project offers a subset of the deployment's locales and names one of them its default (see [Supported locales](/developers-guide/localization/supported-locales)). Paraglide asks the app for the locale through a custom strategy. The options are in [`apps/frontend/paraglide.options.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/paraglide.options.ts), which the Vite plugin and `paraglide:compile` share:

```ts
strategy: ['custom-project', 'baseLocale'];
```

Paraglide tries the strategies in this order:

1. **`custom-project`**: the app's strategy, in [`src/lib/i18n/strategy.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/i18n/strategy.ts). It answers with the locale of the URL's path under the project's routing: the path's locale prefix when the project offers that locale, otherwise the project's default. Both halves use the same function, `localeOfPath` in [`src/lib/i18n/routing.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/i18n/routing.ts).
   - **On the server**, `registerServerProjectStrategy` in [`src/lib/server/i18n/serverStrategy.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/i18n/serverStrategy.ts) reads the project's routing from the request's i18n scope. The locale handle fills that scope before Paraglide runs (see below).
   - **In the browser**, `src/hooks.client.ts` reads the routing from the attributes the server writes on the HTML root, `<html data-default-locale="fi" data-locales="en,fi">`, before the app's first `getLocale()`. It then registers the strategy over `window.location`. The offered locales are written in the order of `supportedLocales`.
2. **`baseLocale`**: the base locale Paraglide is compiled with, the default of `staticSettings.supportedLocales`. It answers only where the custom strategy does not, that is outside a request. It is also the messages' fallback. It does not decide which locale a project serves without a prefix.

The browser's `Accept-Language` header is not a strategy, so it does not choose the locale. No cookie is read either.

## One address per locale

A project's default locale is served without a prefix, and every other locale the project offers is served under its own prefix. For a project offering `en` and `fi` with the default `fi`:

- `/results` is served in Finnish and `/en/results` in English.
- `/fi/results` answers 307 with `Location: /results`. The default's own prefix would be a second address of the same page.
- `/sv/results` answers 307 with `Location: /results` too. `sv` is a compiled locale that this project does not offer, and the unprefixed page is in the project's default. A compiled locale that no project can offer, because it is not in `supportedLocales`, is redirected the same way.

The query is kept in the redirect, and any run of leading slashes in the remaining path is collapsed, so the target is never another host. Only GET and HEAD requests are redirected. A form posted to a prefixed address is served where it was sent, in the project's default locale. The redirect is a 307, not a permanent one, because a project's locales can change while the server runs and a browser must not cache the old answer.

No prefix is redirected while the project's locales are unknown, that is until the server process has read them for the first time. The request is then served with the deployment's default locale and all of `supportedLocales`, and that default may not be the project's. A prefixed address is served in the locale it names when that is one of `supportedLocales`, and in the deployment's default otherwise.

A change to a project's offered locales or default is picked up by a server process on the project's first request at least 10 seconds after its last read. That request is still answered with the old value, because the read runs in the background; the requests after the read has finished get the new one. No rebuild or restart is needed.

## No locale route segment

The locale is not part of any route. Four hooks handle it:

- `reroute` in [`src/hooks.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/hooks.ts) removes a compiled locale prefix with Paraglide's `deLocalizeUrl` before SvelteKit matches the route, so `/en/results` is served by the same route as `/results`.
- `projectLocalesHandle` in [`src/lib/server/i18n/projectLocales.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/i18n/projectLocales.ts) resolves the request's project's default and offered locales. It puts them on `event.locals.localeRouting` and runs the rest of the request inside an i18n scope holding them.
- `localePrefixRedirectHandle` in [`src/lib/server/i18n/localePrefixRedirect.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/i18n/localePrefixRedirect.ts) comes right after it in the `sequence` of `src/hooks.server.ts`. It answers the redirects described above, from the target `localePrefixRedirectTarget` in `routing.ts` computes. Other requests pass on.
- `paraglideHandle` in [`src/hooks.server.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/hooks.server.ts) runs Paraglide's `paraglideMiddleware`, which asks the strategy. It stores the locale in `event.locals.currentLocale` and fills the HTML root's placeholders in `app.html`: `lang`, and the project's routing in `data-default-locale` and `data-locales`.

After that, code reads the locale with `getLocale()` from `#lib/paraglide/runtime.js`, or from the `locale` member of the contexts. The root `+layout.ts` passes it to the data provider, so the data is read in the same locale. The project's offered locales are read with `getProjectLocales()` and tested with `isProjectLocale()`, both from `#lib/i18n/index.ts`.

## Building localized links

Every same-origin href is built by `localizeHref` in [`#lib/i18n/routing.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/i18n/routing.ts). It strips any locale prefix and adds `/<locale>` unless the locale is the project's default. Paraglide's own URL functions, such as its `localizeHref`, answer against the compile-time base locale, so the app does not use them. A unit test, `src/lib/i18n/routingImports.test.ts`, fails when a module under `src/` imports one of them. The only exception is `deLocalizeUrl` in the router and the login target validator, which strip a prefix without adding one.

`buildRoute` and the `getRoute` handle of the `AppContext` build their hrefs with it, so links keep the locale. Pass `locale` to build a link in another locale:

```ts
appCtx.getRoute.current({ locale: 'fi' });
```

Build in-app links from route keys with `buildRoute` or `getRoute`. See [Routing](/developers-guide/frontend/routing).

### Signing in with no project

On the central host, the Admin App's sign-in, confirm and password-reset pages name no project, so they are served in the deployment's routing: its default locale has no prefix. The project an administrator then enters can have another default, and there a path without a prefix would open in that one. The redirect after a sign-in on a request with no project therefore always names the locale of the page, the default's included. `prefixedHref` in `routing.ts` builds it: `/en/admin`, where `localizeHref` would answer `/admin`. This covers the password sign-in, a mailed sign-in link and a saved new password.

Any other client-side navigation from a page with no project into a project, such as a link of the Admin menu or Cancel on the confirm page, is turned into a full page load by the root layout. Its address names the language of the page in the same way.

The prefix is kept when the request is sent on to the administrator's project, and the project's own routing then decides:

- a project that offers the locale opens in it;
- a project that has it as its default answers the 307 to the unprefixed address, which is in the same locale;
- a project that does not offer it answers the same 307 and opens in its own default.

## Switching the locale

The language menu, `LanguageSelection` in `#lib/dynamic-components/navigation/languages/index.ts`, lists the project's offered locales when there is more than one. Each item links to the current path localized with the app's `localizeHref`, and the link has `data-sveltekit-reload`, so switching the locale reloads the page. The `locale` in the contexts therefore stays the same for the life of a page.

The `locales` of the i18n context are the project's offered locales, taken once when the context is created. On the central host, where the Admin App serves several projects, a client-side navigation from one project's page to another's keeps the first project's list until the next full page load. The language menu is built from the same list, so until then it can offer a locale the project does not, or be missing when the first project offers only one. Choosing a language in it reloads the document.

## Where a message's text comes from

For the resolved locale, the text of a message comes from the first of these that has it:

1. The backend's `translationOverrides` in the app customization, applied at runtime, when they have the text in that locale, or, for a key that starts with `dynamic.`, in another locale the project offers. See [Translations and overrides](/developers-guide/localization/translations-and-overrides).
2. `instance/messages/<locale>.json`, a deployment's overrides, compiled in at build time. See [Instance overlay](/developers-guide/configuration/static-settings#instance-overlay).
3. The frontend catalogue, `apps/frontend/messages/<locale>/`.

## Matching locales in data

When `translate` from `#lib/i18n/index.ts`, or `getLocalized` from `@openvaa/app-shared`, picks a translation from a multi-locale value, it uses `pickLocalized` from `@openvaa/core`: the requested locale, then a soft match with `matchLocale`, then the project's default locale, then the first value, skipping empty strings in every tier. `translate` and the data adapters consider only the project's offered locales. See [Multi-locale data](/developers-guide/localization/storing-multi-locale-data).
