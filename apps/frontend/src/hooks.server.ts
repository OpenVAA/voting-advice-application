/* eslint-disable func-style -- SvelteKit hooks use typed const exports by convention */
import { configureLogger, log } from '@openvaa/app-shared';
import { redirect } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { createSessionWriter } from '#lib/api/sessionWriter.ts';
import { logoutDeadlineHandle } from '#lib/auth/logoutDeadlineHandle.ts';
import { botCheckSiteKey } from '#lib/botCheck/index.ts';
import { HTML_DEFAULT_LOCALE_ATTRIBUTE, HTML_LOCALES_ATTRIBUTE } from '#lib/i18n/strategy.ts';
import { getLocale, isLocale } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import {
  buildRoute,
  isApiRoute,
  isEntryRouteOf,
  isProtectedRoute,
  loginRedirectTargetOf,
  resolveAppGate
} from '#lib/routes/index.ts';
import { addressIdsHandle } from '#lib/server/addressIds/addressIdsHandle.ts';
import { analyticsConfigProblems } from '#lib/server/analytics/env.ts';
import { bodySizeHandle } from '#lib/server/http/bodySizeHandle.ts';
import { securityHeadersHandle } from '#lib/server/http/securityHeaders.ts';
import { localePrefixRedirectHandle } from '#lib/server/i18n/localePrefixRedirect.ts';
import { projectLocales, projectLocalesHandle } from '#lib/server/i18n/projectLocales.ts';
import { registerServerProjectStrategy } from '#lib/server/i18n/serverStrategy.ts';
import { createServerLogSink, requestProject } from '#lib/server/logging/serverLogSink.ts';
import { env as privateEnv } from '#lib/server/privateEnv.ts';
import { namedProjectHandle } from '#lib/server/project/namedProjectHandle.ts';
import { projectResolutionHandle } from '#lib/server/project/projectResolutionHandle.ts';
import { projectResolution } from '#lib/server/project/resolution.ts';
import { registerShutdownExit } from '#lib/server/shutdown/shutdownExit.ts';
import { createInFlightCounter, registerShutdownLog } from '#lib/server/shutdown/shutdownLog.ts';
import { missingRequiredEnv } from '#lib/server/startup/requiredEnv.ts';
import { createSafeGetSession } from '#lib/supabase/safeGetSession.ts';
import { createSupabaseServerClient } from '#lib/supabase/server.ts';
import { constants } from '#lib/utils/constants.ts';
import { resolveLogLevel } from '#lib/utils/logLevel.ts';
import { env as publicEnv } from '#lib/utils/publicEnv.ts';
import { building, dev } from '$app/env';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import type { LocaleRouting } from '#lib/i18n/routing.ts';

// Configure the shared logger for the SSR module graph, once at server start and before any handler runs. `hooks.client.ts` configures the browser module graph at the same level, without a sink.
// Resolve, configure, then emit, in that order: the logger drops records while its threshold is still `'silent'`, so a problem reported before `configureLogger` would be lost.
// The sink writes each record as one JSON line naming the project of the request being served, warnings and errors to the error stream.
const { level: logLevel, problem: logLevelProblem } = resolveLogLevel(
  constants.PUBLIC_LOG_LEVEL,
  import.meta.env.DEV,
  constants.PUBLIC_DEBUG
);
configureLogger({
  level: logLevel,
  sink: createServerLogSink({
    write: (line, level) => (level >= 40 ? process.stderr : process.stdout).write(line),
    projectOf: requestProject
  })
});
if (logLevelProblem) {
  // An unset variable falls back to its documented default and is reported at `info`; a value outside the vocabulary is a misconfiguration and is reported at `error`.
  const emit = logLevelProblem.reason === 'invalid' ? log.error : log.info;
  emit('PUBLIC_LOG_LEVEL is unusable; the logger fell back to a default level.', {
    ...logLevelProblem,
    level: logLevel
  });
}

// Report each analytics configuration problem by variable name, now that the logger is configured. Any problem resolves the provider to `none`, so nothing is sent. The fields never carry the key's or the host's value.
for (const problem of analyticsConfigProblems) {
  log.error('The analytics configuration is unusable; no analytics events are sent.', { ...problem });
}

// Paraglide's `custom-project` strategy decides each request's locale from the request's project.
registerServerProjectStrategy();

/** The requests this server is handling, read by the line it writes as it exits. */
const inFlight = createInFlightCounter();

