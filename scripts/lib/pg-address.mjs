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

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {object} PgAddressParts
 * @property {string} [user] - PGUSER.
 * @property {string} host - PGHOST. An IPv6 address is written in brackets.
 * @property {string} [port] - PGPORT.
 * @property {string} [database] - PGDATABASE.
 * @property {string} [sslmode] - PGSSLMODE, written only with the TLS parameters.
 * @property {string} [sslrootcert] - PGSSLROOTCERT, written only with the TLS parameters.
 * @property {string} [connectTimeout] - PGCONNECT_TIMEOUT, written only with the TLS parameters.
 */

/**
 * A `postgresql://` address with every value percent-encoded, no password and an IPv6 host in brackets. An empty
 * value is left out.
 *
 * @param {PgAddressParts} parts - The connection's parts.
 * @param {{ tlsParams?: boolean }} [options] - `tlsParams` adds sslmode, sslrootcert and connect_timeout.
 * @returns {string} The address.
 */
export function pgCliAddress(parts, { tlsParams = false } = {}) {
  const { user, host, port, database, sslmode, sslrootcert, connectTimeout } = parts;
  const params = [];
  if (tlsParams) {
    if (sslmode) params.push(`sslmode=${encodeURIComponent(sslmode)}`);
    if (sslrootcert) params.push(`sslrootcert=${encodeURIComponent(sslrootcert)}`);
    if (connectTimeout) params.push(`connect_timeout=${encodeURIComponent(connectTimeout)}`);
  }
  const hostPart = host.includes(':') ? `[${host}]` : encodeURIComponent(host);
  return (
    'postgresql://' +
    (user ? `${encodeURIComponent(user)}@` : '') +
    hostPart +
    (port ? `:${port}` : '') +
    `/${encodeURIComponent(database ?? '')}` +
    (params.length ? `?${params.join('&')}` : '')
  );
}

/**
 * The parts of the address as the libpq variables of an environment give them.
 *
 * @param {NodeJS.ProcessEnv} env - The environment.
 * @returns {PgAddressParts} The parts.
 */
export function pgAddressPartsFromEnv(env) {
  return {
    user: env.PGUSER,
    host: env.PGHOST ?? '',
    port: env.PGPORT,
    database: env.PGDATABASE,
    sslmode: env.PGSSLMODE,
    sslrootcert: env.PGSSLROOTCERT,
    connectTimeout: env.PGCONNECT_TIMEOUT
  };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== '--tls-params');
  if (unknown.length > 0) {
    console.error(`pg-address.mjs: unknown argument: ${unknown[0]}`);
    process.exit(2);
  }
  if (!process.env.PGHOST) {
    console.error('pg-address.mjs: PGHOST is not set');
    process.exit(2);
  }
  process.stdout.write(pgCliAddress(pgAddressPartsFromEnv(process.env), { tlsParams: args.includes('--tls-params') }));
}
