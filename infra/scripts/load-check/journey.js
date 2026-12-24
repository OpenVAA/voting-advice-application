/**
 * The rules a journey and a step list must meet, shared by `../load-check.sh`, which applies them in Node before anything runs, `voter-journey.js`, which applies them again inside k6, and `journey-from-trace.mjs`, which drops the refused paths when it extracts a journey. It imports nothing and uses no `URL`, so the one file runs unchanged in Node and in k6.
 */

/** Paths no journey may request: Supabase Auth, Edge Functions (`account-access` among them), the relay, and the immutable assets the browser caches. */
export const REFUSED_PATHS = ['/auth/v1/', '/functions/v1/', '/api/usage', '/_app/immutable/'];

const METHODS = ['GET', 'HEAD', 'POST'];
const KINDS = ['page', 'asset', 'data'];
const SUPABASE_HOST = /^[a-z0-9]+\.supabase\.co$/;
/** The local Supabase API as seen from the k6 container, the only Supabase origin of a local base. */
export const LOCAL_SUPABASE_ORIGIN = 'http://host.docker.internal:54321';
const RATE = /^[1-9][0-9]*$/;

/**
 * The parts of an absolute http(s) URL, or `null` when it is not one. A URL with user info is not one.
 *
 * @param {unknown} url - The URL text.
 * @returns {{ scheme: string, host: string, port: string, origin: string, path: string } | null}
 */
function parseUrl(url) {
  if (typeof url !== 'string') return null;
  const match = /^(https?):\/\/([^/?#:@]+)(?::([0-9]+))?([/?#].*)?$/.exec(url);
  if (match === null) return null;
  const [, scheme, host, port = '', rest = ''] = match;
  const path = /^[^?#]*/.exec(rest)[0] || '/';
  return { scheme, host, port, origin: `${scheme}://${host}${port === '' ? '' : `:${port}`}`, path };
}

/**
 * The arrival rates of a comma-separated step list, each a positive whole number, rising strictly and, when `maxRate` is given, at most `maxRate`.
 *
 * @param {unknown} text - The step list, e.g. `5,10,20`.
 * @param {number} [maxRate] - The highest rate a step may have.
 * @returns {Array<number>} The rates, in their order.
 * @throws {Error} Naming the first step that breaks a rule.
 */
export function parseSteps(text, maxRate) {
  const value = String(text ?? '');
  if (value === '') throw new Error('--steps is empty');
  const rates = [];
  for (const entry of value.split(',')) {
    if (!RATE.test(entry)) throw new Error(`--steps holds "${entry}", not a positive whole number`);
    const rate = Number(entry);
    if (maxRate !== undefined && rate > maxRate) throw new Error(`--steps holds ${rate}, above --max-rate ${maxRate}`);
    const previous = rates[rates.length - 1];
    if (previous !== undefined && rate <= previous)
      throw new Error(`--steps must rise strictly; ${rate} follows ${previous}`);
    rates.push(rate);
  }
  return rates;
}

/**
 * The Supabase origin a journey `journeyProblem` has accepted asks, or `null` when it asks none: the origin of its first request off the base origin.
 *
 * @param {{ requests: Array<{ url: string }> }} journey - The accepted journey.
 * @param {string} baseUrl - The origin of the journey's run, without a trailing `/`.
 * @returns {string | null}
 */
export function journeySupabaseOrigin(journey, baseUrl) {
  const base = parseUrl(baseUrl);
  for (const entry of journey.requests) {
    const url = parseUrl(entry.url);
    if (url !== null && base !== null && url.origin !== base.origin) return url.origin;
  }
  return null;
}

/**
 * The first reason a journey is refused for a run against `baseUrl`, or `null` when it is accepted. A journey is accepted when its base is `baseUrl`, it names a route id and a locale, and each of its requests is a GET, HEAD or POST of kind page, asset or data, to none of `REFUSED_PATHS`, a page or asset on the base origin and a data request on one Supabase host, the same for every data request, with a key present. The Supabase host is `admittedOrigin` when one is given, and otherwise any one `<ref>.supabase.co` host.
 *
 * @param {unknown} journey - The parsed journey file.
 * @param {string} baseUrl - The origin of the run, without a trailing `/`.
 * @param {boolean} keyPresent - Whether a publishable key was given.
 * @param {string | null} [admittedOrigin] - The one Supabase origin admitted for this base, `LOCAL_SUPABASE_ORIGIN` among them, or `null` to admit any one `<ref>.supabase.co` host.
 * @returns {string | null}
 */
export function journeyProblem(journey, baseUrl, keyPresent, admittedOrigin = null) {
  if (journey === null || typeof journey !== 'object' || Array.isArray(journey)) return 'the journey is not an object';
  if (journey.base !== baseUrl) return 'the journey base is not the base URL';
  if (typeof journey.routeId !== 'string' || typeof journey.locale !== 'string')
    return 'the journey lacks routeId or locale';
  if (!Array.isArray(journey.requests) || journey.requests.length === 0) return 'the journey holds no request';
  const base = parseUrl(baseUrl);
  if (base === null) return 'the base URL is not an absolute http(s) URL';
  let supabaseOrigin = null;
  for (let index = 0; index < journey.requests.length; index++) {
    const entry = journey.requests[index] ?? {};
    const url = parseUrl(entry.url);
    if (url === null) return `request ${index} has no absolute http(s) URL`;
    if (REFUSED_PATHS.some((path) => url.path.startsWith(path))) return `request ${index} asks a refused path`;
    if (!METHODS.includes(entry.method)) return `request ${index} has method ${entry.method}`;
    if (!KINDS.includes(entry.kind)) return `request ${index} has kind ${entry.kind}, not page, asset or data`;
    const onBase = url.origin === base.origin;
    const onSupabase =
      admittedOrigin !== null
        ? url.origin === admittedOrigin
        : url.scheme === 'https' && url.port === '' && SUPABASE_HOST.test(url.host);
    if (!onBase && !onSupabase)
      return `request ${index} is to a host that is neither the base host nor the Supabase host admitted for this base`;
    if (onSupabase) {
      if (supabaseOrigin !== null && supabaseOrigin !== url.origin)
        return 'the journey holds requests to more than one Supabase host';
      supabaseOrigin = url.origin;
    }
    if (entry.kind !== 'data' && !onBase) return `${entry.kind} request ${index} is not on the base host`;
    if (entry.kind === 'data' && !onSupabase) return `data request ${index} is not on the Supabase host`;
    if (entry.kind === 'data' && !keyPresent)
      return 'the journey holds a data request and SUPABASE_PUBLISHABLE_KEY is empty';
  }
  return null;
}