/**
 * In-flight request counter.
 * Counts the request from before `resolve` until it returns, so the line written at shutdown can name the requests in flight when the stop signal arrived. A streamed body can still be sending after `resolve` returns, so the count is approximate.
 * Runs right after the body-size cap so it counts every request the server goes on to handle, including those a later handler redirects.
 */
const inFlightHandle: Handle = async ({ event, resolve }) => {
  inFlight.enter();
  try {
    return await resolve(event);
  } finally {
    inFlight.leave();
  }
};

/**
 * Supabase session handler.
 * Creates a per-request server client and attaches it, with `safeGetSession`, to `event.locals`. `safeGetSession` verifies each access token once per request, so the gate below and the route loaders can all call it. Its memo is dropped once the response is resolved, so a caller that holds `locals` longer verifies afresh.
 * Reads the session from the request's cookies before resolving. A session whose `expires_at` has passed is refreshed by that read, and the refresh writes its cookies before the response is generated, whatever the route and whether or not its loads read the session. A response a later handler returns without resolving the request, such as a bare refusal, is given those cookies here. A request with no session cookie makes no auth request. The read is `getSession()`, not `safeGetSession`, so no request pays for a verification here. A read that fails is logged at `warn` and the request continues signed out.
 * Runs before the other application handlers so every later handler can use `event.locals.supabase`.
 */
export const supabaseHandle: Handle = async ({ event, resolve }) => {
  const { client: supabase, appendWrittenCookies } = createSupabaseServerClient(event);

  const { safeGetSession, endRequest } = createSafeGetSession(supabase);
  event.locals.supabase = supabase;
  event.locals.safeGetSession = safeGetSession;

  try {
    await supabase.auth.getSession();
  } catch (error) {
    log.warn('The session could not be read before the response.', { err: error });
  }

  try {
    const response = await resolve(event, {
      filterSerializedResponseHeaders(name) {
        return name === 'content-range' || name === 'x-supabase-api-version';
      }
    });
    appendWrittenCookies(response);
    return response;
  } finally {
    endRequest();
  }
};

/**
 * Paraglide i18n middleware handler.
 * Sets `currentLocale` on `event.locals` and fills the placeholders of the HTML root with `renderHtmlRoot`: the locale, the request's project and the project's locale routing.
 * `app.html` declares every placeholder above `%sveltekit.body%`, so they arrive in the same chunk and one transform answers all of them.
 * The request is resolved as it arrived: the `reroute` hook of `hooks.ts` already routes a localized path, and SvelteKit does not let a handler replace `event.request`.
 */
const paraglideHandle: Handle = ({ event, resolve }) =>
  paraglideMiddleware(event.request, ({ locale }) => {
    event.locals.currentLocale = locale;
    return resolve(event, {
      transformPageChunk: ({ html }) =>
        renderHtmlRoot(html, {
          lang: locale,
          projectId: event.locals.projectId,
          routing: event.locals.localeRouting
        })
    });
  });

/**
 * Fill the placeholders of the HTML root.
 *
 * Besides the request's locale, the root publishes three values, each public:
 * - `data-project-id`, the request's project, so the E2E preflight can compare it with the project the suite seeds;
 * - `data-default-locale` and `data-locales`, the project's default and offered locales, which the browser's locale strategy must read before Paraglide's first `getLocale()`; every page of the project already shows them.
 *
 * No other value may be published there. Only compiled locale codes are written into the two locale attributes.
 *
 * @param html - A chunk of the page.
 * @param values - The request's locale, its project (a request with no project publishes the empty string) and the project's locale routing.
 * @returns The chunk with `%lang%`, `%defaultLocale%`, `%locales%` and `%projectId%` replaced.
 */
export function renderHtmlRoot(
  html: string,
  values: { lang: string; projectId: string | undefined; routing: LocaleRouting }
): string {
  return html
    .replace('%lang%', values.lang)
    .replace(
      `${HTML_DEFAULT_LOCALE_ATTRIBUTE}="%defaultLocale%"`,
      `${HTML_DEFAULT_LOCALE_ATTRIBUTE}="${isLocale(values.routing.defaultLocale) ? values.routing.defaultLocale : ''}"`
    )
    .replace(
      `${HTML_LOCALES_ATTRIBUTE}="%locales%"`,
      `${HTML_LOCALES_ATTRIBUTE}="${values.routing.locales.filter(isLocale).join(',')}"`
    )
    .replace('%projectId%', values.projectId ?? '');
}

