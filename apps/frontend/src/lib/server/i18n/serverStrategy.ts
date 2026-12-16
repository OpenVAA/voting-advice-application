/**
 * The server half of the run-time locale strategy (see `#lib/i18n/strategy.ts`).
 */

import { localeOfPath } from '#lib/i18n/routing.ts';
import { currentI18nScope } from '#lib/i18n/scope.ts';
import { PROJECT_STRATEGY } from '#lib/i18n/strategy.ts';
import { defineCustomServerStrategy } from '#lib/paraglide/runtime.js';

let registered = false;

/**
 * Register the server half of `custom-project` with Paraglide; a second call registers nothing.
 *
 * Its `getLocale(request)` answers the locale of the request's path under the routing of the request's i18n scope. Outside a request, or in a scope that carries no offered locales, it answers `undefined`, and Paraglide falls through to the base locale.
 */
export function registerServerProjectStrategy(): void {
  if (registered) return;
  registered = true;
  defineCustomServerStrategy(PROJECT_STRATEGY, {
    getLocale: (request?: Request) => {
      const scope = currentI18nScope();
      if (!request || !scope?.locales?.length || !scope.defaultLocale) return undefined;
      return localeOfPath(new URL(request.url).pathname, {
        defaultLocale: scope.defaultLocale,
        locales: scope.locales
      });
    }
  });
}
