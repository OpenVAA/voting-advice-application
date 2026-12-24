#!/usr/bin/env node

/**
 * HOSTED CONFORMANCE PROBE.
 *
 * What it requires: a hosted Supabase project serves the settings the repository declares for it. The expected values are read from tracked files only, the same files the hosted-settings parity guard reads: the target root's `terraform.tfvars` (the project ref, the public origin, the two hook switches and the `smtp` object), `infra/modules/supabase/hosted-settings.json`, `SUPABASE_PAGE_SIZE` in `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`, `[auth.oauth_server]` and the `[functions.<slug>]` tables of `apps/supabase/supabase/config.toml`, its `[storage.buckets.<id>]` tables and `[db] major_version`, the last `ALTER ROLE anon SET statement_timeout` of `apps/supabase/supabase/migrations/`, the policies on `storage.objects` the `apps/supabase/supabase/schema/` files create, and the function directories under `apps/supabase/supabase/functions/`. The probe holds no table of expected values of its own.
 *
 * What it reads: the probe reads a hosted project through three sources:
 *
 *   management:  The Management API, with the access token from `SUPABASE_ACCESS_TOKEN`. Preflight `GET /v1/projects/{ref}`; the PostgREST settings give `max_rows` and the exposed schemas, the auth settings give the fields the auth checks compare, and the functions list gives each deployed function's slug, status and `verify_jwt`, and the bucket list each bucket's id and `public` flag. It also reads the key model for the note below.
 *   public:      The project's own API at `https://<ref>.supabase.co`, with the publishable key in `SUPABASE_PUBLISHABLE_KEY` only. Preflight `GET /auth/v1/settings`; it reads the public auth settings, every nomination of the root's `public_project_id` in one read with the total asked for, and the answers of the three functions. For each `--host` it asks `project_for_host` which project the host serves and, when it answers one, reads every nomination of that project the same way.
 *   catalog:     The database over psql, with the connection in the PG* variables only; no argument carries an address. Before psql is called, PGHOST must be `db.<ref>.supabase.co`, or a session pooler host with PGUSER ending in `.<ref>`, PGPORT must not be 6543 (the transaction pooler), and PGHOSTADDR and PGSERVICE must be unset. Preflight: one catalog query, which also refuses a role that does not bypass row-level security, because the seed check would read no rows under it. It gives the server's major version, the settings of `anon`, whether each hook function exists, the names of the policies on `storage.objects`, of which nothing but the name is read, and the tenant zone stored in `private.deployment_settings`; then `infra/scripts/check-seed.sql` runs as a subprocess, and of its message only the finding classes are kept, never an address or a URL. The seed check reads the stored secret key inside the database to test its issuer; the value never leaves the database.
 *
 * It never takes, reads or prints a key that bypasses row-level security: a key under `SUPABASE_PUBLISHABLE_KEY` that is a secret key or a JWT whose role is `service_role` is refused before any request. It writes nothing to any project. Every request is a GET but these POSTs: a `check-code` of a random code to `account-access`, which reads, an empty object to `identity-callback`, which refuses a request without the frontend server's credential header before it reads its body or its environment, and one `project_for_host` lookup per `--host`, which reads.
 * Of each response body it keeps the named fields it compares and drops the rest at once, so a secret served next to a compared field (the PostgREST settings hold the JWT secret, the auth settings the SMTP credentials) is never kept or printed. Of the SMTP user name it keeps only whether one is set, and of each issued key only its type and name.
 *
 * The checks, their order and what each compares are the entries of `CHECKS` in `probe/checks.mjs`.
 *
 * Every comparison is aware of the JSON type: a string served for a boolean or a number is a finding.
 *
 * After the check lines, one line `NOTE key-model: issued <type/name, ...>; legacy keys <enabled|disabled|endpoint gone>` reports the key model: the type and name of each issued key, and whether the legacy keys are enabled, where a 404 from that endpoint means it has been removed. It is not a check, and it never changes the exit status; a read of the key model that fails is reported in it as not read.
 *
 * Each source answers its preflight before any check that reads it runs. When a source does not answer, or an input file cannot be read, the probe prints one `COULD NOT RUN <source>: <reason>` line, prints no check line and exits 2: a source that is down is never reported as a wall of failing checks, and a probe that checked nothing never passes.
 *
 * Every line on stdout can be pasted into a tracked record: it holds no `=`, no `@`, no run of 32 or more hexadecimal digits and no secret word directly followed by `:` or `=`. A host's line names the host and never the project it answers; a `--host` whose name would fail that screen is refused as a usage error.
 *
 * Environment:
 *
 * - `SUPABASE_ACCESS_TOKEN`: the Management API access token, sent as a bearer token and never printed.
 * - `SUPABASE_PUBLISHABLE_KEY`: the project's publishable key, or its legacy anon JWT, never printed; a secret or service-role key is refused. A shell that sets only the retired `SUPABASE_ANON_KEY` is refused, naming this variable.
 * - `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE`, and `PGPASSWORD` or a password file: the catalog connection, read by psql alone; the password is never on a command line.
 * - `PROBE_MANAGEMENT_API_URL`: test seam: the base address of the Management API (default https://api.supabase.com).
 * - `PROBE_PROJECT_URL`: test seam: the base address of the project's own API (default https://<ref>.supabase.co).
 * - `PROBE_PSQL`: test seam: the psql binary to run (default psql on PATH).
 *
 * Usage:
 *
 * ```sh
 * node infra/scripts/probe-hosted.mjs --root <dir> [--host <host>]... [--check <name>]...
 * node infra/scripts/probe-hosted.mjs --help
 * ```
 *
 * `<dir>` is the target Supabase root, such as infra/envs/staging/supabase; a relative path is resolved against the repository root.
 *
 * `--host <host>`, which may be repeated, names a host the deployment serves, as a bare lower-case host: DNS labels of lower-case letters, digits and inner hyphens joined by dots, with no scheme, port, path, user info or trailing dot. A value that is not one, a host given twice and a host holding a run of 32 or more hexadecimal digits are usage errors naming the value. The public source asks `project_for_host` about each host, and two checks judge it: `hosts.project` prints `PASS hosts.project <host>` when the host answers a project, `FAIL hosts.project <host>: answers no project` when it answers none, and `FAIL hosts.project <host>: not read (<reason>)` when the lookup is refused or answers neither; `rows.read-whole` prints one more line, `rows.read-whole <host>`, after its own for each host that answers a project, judging that project's nominations read as it judges the root's. A host's lookup that fails is that host's finding, never a could-not-run; the public source's preflight and key rules are unchanged. Without `--host`, no host is asked about and every line and exit status is as without this option.
 *
 * `--check <name>`, which may be repeated, runs only the named checks of `CHECKS`, in registry order, and preflights and reads only the sources they read: the deploy pipeline runs `--check functions.deployed --check functions.verify-jwt`, which read the management source alone, and `--check hosts.project` reads the public source alone and prints only the host lines. A name the registry does not hold is a usage error, and so are `--check hosts.project` with no `--host` and a `--host` none of whose named checks judges a host. Without it, every check runs.
 *
 * Check lines go to stdout as `PASS <name>` or `FAIL <name>: <finding>`, with the host after the name for a host's line, followed by the note; the summary goes to stderr.
 *
 * Exit codes:
 *
 * - 0: every check passed.
 * - 1: at least one check failed.
 * - 2: the probe could not run (an input file, a source or the environment), or a usage error.
 */