/**
 * Application session-gate handler.
 *
 * Redirects a signed-in caller away from a gated application's entry routes, the screens a visitor signs in or registers through, and a caller with no session away from its `(protected)` routes. The gated applications, the Contestant App and the Admin App, are the rows of `APP_GATES` in `#lib/routes/index.ts`; this handler loops over that table and names no application itself.
 *
 * - The session is read only after a row has matched, so public voter pages make no session round trip.
 * - This is a session gate, not a role gate. Whether the signed-in user may act in the application is decided by that application's protected layout and by its form actions and Commands.
 * - Both redirect targets are built by `buildRoute` from a route key in the row, which adds the locale prefix, as in the protected layouts' own login redirects.
 */
const appGateHandle: Handle = async ({ event, resolve }) => {
  const { url, route } = event;
  const locale = getLocale();

  // Skip non-route and API requests.
  if (route?.id == null || isApiRoute(route.id)) {
    return resolve(event);
  }
  // Bound after the guard, so it narrows to `string`.
  const routeId = route.id;

  // The gate is matched on the route id, which carries no base path, no locale prefix and no param values, so a subpath deployment or a param containing an application's name cannot misfire it. No match means a public voter route.
  const gate = resolveAppGate(routeId);
  if (!gate) return resolve(event);

  const { session } = await event.locals.safeGetSession();

  if (session && isEntryRouteOf(gate, routeId)) {
    const { status, route: target, params } = gate.whenAuthenticatedOnEntry;
    redirect(status, buildRoute({ route: target, locale, ...params({ redirectTo: '' }) }));
  }
  if (!session && isProtectedRoute(routeId)) {
    const { status, route: target, params } = gate.whenUnauthenticatedInProtectedGroup;
    // The requested path and query, which both rows carry to the login page as `redirectTo`. It is read off the URL because the route id has placeholders instead of values. `redirectTo` is not a route param, so `buildRoute` puts it in the query string, percent-encoded.
    redirect(status, buildRoute({ route: target, locale, ...params({ redirectTo: loginRedirectTargetOf(url) }) }));
  }

  return resolve(event);
};

export const handle: Handle = sequence(
  securityHeadersHandle(
    () => constants.PUBLIC_SUPABASE_URL,
    () => botCheckSiteKey() !== undefined
  ),
  bodySizeHandle,
  inFlightHandle,
  projectResolutionHandle,
  supabaseHandle,
  addressIdsHandle,
  logoutDeadlineHandle((event) => createSessionWriter(event).signOut()),
  namedProjectHandle,
  projectLocalesHandle,
  localePrefixRedirectHandle,
  paraglideHandle,
  appGateHandle
);

/**
 * The error the error page renders for an unexpected error or an error SvelteKit raises itself, such as a page that does not exist.
 * Its `message` is the response's status; the error page replaces a bare status with that status's translated message, `error.default` when there is none. The error never reaches the page.
 * A server error, status 500 or above, is logged through the shared logger with the error's name, message and stack. A status below 500, such as a missing page, is the client's request and is not logged.
 * An error the app throws with `error(...)` keeps the status and message it was thrown with, so nothing is returned for it.
 */
export const handleError: HandleServerError = ({ kind, error }) => {
  if (kind === 'app') return;
  const status = kind === 'unknown' ? 500 : error.status;
  if (status >= 500) log.error('Server error', { err: error, status });
  return { message: String(status) };
};

/**
 * Start-up check of a production server.
 * Runs once, before the server answers its first request and after both dynamic environments are populated. It does nothing in development and during the build.
 * Refuses to start when a required variable is unset or invalid: it throws one error that names every such variable and prints no value.
 * A server that passes the check attaches the listeners that write one line as it exits. In `single` mode it then warms the pinned project's entry in the locale memo before its first request. In `host` mode there is no one project to read, so nothing is read: each request's project is read by the locale handle. One that refuses for an unset variable attaches nothing.
 * Such a server also arms the bounded exit, so work that outlives the drain, such as a render still waiting on the database, cannot keep the process alive until its container is killed.
 */
export const init: ServerInit = async () => {
  if (dev || building) return;

  const missing = missingRequiredEnv({ ...privateEnv, ...publicEnv });
  if (missing.length > 0) throw new Error(`Required environment variables are unset or invalid: ${missing.join(', ')}`);

  registerShutdownLog(inFlight);
  registerShutdownExit();
  const resolution = projectResolution();
  if (resolution.mode !== 'single') return;
  await projectLocales.resolve(resolution.pinnedProjectId);
};
