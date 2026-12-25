/**
 * The project-dependent i18n state: the project's default locale, its offered locales and its translation overrides.
 *
 * On a server one process can serve many requests, of many projects, at once, so the state belongs to the request: the server installs an `AsyncLocalStorage` with {@link overwriteServerI18nScopeStorage}, the hooks run each request inside its own scope, and every read and write below reaches that request's scope. Outside a request a server has no scope: reads answer the static fallbacks and writes are dropped.
 *
 * A runtime without a server storage, the browser, serves one project per tab and keeps one scope in this module, which each root layout load replaces.
 */

/** The i18n state of one request, or of a browser tab. */
export interface I18nScope {
  /** The project's default locale, or `undefined` for the static fallback. */
  defaultLocale?: string;
  /** The project's offered locales, drawn from the pool, or `undefined` for every locale of the pool. */
  locales?: ReadonlyArray<string>;
  /** The translation overrides by locale, each a map of flat dot-notation key to ICU template. */
  overrides: Record<string, Record<string, string>>;
  /** By locale, the locale of each override that is written in another one, by key. */
  overrideLocales?: Record<string, Record<string, string>>;
}

/** The part of Node's `AsyncLocalStorage` the scope uses. */
export interface I18nScopeStorage {
  getStore(): I18nScope | undefined;
  run<TResult>(scope: I18nScope, callback: () => TResult): TResult;
}

let serverStorage: I18nScopeStorage | undefined;

/** The scope of a runtime without a server storage. */
const moduleScope: I18nScope = { overrides: {} };

/**
 * Install the server's request-scoped storage. Called once by the server module that owns it.
 * @param storage - The storage, or `undefined` to fall back to the module scope.
 */
export function overwriteServerI18nScopeStorage(storage: I18nScopeStorage | undefined): void {
  serverStorage = storage;
}

/**
 * The scope the calling code reads and writes.
 * @returns The request's scope on a server, `undefined` outside a request there, and the module scope where no server storage is installed.
 */
export function currentI18nScope(): I18nScope | undefined {
  return serverStorage ? serverStorage.getStore() : moduleScope;
}
