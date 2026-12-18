/**
 * The server's request-scoped i18n storage. Importing this module installs it into `#lib/i18n/scope.ts`, so from then on the default locale and the translation overrides are read and written per request.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { overwriteServerI18nScopeStorage } from '#lib/i18n/scope.ts';
import type { I18nScope } from '#lib/i18n/scope.ts';

const storage = new AsyncLocalStorage<I18nScope>();
overwriteServerI18nScopeStorage(storage);

/**
 * Run a request inside its own i18n scope.
 * @param scope - The request's scope. The root layout load writes the project's translation overrides into it.
 * @param callback - The rest of the request.
 * @returns The callback's result.
 */
export function runInI18nScope<TResult>(scope: I18nScope, callback: () => TResult): TResult {
  return storage.run(scope, callback);
}
