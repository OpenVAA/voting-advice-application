/**
 * The local stack's Postgres, which `supabase start` serves without a stack slot.
 */
export const LOCAL_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

/**
 * Resolve the database a script connects to from `DATABASE_URL`.
 *
 * An unset variable falls back to {@link LOCAL_DATABASE_URL}; a set but blank one is an error, since it most likely means a target was meant but not filled in. The target is `host:port/database`, for messages that name the database, and neither it nor the notice carries the user or the password.
 *
 * @param {Record<string, string | undefined>} env - The environment to read, usually `process.env`.
 * @returns {{ url: string, target: string, notice: string }} The connection string, its target and a one-line notice naming it.
 * @throws {Error} When `DATABASE_URL` is set to an empty or whitespace-only value.
 */
export function resolveDatabaseUrl(env) {
  const raw = env.DATABASE_URL;
  if (raw === undefined) {
    const target = describeTarget(LOCAL_DATABASE_URL);
    return {
      url: LOCAL_DATABASE_URL,
      target,
      notice: `DATABASE_URL is unset; linting the local stack's database at ${target}`
    };
  }
  if (raw.trim() === '') {
    throw new Error(
      'DATABASE_URL is set but blank: set it to the database to lint, or unset it to lint the local stack'
    );
  }
  const target = describeTarget(raw);
  return { url: raw, target, notice: `Linting the database at ${target} (from DATABASE_URL)` };
}

/**
 * `host:port/database` of a connection string, or a placeholder when it does not parse as a URL.
 *
 * @param {string} url
 * @returns {string}
 */
function describeTarget(url) {
  try {
    const parsed = new URL(url);
    const port = parsed.port ? `:${parsed.port}` : '';
    return `${parsed.hostname}${port}${parsed.pathname}`;
  } catch {
    return '(a value that does not parse as a URL)';
  }
}
