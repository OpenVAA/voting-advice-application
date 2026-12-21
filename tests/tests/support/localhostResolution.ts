/**
 * Node-side resolution of `<label>.localhost` for the run that serves the frontend in host mode.
 *
 * WHY: the browser resolves every `<label>.localhost` to loopback by itself, but Node's resolver on a plain glibc host does not (`getent hosts e2e.localhost` exits 2, `dns.lookup` answers `ENOTFOUND`). The preflight in global setup and any setup project that calls `fetch` on the tenant host `e2e.localhost` or the central host `admin.localhost` would then fail before a spec runs.
 *
 * HOW: Node's `fetch` sends every request through the dispatcher in the slot `Symbol.for('undici.globalDispatcher.1')`. Under `NODE_USE_ENV_PROXY=1` that is the env-proxy agent, so overriding the DNS lookup alone would not reach a request the agent hands to the proxy. {@link installLocalhostResolution} replaces the slot's dispatcher with one that sends a request for `<label>.localhost:<port>` to `localhost:<port>` with `Host: <label>.localhost:<port>`, and hands every other request to the dispatcher it replaced, unchanged. The rewritten request goes to `localhost`, which is in `NO_PROXY` wherever the stack's own `127.0.0.1` addresses are reached directly, so the env-proxy agent connects it directly; a request to any other host keeps the proxy exactly as before.
 *
 * Node bundles its own copy of undici, and an `Agent` from the repository's hoisted `undici` package (another major version) is refused by Node's `fetch` (`invalid onRequestStart method`), so nothing here imports `undici`: the replacement dispatcher only delegates.
 *
 * WHO INSTALLS IT: `tests/playwright.config.ts`, at module load and only in a host-mode run (`PLAYWRIGHT_FRONTEND_HOST_MODE` or `E2E_FRONTEND_HOST_MODE`), so it runs in the runner and in every worker. Any other run leaves the global dispatcher alone.
 *
 * Plain `http` (the dev server's scheme) is all it serves: a TLS request would name `localhost` as its server name.
 */

const GLOBAL_DISPATCHER = Symbol.for('undici.globalDispatcher.1');
const INSTALLED = Symbol.for('openvaa.e2e.localhostResolution');

/** The options a dispatcher's `dispatch` receives, as far as this module reads them. */
export interface DispatchOptions {
  origin?: string | URL;
  path: string;
  method: string;
  headers?: Record<string, string | Array<string> | undefined> | Array<string> | null;
  [key: string]: unknown;
}

/** The part of undici's `Dispatcher` interface Node's `fetch` uses. */
export interface NodeDispatcher {
  dispatch(options: DispatchOptions, handler: unknown): boolean;
  close(...args: Array<unknown>): unknown;
  destroy(...args: Array<unknown>): unknown;
}

/**
 * Whether a host name is one or more labels under `localhost`, such as `e2e.localhost` or `a.b.localhost.`, which browsers resolve to loopback.
 *
 * @param hostname - A host name without a port.
 * @returns True for `<label>.localhost` with or without the trailing dot, in any case; false for `localhost` itself and every other host.
 */
export function isLabelledLocalhost(hostname: string): boolean {
  return /^[^.]+(\.[^.]+)*\.localhost\.?$/i.test(hostname);
}

/**
 * A dispatcher that sends a request for `<label>.localhost` to `localhost` on the same port, keeping the original host in its `Host` header, and hands every other request to `replaced` unchanged.
 *
 * @param replaced - The dispatcher it stands in for, which serves every request in the end.
 */
export function localhostDispatcher(replaced: NodeDispatcher): NodeDispatcher {
  return {
    dispatch(options, handler) {
      const origin = options.origin === undefined ? undefined : new URL(String(options.origin));
      if (!origin || !isLabelledLocalhost(origin.hostname)) return replaced.dispatch(options, handler);
      return replaced.dispatch(
        {
          ...options,
          origin: `${origin.protocol}//localhost${origin.port ? `:${origin.port}` : ''}`,
          headers: withHost(options.headers, origin.host)
        },
        handler
      );
    },
    close: (...args) => replaced.close(...args),
    destroy: (...args) => replaced.destroy(...args)
  };
}

/**
 * Let Node's `fetch` reach `<label>.localhost` in this process, as the browser does. Idempotent.
 *
 * It must run before the first request to such a host and needs Node's bundled undici to be loaded, which constructing a `Headers` does; loading it puts the process's dispatcher (the env-proxy agent under `NODE_USE_ENV_PROXY=1`, a plain agent otherwise) in the slot it then replaces.
 */
export function installLocalhostResolution(): void {
  const slot = globalThis as unknown as Record<symbol, NodeDispatcher | undefined>;
  if (slot[GLOBAL_DISPATCHER] === undefined) new Headers();
  const current = slot[GLOBAL_DISPATCHER];
  if (current === undefined)
    throw new Error('installLocalhostResolution: Node did not install a global fetch dispatcher');
  if ((current as unknown as Record<symbol, unknown>)[INSTALLED]) return;
  const dispatcher = localhostDispatcher(current);
  Object.defineProperty(dispatcher, INSTALLED, { value: true });
  slot[GLOBAL_DISPATCHER] = dispatcher;
}

function withHost(headers: DispatchOptions['headers'], host: string): DispatchOptions['headers'] {
  if (Array.isArray(headers)) return [...headers, 'host', host];
  return { ...(headers ?? {}), host };
}
