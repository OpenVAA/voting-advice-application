/**
 * What the dev-seed CLIs share before and after they reach Supabase: the repo-root `.env`, the `--project-id` rule and the wording of a connection failure.
 */

import { isLocalSupabaseUrl } from '../localSupabaseUrl';
import { UUID_SHAPE } from '../template/schema';

/** The URL a client falls back to when `SUPABASE_URL` is unset. */
const LOCAL_SUPABASE_URL = 'http://127.0.0.1:54321';

/**
 * Load the repo-root `.env` into `process.env`, leaving variables already exported alone, then fall back to `PUBLIC_SUPABASE_URL` for an unset `SUPABASE_URL`.
 *
 * The URL is not sensitive, only the secret key is, so the one `.env` the frontend reads serves the CLIs too. A missing `.env` is not an error: the environment must then be exported.
 */
export function loadRepoEnv(): void {
  try {
    process.loadEnvFile(new URL('../../../../.env', import.meta.url).pathname);
  } catch {
    // no .env at the repo root: the environment must be exported
  }
  if (!process.env.SUPABASE_URL && process.env.PUBLIC_SUPABASE_URL) {
    process.env.SUPABASE_URL = process.env.PUBLIC_SUPABASE_URL;
  }
}

/**
 * Check a `--project-id` value, and require one for a non-local Supabase host, so a hosted run always names its project.
 *
 * @param value - the `--project-id` value, if given.
 * @param supabaseUrl - the Supabase URL the client will use, if set.
 * @returns the project id in lower case, or `undefined` when none was given.
 * @throws Error when the value is not a UUID, or when the URL is not local and no value is given.
 */
export function parseProjectIdFlag(value: string | undefined, supabaseUrl: string | undefined): string | undefined {
  const projectId = value?.toLowerCase();
  if (projectId !== undefined && !UUID_SHAPE.test(projectId)) {
    throw new Error(`--project-id must be a UUID (got '${value}').`);
  }
  if (projectId === undefined && supabaseUrl && !isLocalSupabaseUrl(supabaseUrl)) {
    throw new Error('a non-local Supabase host requires --project-id <uuid>.');
  }
  return projectId;
}

/**
 * The message a CLI prints for an error, with a failed connection reworded into what to check.
 *
 * @param err - the error.
 * @param url - the Supabase URL the CLI used, if set.
 */
export function describeCliError(err: unknown, url: string | undefined): string {
  const message = (err as Error)?.message ?? String(err);
  if (/fetch failed|ECONNREFUSED|ENOTFOUND/.test(message)) {
    return `Cannot reach Supabase at ${url ?? LOCAL_SUPABASE_URL}. Is 'supabase start' running?`;
  }
  return message;
}
