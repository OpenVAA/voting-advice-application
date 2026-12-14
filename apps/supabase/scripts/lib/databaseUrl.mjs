/**
 * The local stack's Postgres, which `supabase start` serves without a stack slot.
 */
export const LOCAL_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

/**
 * Resolve the database a script connects to from `DATABASE_URL`.
 *
 * An unset variable falls back to {@link LOCAL_DATABASE_URL}; a set but blank one is an error, since it most likely means a target was meant but not filled in. The notice names the target as `host:port/database` and never carries the user or the password.
 *
 * @param {Record<string, string | undefined>} env - The environment to read, usually `process.env`.
 * @returns {{ url: string, notice: string }} The connection string and a one-line notice naming its target.
 * @throws {Error} When `DATABASE_URL` is set to an empty or whitespace-only value.
 */
export function resolveDatabaseUrl(env) {
  const raw = env.DATABASE_URL;
  if (raw === undefined) {
    return {
      url: LOCAL_DATABASE_URL,
      notice: `DATABASE_URL is unset; linting the local stack's database at ${describeTarget(LOCAL_DATABASE_URL)}`
    };
  }
  if (raw.trim() === '') {
    throw new Error(
      'DATABASE_URL is set but blank: set it to the database to lint, or unset it to lint the local stack'
    );
  }
  return { url: raw, notice: `Linting the database at ${describeTarget(raw)} (from DATABASE_URL)` };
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
