import { CONSENT_MODES, VISIT_ID_MODES } from '$lib/analytics/modes';
import type {
  AnalyticsNoticeFacts,
  AnalyticsProcessor,
  AnalyticsProjection,
  ConsentMode,
  VisitIdMode
} from '$lib/analytics/modes';

/** The providers the relay can hand events to. `none` keeps nothing, `log` writes one line per event, `posthog` forwards to PostHog. */
export const ANALYTICS_PROVIDERS = ['none', 'log', 'posthog'] as const;

/** One of {@link ANALYTICS_PROVIDERS}. */
export type AnalyticsProviderName = (typeof ANALYTICS_PROVIDERS)[number];

/** The private environment variables the analytics configuration is read from. None is `PUBLIC_`, so none reaches the browser bundle. */
export const ANALYTICS_ENV = {
  provider: 'ANALYTICS_PROVIDER',
  consentMode: 'ANALYTICS_CONSENT_MODE',
  visitIdMode: 'ANALYTICS_VISIT_ID_MODE',
  posthogKey: 'ANALYTICS_POSTHOG_KEY',
  posthogHost: 'ANALYTICS_POSTHOG_HOST',
  flushIntervalMs: 'ANALYTICS_FLUSH_INTERVAL_MS',
  retentionDays: 'ANALYTICS_RETENTION_DAYS',
  controllerName: 'ANALYTICS_CONTROLLER_NAME',
  controllerContact: 'ANALYTICS_CONTROLLER_CONTACT'
} as const;

/** The variables of the privacy notice's facts. Each is required whenever a provider is configured, and a problem with one turns analytics off without stopping the server. */
export const ANALYTICS_NOTICE_ENV: ReadonlyArray<string> = [
  ANALYTICS_ENV.retentionDays,
  ANALYTICS_ENV.controllerName,
  ANALYTICS_ENV.controllerContact
];

/** The shortest retention accepted, in days. */
export const MIN_RETENTION_DAYS = 1;

/** The longest retention accepted, in days. */
export const MAX_RETENTION_DAYS = 3650;

/** The longest controller name accepted, in characters. */
export const MAX_CONTROLLER_NAME_LENGTH = 200;

/** The PostHog origins of the two PostHog clouds, by the processor class they belong to. */
const POSTHOG_CLOUD_PROCESSORS: Readonly<Record<string, AnalyticsProcessor>> = {
  'https://eu.i.posthog.com': 'posthog-eu',
  'https://us.i.posthog.com': 'posthog-us'
};

/** The form of an email address accepted as the controller's contact. */
const CONTACT_EMAIL_PATTERN = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** The PostHog host used when `ANALYTICS_POSTHOG_HOST` is unset: the EU cloud. */
export const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com';

/** The flush interval used when `ANALYTICS_FLUSH_INTERVAL_MS` is unset, in milliseconds. */
export const DEFAULT_FLUSH_INTERVAL_MS = 2000;

/** The shortest flush interval accepted, in milliseconds. */
export const MIN_FLUSH_INTERVAL_MS = 500;

/** The longest flush interval accepted, in milliseconds. */
export const MAX_FLUSH_INTERVAL_MS = 600000;

/** The hosts on which a plain `http:` PostHog host is accepted, for a local PostHog or a test double. */
const LOOPBACK_HOSTNAMES: ReadonlyArray<string> = ['localhost', '127.0.0.1'];

/** The resolved analytics configuration of a deployment. */
export type AnalyticsConfig = {
  provider: AnalyticsProviderName;
  consentMode: ConsentMode;
  visitIdMode: VisitIdMode;
  /** How often the queue hands its events to the provider, in milliseconds. */
  flushIntervalMs: number;
  /** Present only when the provider is `posthog`. */
  posthog?: { host: string; key: string };
  /** The facts the privacy notice states. Present exactly when a provider is configured. */
  notice?: AnalyticsNoticeFacts;
};

/** Why one variable could not be used. */
export type AnalyticsConfigProblem = {
  /** The name of the variable, one of the values of {@link ANALYTICS_ENV}. */
  variable: string;
  /** `missing` when a required value was unset, `invalid` when the value is not acceptable. */
  reason: 'invalid' | 'missing';
  /** The normalised value, only for a vocabulary variable. Never present for the key, the host, the flush interval or a notice variable, so no raw value of theirs, the secret key and free text among them, can reach a log through it. */
  provided?: string;
};

/** The environment the resolver reads: variable names mapped to their raw values. */
type AnalyticsEnv = Readonly<Record<string, string | undefined>>;

/**
 * Resolve the analytics configuration from the environment. It reads nothing but its argument, and it neither throws nor logs for any value.
 *
 * Unset values take their defaults: provider `none`, consent mode `gated`, visit-id mode `memory`, flush interval {@link DEFAULT_FLUSH_INTERVAL_MS}. With a provider configured, the notice variables of {@link ANALYTICS_NOTICE_ENV} are required and have no default. Any problem at all resolves the provider to `none` with no notice facts, so a misconfigured deployment sends nothing; the two modes and the flush interval still resolve to their valid or default values.
 *
 * @param env - The private server environment.
 * @returns The configuration, and the problems that forced a fallback, in variable order.
 */
