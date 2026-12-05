/**
 * The address the Supabase CLI is given for the database psql reaches through the libpq variables, shared by
 * `infra/scripts/check-drift.sh` and `infra/scripts/push-migrations.sh`.
 *
 * Run as `node scripts/lib/pg-address.mjs [--tls-params]`, it prints the address built from this process's PGUSER,
 * PGHOST, PGPORT and PGDATABASE, with no newline. With `--tls-params` it also carries PGSSLMODE, PGSSLROOTCERT and
 * PGCONNECT_TIMEOUT as its sslmode, sslrootcert and connect_timeout parameters; without it the CLI reads those
 * variables itself, as psql does. The address never holds a password. Exit 2 on an unknown argument or an unset
 * PGHOST.
 *
 * Node built-ins only, no build step: the scripts that run it run before anything is built.
 */

const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg !== '--tls-params');
if (unknown.length > 0) {
  console.error(`pg-address.mjs: unknown argument: ${unknown[0]}`);
  process.exit(2);
}
const { PGUSER, PGHOST, PGPORT, PGDATABASE, PGSSLMODE, PGSSLROOTCERT, PGCONNECT_TIMEOUT } = process.env;
if (!PGHOST) {
  console.error('pg-address.mjs: PGHOST is not set');
  process.exit(2);
}

const params = [];
if (args.includes('--tls-params')) {
  if (PGSSLMODE) params.push(`sslmode=${encodeURIComponent(PGSSLMODE)}`);
  if (PGSSLROOTCERT) params.push(`sslrootcert=${encodeURIComponent(PGSSLROOTCERT)}`);
  if (PGCONNECT_TIMEOUT) params.push(`connect_timeout=${encodeURIComponent(PGCONNECT_TIMEOUT)}`);
}
const host = PGHOST.includes(':') ? `[${PGHOST}]` : encodeURIComponent(PGHOST);
process.stdout.write(
  'postgresql://' +
    (PGUSER ? `${encodeURIComponent(PGUSER)}@` : '') +
    host +
    (PGPORT ? `:${PGPORT}` : '') +
    `/${encodeURIComponent(PGDATABASE ?? '')}` +
    (params.length ? `?${params.join('&')}` : '')
);
