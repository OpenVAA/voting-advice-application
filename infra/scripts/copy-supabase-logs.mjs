#!/usr/bin/env node

/**
 * COPY SUPABASE LOGS -- write one UTC day of a hosted Supabase project's logs to files, for a store that keeps them longer than the platform does.
 *
 * What it reads: the Management API's log query, `GET /v1/projects/{ref}/analytics/endpoints/logs`, with the access token from `SUPABASE_ACCESS_TOKEN`. Each request names one source of the unified `logs` table and one time window through `sql`, `iso_timestamp_start` and `iso_timestamp_end`. The day is read hour by hour; a window that returns as many rows as the limit is split in two and read again, down to one second, so a busy hour loses no line. A window of one second that is still full is written as it is and counted as truncated.
 *
 * What it writes: `<out>/<ref>/<table>/<YYYY-MM-DD>/<HH>.ndjson.gz`, one JSON object per line as the API returned it, for every hour that has a line. The lines hold network addresses and user ids, which are personal data: the store they go to needs a retention period.
 *
 * With `--dry-run` it reads the last hour of each table instead, writes nothing, and prints per table the number of rows and the names of the first row's fields, never a value. Run it once against a new project or after the platform changes its log schema.
 *
 * Environment:
 *
 * - `SUPABASE_ACCESS_TOKEN`: the Management API access token, sent as a bearer token and never printed.
 * - `COPY_LOGS_API_URL`: test seam: the base address of the Management API (default https://api.supabase.com).
 *
 * Usage:
 *
 * ```sh
 * node infra/scripts/copy-supabase-logs.mjs --ref <project ref> --out <dir> [--date <YYYY-MM-DD>] [--table <name>]... [--limit <n>]
 * node infra/scripts/copy-supabase-logs.mjs --ref <project ref> --dry-run [--table <name>]...
 * ```
 *
 * `--date` is the UTC day to copy, yesterday by default. `--table`, which may be repeated, replaces the default tables. `--limit` is the most rows one request asks for, 1000 by default.
 *
 * One line per table goes to stdout: `<table> rows <n> files <n> truncated <n>`, or in a dry run `<table> rows <n> fields <a,b,...>`.
 *
 * Exit codes:
 *
 * - 0: every table was read.
 * - 1: at least one table could not be read, or a window was truncated.
 * - 2: a usage error or a missing access token.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

/** The log sources of a hosted project, the values of the `source` column. */
export const DEFAULT_TABLES = [
  'auth_logs',
  'edge_logs',
  'function_edge_logs',
  'function_logs',
  'postgres_logs',
  'postgrest_logs',
  'auth_audit_logs',
  'realtime_logs',
  'storage_logs'
];

const HOUR_MS = 3_600_000;
const MIN_WINDOW_MS = 1000;
/** The columns asked of the unified `logs` table. The API refuses `*`; a column it does not know is left out and the query sent again. */
const COLUMNS = ['id', 'timestamp', 'event_message', 'log_attributes'];

/** The API admits 30 requests a minute. */
const REQUEST_INTERVAL_MS = 2100;

/**
 * Read one window of one table, splitting it while it comes back full.
 * @param query - Reads one window: resolves to the rows the API returned.
 * @param start - Start of the window, in milliseconds.
 * @param end - End of the window, in milliseconds.
 * @param limit - The most rows one request returns.
 * @returns The rows of the window and the number of one-second windows that were still full.
 */
export async function readWindow(query, start, end, limit) {
  const rows = await query(start, end);
  if (rows.length < limit) return { rows, truncated: 0 };
  if (end - start <= MIN_WINDOW_MS) return { rows, truncated: 1 };
  const middle = start + Math.floor((end - start) / 2);
  const first = await readWindow(query, start, middle, limit);
  const second = await readWindow(query, middle, end, limit);
  return { rows: [...first.rows, ...second.rows], truncated: first.truncated + second.truncated };
}

/**
 * Build the function that reads one window of one table from the Management API.
 * @param options.apiUrl - Base address of the Management API.
 * @param options.ref - The project's ref.
 * @param options.token - The access token.
 * @param options.table - The log table.
 * @param options.limit - The most rows one request asks for.
 * @param options.fetchFn - The fetch to call.
 * @param options.wait - Waits between requests.
 * @returns The window reader `readWindow` takes.
 */
