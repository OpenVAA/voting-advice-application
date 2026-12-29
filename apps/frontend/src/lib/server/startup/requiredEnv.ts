import { analyticsStartupProblems } from '#lib/server/analytics/config.ts';
import { isSwitchedOn } from '#lib/server/envSwitch.ts';
import { projectResolutionStartupProblems } from '#lib/server/project/resolution.ts';
import { isUnset } from '#lib/server/startup/isUnset.ts';
import { isPrivilegedKey } from '#lib/utils/privilegedKey.ts';

/** The environment a start-up rule reads: variable names mapped to their raw values. */
export type StartupEnv = Readonly<Record<string, string | undefined>>;

/** A start-up rule. It returns the names of the variables it finds unset or invalid, and an empty array when it is satisfied. */
export type StartupRule = (env: StartupEnv) => Array<string>;

/**
 * The variables the server cannot run without in any mode. `ORIGIN` is required per project-resolution mode by the project-resolution rule: set in `single` mode, unset in `host` mode.
 */
export const REQUIRED_ENV: ReadonlyArray<string> = ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_PUBLISHABLE_KEY'];

/**
 * The rules the start-up check applies, in order. A requirement that depends on more than one variable is a further rule in this list.
 */
export const STARTUP_RULES: ReadonlyArray<StartupRule> = [
  unsetRequiredEnv,
  publishableKeyStartupProblems,
  projectResolutionStartupProblems,
  analyticsStartupProblems,
  identityProviderStartupProblems,
  connectedProgramsStartupProblems
];

/**
 * List the variables the start-up rules find unset or invalid. It reads nothing but its arguments, and it neither throws nor logs for any environment value: the caller decides what a non-empty result means.
 *
 * @param env - The environment to check.
 * @param rules - The rules to apply, {@link STARTUP_RULES} by default.
 * @returns The names the rules reported, in rule order and each once. Names only, never a value.
 */
export function missingRequiredEnv(env: StartupEnv, rules: ReadonlyArray<StartupRule> = STARTUP_RULES): Array<string> {
  return Array.from(new Set(rules.flatMap((rule) => rule(env))));
}

/**
 * The rule over {@link REQUIRED_ENV}.
 *
 * @param env - The environment to check.
 * @returns The required names that are unset, in the order of {@link REQUIRED_ENV}.
 */
function unsetRequiredEnv(env: StartupEnv): Array<string> {
  return REQUIRED_ENV.filter((name) => isUnset(env[name]));
}

/**
 * The rule over the shape of `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, which every page the server sends publishes. It applies the client factories' own test, so the server refuses to start on a secret key or a service-role JWT rather than serve it. An unset key is the rule over {@link REQUIRED_ENV}'s to report.
 *
 * @param env - The environment to check.
 * @returns `PUBLIC_SUPABASE_PUBLISHABLE_KEY` when it holds a key that bypasses row-level security, else nothing.
 */
export function publishableKeyStartupProblems(env: StartupEnv): Array<string> {
  const raw: unknown = env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (typeof raw !== 'string' || raw.trim() === '') return [];
  return isPrivilegedKey(raw.trim()) ? ['PUBLIC_SUPABASE_PUBLISHABLE_KEY'] : [];
}

/**
 * The rule over identity-provider sign-in. With an identity provider set up, which `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID` says, its callback calls the `identity-callback` Edge Function, which answers only a request that carries `IDENTITY_CALLBACK_SERVER_SECRET`.
 *
 * @param env - The environment to check.
 * @returns `IDENTITY_CALLBACK_SERVER_SECRET` when a provider is set up and the secret is unset, else nothing.
 */
export function identityProviderStartupProblems(env: StartupEnv): Array<string> {
  if (isUnset(env.PUBLIC_IDENTITY_PROVIDER_CLIENT_ID)) return [];
  return isUnset(env.IDENTITY_CALLBACK_SERVER_SECRET) ? ['IDENTITY_CALLBACK_SERVER_SECRET'] : [];
}

/** The fewest characters a CONNECTED_PROGRAMS_SECRET holds: 32 random bytes are 43 in base64 and 64 in hex, and a shorter one could be guessed from its stored hash. */
const PROGRAM_SECRET_MIN_LENGTH = 32;

/**
 * The rule over connected programs. With them switched on, this server proves to the database that a program's request comes through it with `CONNECTED_PROGRAMS_SECRET`, and without it every such request is refused.
 *
 * @param env - The environment to check.
 * @returns `CONNECTED_PROGRAMS_SECRET` when programs are switched on and the secret is unset or too short, else nothing.
 */
export function connectedProgramsStartupProblems(env: StartupEnv): Array<string> {
  if (!isSwitchedOn(env.CONNECTED_PROGRAMS)) return [];
  const secret = env.CONNECTED_PROGRAMS_SECRET;
  return typeof secret === 'string' && secret.trim().length >= PROGRAM_SECRET_MIN_LENGTH
    ? []
    : ['CONNECTED_PROGRAMS_SECRET'];
}