export function resolveAnalyticsConfig(env: AnalyticsEnv): {
  config: AnalyticsConfig;
  problems: Array<AnalyticsConfigProblem>;
} {
  const problems: Array<AnalyticsConfigProblem> = [];

  const provider = readVocabulary(env, ANALYTICS_ENV.provider, ANALYTICS_PROVIDERS, 'none', problems);
  const consentMode = readVocabulary(env, ANALYTICS_ENV.consentMode, CONSENT_MODES, 'gated', problems);
  const visitIdMode = readVocabulary(env, ANALYTICS_ENV.visitIdMode, VISIT_ID_MODES, 'memory', problems);

  let posthog: AnalyticsConfig['posthog'];
  if (provider === 'posthog') {
    const key = readValue(env[ANALYTICS_ENV.posthogKey]);
    if (key === undefined) problems.push({ variable: ANALYTICS_ENV.posthogKey, reason: 'missing' });

    const rawHost = readValue(env[ANALYTICS_ENV.posthogHost]);
    const host = rawHost === undefined ? DEFAULT_POSTHOG_HOST : toAllowedOrigin(rawHost);
    if (host === undefined) problems.push({ variable: ANALYTICS_ENV.posthogHost, reason: 'invalid' });

    if (key !== undefined && host !== undefined) posthog = { host, key };
  }

  const flushIntervalMs = readFlushInterval(env, problems);

  let notice: AnalyticsNoticeFacts | undefined;
  if (provider !== 'none') {
    const retentionDays = readRetentionDays(env, problems);
    const name = readControllerName(env, problems);
    const contact = readControllerContact(env, problems);
    if (retentionDays !== undefined && name !== undefined && contact !== undefined)
      notice = { retentionDays, controller: { name, contact }, processor: processorOf(provider, posthog?.host) };
  }

  if (problems.length > 0 || !notice)
    return { config: { provider: 'none', consentMode, visitIdMode, flushIntervalMs }, problems };
  return {
    config: posthog
      ? { provider, consentMode, visitIdMode, flushIntervalMs, posthog, notice }
      : { provider, consentMode, visitIdMode, flushIntervalMs, notice },
    problems
  };
}

/**
 * What the browser is told about the configuration: whether a relay is active, in which two modes, and, when active, the facts the privacy notice states. The provider's name, its host and its key are not part of it.
 *
 * @param config - A resolved configuration.
 * @returns `active`, `consentMode` and `visitIdMode`, and `notice` exactly when a provider is configured.
 */
export function toProjection(config: AnalyticsConfig): AnalyticsProjection {
  const projection: AnalyticsProjection = {
    active: config.provider !== 'none',
    consentMode: config.consentMode,
    visitIdMode: config.visitIdMode
  };
  if (config.provider !== 'none' && config.notice) projection.notice = config.notice;
  return projection;
}

/**
 * The start-up rule over the analytics variables: the names of the variables with a problem, each once. Names only, never a value.
 *
 * The notice variables of {@link ANALYTICS_NOTICE_ENV} are left out: a deployment missing one still starts, with analytics off, and the server logs the problem naming the variable.
 *
 * @param env - The environment to check.
 * @returns The variable names, in resolution order, or an empty array when the configuration is sound apart from the notice variables.
 */
export function analyticsStartupProblems(env: Readonly<Record<string, string | undefined>>): Array<string> {
  return Array.from(
    new Set(
      resolveAnalyticsConfig(env)
        .problems.map(({ variable }) => variable)
        .filter((variable) => !ANALYTICS_NOTICE_ENV.includes(variable))
    )
  );
}

/**
 * The processor class of a configured provider: `log` for the server log, and for PostHog the cloud its host belongs to, or `posthog-other` for any other host.
 *
 * @param provider - A configured provider.
 * @param posthogHost - The resolved PostHog origin, for provider `posthog`.
 * @returns The processor class.
 */
function processorOf(
  provider: Exclude<AnalyticsProviderName, 'none'>,
  posthogHost: string | undefined
): AnalyticsProcessor {
  if (provider === 'log') return 'log';
  return (posthogHost !== undefined && POSTHOG_CLOUD_PROCESSORS[posthogHost]) || 'posthog-other';
}

/**
 * Read the retention: a whole number of days from {@link MIN_RETENTION_DAYS} to {@link MAX_RETENTION_DAYS}. An unset value records a `missing` problem, any other unacceptable value an `invalid` one; neither carries the value.
 *
 * @param env - The environment.
 * @param problems - Where a problem is recorded.
 * @returns The retention in days, or `undefined` on a problem.
 */
function readRetentionDays(env: AnalyticsEnv, problems: Array<AnalyticsConfigProblem>): number | undefined {
  const variable = ANALYTICS_ENV.retentionDays;
  const raw = readValue(env[variable]);
  if (raw === undefined) {
    problems.push({ variable, reason: 'missing' });
    return undefined;
  }
  const days = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (days >= MIN_RETENTION_DAYS && days <= MAX_RETENTION_DAYS) return days;
  problems.push({ variable, reason: 'invalid' });
  return undefined;
}

