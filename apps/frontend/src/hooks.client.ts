/* eslint-disable func-style -- SvelteKit hooks use typed const exports by convention */
import { configureLogger, log } from '@openvaa/app-shared';
import { installClientErrorReporter, reportNavigationError } from '#lib/clientErrors/reporter.ts';
import { PROJECT_STRATEGY, projectLocaleOfUrl, seedBrowserLocaleRouting } from '#lib/i18n/strategy.ts';
import * as paraglideRuntime from '#lib/paraglide/runtime.js';
import { constants } from '#lib/utils/constants.ts';
import { resolveLogLevel } from '#lib/utils/logLevel.ts';
import type { ClientInit, HandleClientError } from '@sveltejs/kit/hooks';

// Configure the shared logger for the BROWSER module graph.
// The logger's enablement is module-scope state and SvelteKit runs the client and the server as separate module graphs, so this call configures only the browser half; `hooks.server.ts` makes the matching call for SSR.
// THE ORDER OF THE THREE STATEMENTS BELOW IS LOAD-BEARING: resolve, then configure, and only then emit. `emit` early-returns while the threshold is still `'silent'` (`packages/app-shared/src/logging/logger.ts:67`), so a record emitted before `configureLogger` would be dropped and the message about silence would itself be silent. The three statements are byte-identical in the other entry point because the browser and the server must run at the same level.
const { level: logLevel, problem: logLevelProblem } = resolveLogLevel(
  constants.PUBLIC_LOG_LEVEL,
  import.meta.env.DEV,
  constants.PUBLIC_DEBUG
);
configureLogger({ level: logLevel });
if (logLevelProblem) {
  // ⚠ THE SEVERITY IS SPLIT BY REASON, and the split is what keeps the `error` channel worth reading. An absent optional variable with a documented default is an `info`-level FACT; a value that was set and is out of vocabulary is an `error`. Reporting both at `error` would make every deployment and every developer with an `.env` lacking the variable emit an error-severity record naming a default that is working as designed — once per process start on the server, but once per FULL PAGE LOAD PER VISITOR in the browser entry point, since that file runs in the browser module graph. A constant, non-actionable record at the top of a production error stream is the noise floor that trains people to ignore the channel, which defeats the purpose of reporting at `error` at all.
  const emit = logLevelProblem.reason === 'invalid' ? log.error : log.info;
  emit('PUBLIC_LOG_LEVEL is unusable; the logger fell back to a default level.', {
    ...logLevelProblem,
    level: logLevel
  });
}

// The tab's locale routing and Paraglide's `custom-project` strategy must be in place before the app's first `getLocale()`: Paraglide resolves the strategies on every call, but the first call also runs a one-time `setLocale` with its answer, and the app renders before a root layout load could provide the routing. The routing is read from the attributes the server wrote on `<html>`; the strategy reads `window.location`, never the page state's URL, which a load would track. Switching the language follows a localized href, so `setLocale` has nothing to do.
seedBrowserLocaleRouting(document.documentElement);
paraglideRuntime.defineCustomClientStrategy(PROJECT_STRATEGY, {
  getLocale: () => projectLocaleOfUrl(window.location.href),
  setLocale: () => {}
});

/**
 * Install the client error reporter once the app starts in the browser, so that uncaught errors and unhandled rejections are reported to the server's log.
 */
export const init: ClientInit = () => {
  installClientErrorReporter();
};

/**
 * Answer an unexpected error thrown while loading or rendering a page in the browser.
 *
 * An app error, thrown with `error()`, is kept as thrown. Any other error is answered with its status as the `message`, the shape the server hook answers with, so the error page replaces it with that status's translated message. An error of status 500 or above is reported to the server's log with the route id and the status, and logged to the browser console; a status below 500 is the visitor's request and is neither. The hook never throws.
 */
export const handleError: HandleClientError = ({ kind, error, event }) => {
  if (kind === 'app') return;
  const status = kind === 'unknown' ? 500 : error.status;
  if (status >= 500) {
    try {
      reportNavigationError(error, event.route.id, status);
      log.error('Client error', { err: error, status });
    } catch {
      // Reporting must not turn the error page into another error.
    }
  }
  return { message: String(status) };
};