import path from 'node:path';
import { CHECKS, checkLine, keyModelNote, pasteSafe, runChecks } from './probe/checks.mjs';
import { ProbeInputError, readExpected, REPO_ROOT } from './probe/expected.mjs';
import { collect, SourceError } from './probe/sources.mjs';

const SELF = 'infra/scripts/probe-hosted.mjs';
const NAME = 'Hosted conformance probe';
const USAGE = `usage: node ${SELF} --root <dir> [--host <host>]... [--check <name>]...`;

/** One DNS label: lower-case letters, digits and inner hyphens. */
const DNS_LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/** The problem with a `--host` value, or `null` for a bare lower-case host whose lines can be pasted. */
function hostProblem(value) {
  const labels = value.split('.');
  if (value.length > 253 || !labels.every((label) => label.length <= 63 && DNS_LABEL.test(label)))
    return `--host '${value}' is not a bare lower-case host: DNS labels joined by dots, with no scheme, port, path, user info or trailing dot`;
  if (!pasteSafe(value))
    return `--host '${value}' holds a run of 32 or more hexadecimal digits, so a line naming it could not be pasted`;
  return null;
}

/** One line on stdout, where only the check lines, the could-not-run line and the help go. */
function out(line) {
  process.stdout.write(`${line}\n`);
}