/**
 * Read the controller's name: trimmed, non-empty and at most {@link MAX_CONTROLLER_NAME_LENGTH} characters. Its problems never carry the value.
 *
 * @param env - The environment.
 * @param problems - Where a problem is recorded.
 * @returns The name, or `undefined` on a problem.
 */
function readControllerName(env: AnalyticsEnv, problems: Array<AnalyticsConfigProblem>): string | undefined {
  const variable = ANALYTICS_ENV.controllerName;
  const name = readValue(env[variable]);
  if (name === undefined) {
    problems.push({ variable, reason: 'missing' });
    return undefined;
  }
  if (name.length <= MAX_CONTROLLER_NAME_LENGTH) return name;
  problems.push({ variable, reason: 'invalid' });
  return undefined;
}

/**
 * Read the controller's contact: an email address of {@link CONTACT_EMAIL_PATTERN} or an `https:` URL, returned trimmed and otherwise as given. Any other scheme is refused, so the contact is safe to render as a link. Its problems never carry the value.
 *
 * @param env - The environment.
 * @param problems - Where a problem is recorded.
 * @returns The contact, or `undefined` on a problem.
 */
function readControllerContact(env: AnalyticsEnv, problems: Array<AnalyticsConfigProblem>): string | undefined {
  const variable = ANALYTICS_ENV.controllerContact;
  const contact = readValue(env[variable]);
  if (contact === undefined) {
    problems.push({ variable, reason: 'missing' });
    return undefined;
  }
  if (CONTACT_EMAIL_PATTERN.test(contact) || isHttpsUrl(contact)) return contact;
  problems.push({ variable, reason: 'invalid' });
  return undefined;
}

/**
 * Whether a value parses as a URL with the `https:` scheme.
 *
 * @param raw - The trimmed value.
 * @returns `true` for an `https:` URL.
 */
function isHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Read a vocabulary variable, normalised by trim and lower case. An unset value takes the default; a value outside the vocabulary takes the default and records an `invalid` problem.
 *
 * @param env - The environment.
 * @param variable - The variable's name.
 * @param vocabulary - The accepted values.
 * @param fallback - The value used when the variable is unset or invalid.
 * @param problems - Where an invalid value is recorded.
 * @returns The accepted value or the fallback.
 */
function readVocabulary<TValue extends string>(
  env: AnalyticsEnv,
  variable: string,
  vocabulary: ReadonlyArray<TValue>,
  fallback: TValue,
  problems: Array<AnalyticsConfigProblem>
): TValue {
  const raw = readValue(env[variable]);
  if (raw === undefined) return fallback;
  const normalised = raw.toLowerCase();
  const match = vocabulary.find((value) => value === normalised);
  if (match !== undefined) return match;
  problems.push({ variable, reason: 'invalid', provided: normalised });
  return fallback;
}

/**
 * Read the flush interval: a whole number of milliseconds from {@link MIN_FLUSH_INTERVAL_MS} to {@link MAX_FLUSH_INTERVAL_MS}. An unset value takes {@link DEFAULT_FLUSH_INTERVAL_MS}; any other value takes the default and records an `invalid` problem that carries no value.
 *
 * @param env - The environment.
 * @param problems - Where an invalid value is recorded.
 * @returns The accepted interval or the default.
 */
function readFlushInterval(env: AnalyticsEnv, problems: Array<AnalyticsConfigProblem>): number {
  const raw = readValue(env[ANALYTICS_ENV.flushIntervalMs]);
  if (raw === undefined) return DEFAULT_FLUSH_INTERVAL_MS;
  const interval = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (interval >= MIN_FLUSH_INTERVAL_MS && interval <= MAX_FLUSH_INTERVAL_MS) return interval;
  problems.push({ variable: ANALYTICS_ENV.flushIntervalMs, reason: 'invalid' });
  return DEFAULT_FLUSH_INTERVAL_MS;
}

/**
 * Read one raw value, trimmed. A non-string or a blank value counts as unset.
 *
 * @param raw - The raw value, typed `unknown` because the process environment can hand over a non-string.
 * @returns The trimmed value, or `undefined` when unset.
 */
function readValue(raw: unknown): string | undefined {
  // `typeof`, not a nullish check: a non-string reaching `.trim()` would throw.
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed === '' ? undefined : trimmed;
}

/**
 * Reduce a host to its origin when it is an `https:` URL, or an `http:` URL on a loopback name. The origin drops any path, query, credentials or trailing slash, so none of them can change the destination.
 *
 * @param raw - The trimmed host value.
 * @returns The origin, or `undefined` when the value is not an acceptable URL.
 */
function toAllowedOrigin(raw: string): string | undefined {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  if (url.protocol === 'https:') return url.origin;
  if (url.protocol === 'http:' && LOOPBACK_HOSTNAMES.includes(url.hostname)) return url.origin;
  return undefined;
}