export function windowQuery({ apiUrl, ref, token, table, limit, fetchFn, wait }) {
  const columns = [...COLUMNS];
  return async function query(start, end) {
    for (;;) {
      await wait();
      const url = new URL(`/v1/projects/${ref}/analytics/endpoints/logs`, apiUrl);
      url.searchParams.set('sql', `select ${columns.join(', ')} from logs where source = '${table}' limit ${limit}`);
      url.searchParams.set('iso_timestamp_start', new Date(start).toISOString());
      url.searchParams.set('iso_timestamp_end', new Date(end).toISOString());
      const response = await fetchFn(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(`the API answered ${response.status}`);
      const body = await response.json();
      if (body?.error) {
        const message = typeof body.error === 'string' ? body.error : (body.error.message ?? 'no message');
        const unknown = /Field "([a-z_]+)" does not exist/.exec(message)?.[1];
        if (unknown && columns.length > 1 && columns.includes(unknown)) {
          columns.splice(columns.indexOf(unknown), 1);
          continue;
        }
        throw new Error(`the API refused the query: ${message}`);
      }
      if (!Array.isArray(body?.result))
        throw new Error(`the answer has no result list; its fields are ${Object.keys(body ?? {}).join(',') || 'none'}`);
      return body.result;
    }
  };
}

/**
 * Copy one UTC day of one table into hourly files.
 * @param options.query - The window reader.
 * @param options.dayStart - Start of the day, in milliseconds.
 * @param options.limit - The most rows one request returns.
 * @param options.dir - The directory of the day's files.
 * @returns Counts of rows, files and truncated windows.
 */
export async function copyDay({ query, dayStart, limit, dir }) {
  const counts = { rows: 0, files: 0, truncated: 0 };
  for (let hour = 0; hour < 24; hour++) {
    const start = dayStart + hour * HOUR_MS;
    const { rows, truncated } = await readWindow(query, start, start + HOUR_MS, limit);
    counts.truncated += truncated;
    if (!rows.length) continue;
    mkdirSync(dir, { recursive: true });
    const lines = rows.map((row) => JSON.stringify(row)).join('\n') + '\n';
    writeFileSync(path.join(dir, `${String(hour).padStart(2, '0')}.ndjson.gz`), gzipSync(lines));
    counts.rows += rows.length;
    counts.files += 1;
  }
  return counts;
}

function usage(message) {
  console.error(`copy-supabase-logs.mjs: ${message}`);
  console.error(
    'usage: copy-supabase-logs.mjs --ref <ref> (--out <dir> [--date <YYYY-MM-DD>] | --dry-run) [--table <name>]... [--limit <n>]'
  );
  return 2;
}

/**
 * Run the script.
 * @param argv - The arguments after the script's name.
 * @param env - The environment.
 * @param deps - Test seams: the fetch, the clock and the wait between requests.
 * @returns The exit code.
 */
export async function main(argv, env, deps = {}) {
  const fetchFn = deps.fetchFn ?? fetch;
  const now = deps.now ?? Date.now;
  const options = { tables: [], limit: 1000, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (['--ref', '--out', '--date', '--table', '--limit'].includes(arg)) {
      const value = argv[++i];
      if (value === undefined) return usage(`${arg} needs a value`);
      if (arg === '--table') options.tables.push(value);
      else options[arg.slice(2)] = value;
    } else return usage(`unknown argument ${arg}`);
  }
  if (!/^[a-z]{20}$/.test(options.ref ?? '')) return usage('--ref must be a project ref of 20 lower-case letters');
  if (options.tables.some((table) => !/^[a-z_]+$/.test(table)))
    return usage('--table takes lower-case letters and underscores');
  const limit = Number(options.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 10000)
    return usage('--limit must be a whole number from 1 to 10000');
  if (options.dryRun === Boolean(options.out)) return usage('give either --out or --dry-run');
  const token = env.SUPABASE_ACCESS_TOKEN;
  if (!token) return usage('SUPABASE_ACCESS_TOKEN is not set');

  let dayStart;
  if (options.date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(options.date) || Number.isNaN(Date.parse(`${options.date}T00:00:00Z`)))
      return usage('--date must be YYYY-MM-DD');
    dayStart = Date.parse(`${options.date}T00:00:00Z`);
  } else {
    dayStart = Math.floor(now() / (24 * HOUR_MS)) * 24 * HOUR_MS - 24 * HOUR_MS;
  }
  const day = new Date(dayStart).toISOString().slice(0, 10);

  let last = 0;
  const wait =
    deps.wait ??
    (async () => {
      const due = last + REQUEST_INTERVAL_MS - Date.now();
      if (due > 0) await new Promise((resolve) => setTimeout(resolve, due));
      last = Date.now();
    });

  let failed = false;
  for (const table of options.tables.length ? options.tables : DEFAULT_TABLES) {
    const query = windowQuery({
      apiUrl: env.COPY_LOGS_API_URL ?? 'https://api.supabase.com',
      ref: options.ref,
      token,
      table,
      limit,
      fetchFn,
      wait
    });
    try {
      if (options.dryRun) {
        const rows = await query(now() - HOUR_MS, now());
        console.info(`${table} rows ${rows.length} fields ${Object.keys(rows[0] ?? {}).join(',') || '-'}`);
      } else {
        const counts = await copyDay({ query, dayStart, limit, dir: path.join(options.out, options.ref, table, day) });
        console.info(`${table} rows ${counts.rows} files ${counts.files} truncated ${counts.truncated}`);
        if (counts.truncated) failed = true;
      }
    } catch (e) {
      failed = true;
      console.info(`${table} could not be read: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), process.env);
}