// Any way out of this process other than a completed run leaves this status.
process.exitCode = 2;

function couldNotRun(source, reason) {
  const line = `COULD NOT RUN ${source}: ${reason}`;
  out(pasteSafe(line) ? line : `COULD NOT RUN ${source}: the reason was withheld because it fails the paste screen`);
  console.error(`${NAME} — could not run, so no check was made and the verdict is withheld.`);
  process.exitCode = 2;
}

function parseArguments(argv) {
  let root = null;
  const names = new Set();
  const hosts = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '-h' || a === '--help') return { help: true };
    if (a === '--root') {
      const value = argv[i + 1];
      i += 1;
      if (value === undefined || value === '' || value.startsWith('-')) return { error: '--root requires a directory' };
      if (root !== null) return { error: '--root given twice' };
      root = value;
    } else if (a === '--check') {
      const value = argv[i + 1];
      i += 1;
      if (value === undefined || value === '' || value.startsWith('-'))
        return { error: '--check requires a check name' };
      if (!CHECKS.some((c) => c.name === value)) return { error: `--check names no check of the registry: '${value}'` };
      names.add(value);
    } else if (a === '--host') {
      const value = argv[i + 1];
      i += 1;
      if (value === undefined || value.startsWith('--')) return { error: '--host requires a host' };
      const problem = hostProblem(value);
      if (problem !== null) return { error: problem };
      if (hosts.includes(value)) return { error: `--host names '${value}' twice` };
      hosts.push(value);
    } else return { error: `unexpected argument '${a}'` };
  }
  if (root === null) return { error: '--root is required' };
  const checks = names.size === 0 ? CHECKS : CHECKS.filter((c) => names.has(c.name));
  if (hosts.length === 0) {
    const hostOnly = checks.filter((c) => c.run === undefined).map((c) => c.name);
    if (names.size > 0 && hostOnly.length > 0)
      return { error: `--check ${hostOnly.join(', ')} needs at least one --host` };
    return { root: path.resolve(REPO_ROOT, root), checks: checks.filter((c) => c.run !== undefined), hosts };
  }
  if (!checks.some((c) => c.runHost !== undefined))
    return { error: '--host is given, but none of the named checks reads a host' };
  return { root: path.resolve(REPO_ROOT, root), checks, hosts };
}

async function probe(root, checks, hosts) {
  let expected;
  try {
    expected = readExpected({ root });
  } catch (error) {
    if (error instanceof ProbeInputError) return couldNotRun('expected', error.message);
    throw error;
  }

  const sources = [...new Set(checks.map((c) => c.source))];
  let responses;
  try {
    responses = await collect({ sources, expected, env: process.env, hosts });
  } catch (error) {
    if (error instanceof SourceError) return couldNotRun(error.source, error.reason);
    throw error;
  }

  const results = runChecks(expected, responses, checks);
  if (results.length === 0) return couldNotRun('probe', 'no check is registered');
  for (const result of results) out(checkLine(result));
  if (responses.management !== undefined) out(keyModelNote(responses.management.keys));
  const failed = results.filter((r) => !r.pass).length;
  console.error(
    failed === 0
      ? `${NAME} — ${results.length} check(s) passed against project ${expected.ref}.`
      : `${NAME} — ${failed} of ${results.length} check(s) failed against project ${expected.ref}.`
  );
  process.exitCode = failed === 0 ? 0 : 1;
}

const parsed = parseArguments(process.argv.slice(2));
if (parsed.help) {
  out(USAGE);
  process.exitCode = 0;
} else if (parsed.error !== undefined) {
  console.error(`${SELF}: ${parsed.error}`);
  console.error(USAGE);
  process.exitCode = 2;
} else {
  probe(parsed.root, parsed.checks, parsed.hosts).catch((error) => {
    couldNotRun('probe', `an unexpected ${error instanceof Error ? error.name : 'error'} was raised`);
  });
}
