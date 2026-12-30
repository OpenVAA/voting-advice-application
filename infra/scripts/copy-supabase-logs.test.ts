/**
 * The copy of a hosted project's logs: the window split as a pure function, and the script's run against a stub of the Management API's log query.
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TABLES, main, readWindow } from './copy-supabase-logs.mjs';

const REF = 'abcdefghijklmnopqrst';
const TOKEN = 'copy-logs-test-value';
const DAY = Date.parse('2026-12-27T00:00:00Z');
const HOUR = 3_600_000;

/** A stub API holding rows by table; it answers a window with its rows in time order, at most the query's limit. */
function stubApi(rows: Record<string, Array<{ at: number; line: string }>>) {
  const requests: Array<{ table: string; start: number; end: number; authorization: string | null }> = [];
  const fetchFn = vi.fn(async (url: URL, init: { headers: Record<string, string> }) => {
    const sql = url.searchParams.get('sql') ?? '';
    const [, columns, table, limit] =
      /^select ([a-z_, ]+) from logs where source = '([a-z_]+)' limit (\d+)$/.exec(sql) ?? [];
    if (columns?.includes('id')) return Response.json({ result: null, error: 'Field "id" does not exist.' });
    const start = Date.parse(url.searchParams.get('iso_timestamp_start') ?? '');
    const end = Date.parse(url.searchParams.get('iso_timestamp_end') ?? '');
    requests.push({ table, start, end, authorization: init.headers.Authorization ?? null });
    if (table === 'postgres_logs') return new Response('{}', { status: 500 });
    const result = (rows[table] ?? [])
      .filter((row) => row.at >= start && row.at < end)
      .slice(0, Number(limit))
      .map((row) => ({ timestamp: row.at, event_message: row.line }));
    return Response.json({ result });
  });
  return { fetchFn, requests };
}

describe('readWindow', () => {
  it('splits a full window until every part is under the limit, and loses no row', async () => {
    const all = Array.from({ length: 10 }, (_, i) => i * 1000);
    async function query(start: number, end: number) {
      return all.filter((at) => at >= start && at < end).slice(0, 4);
    }

    const { rows, truncated } = await readWindow(query, 0, 16_000, 4);

    expect(rows).toEqual(all);
    expect(truncated).toBe(0);
  });

  it('counts a one-second window that is still full as truncated', async () => {
    const { rows, truncated } = await readWindow(async () => [1, 2], 0, 1000, 2);

    expect(rows).toEqual([1, 2]);
    expect(truncated).toBe(1);
  });
});

describe('copy-supabase-logs', () => {
  let out: string;
  let lines: Array<string>;

  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'copy-logs-'));
    lines = [];
    vi.spyOn(console, 'info').mockImplementation((line: string) => void lines.push(line));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(out, { recursive: true, force: true });
  });

  function run(argv: Array<string>, fetchFn: unknown, env: Record<string, string> = { SUPABASE_ACCESS_TOKEN: TOKEN }) {
    return main(argv, env, { fetchFn, wait: async () => undefined, now: () => DAY + 26 * HOUR });
  }

  it('writes one gzip file per hour that has a line, for yesterday by default, and sends the token as a bearer', async () => {
    const { fetchFn, requests } = stubApi({
      auth_logs: [
        { at: DAY + 5 * HOUR + 1, line: 'a' },
        { at: DAY + 5 * HOUR + 2, line: 'b' },
        { at: DAY + 23 * HOUR + 59 * 60_000, line: 'c' },
        { at: DAY + 24 * HOUR, line: 'the next day' }
      ]
    });

    const code = await run(['--ref', REF, '--out', out, '--table', 'auth_logs'], fetchFn);

    expect(code).toBe(0);
    const dir = join(out, REF, 'auth_logs', '2026-12-27');
    expect(readdirSync(dir).sort()).toEqual(['05.ndjson.gz', '23.ndjson.gz']);
    expect(
      gunzipSync(readFileSync(join(dir, '05.ndjson.gz')))
        .toString()
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l).event_message)
    ).toEqual(['a', 'b']);
    expect(lines).toEqual(['auth_logs rows 3 files 2 truncated 0']);
    expect(requests).toHaveLength(24);
    expect(requests.every((r) => r.authorization === `Bearer ${TOKEN}`)).toBe(true);
    expect(lines.join('\n')).not.toContain(TOKEN);
  });

  it('reads a busy hour in parts when the limit is reached', async () => {
    const busy = Array.from({ length: 9 }, (_, i) => ({ at: DAY + i * 60_000, line: `l${i}` }));
    const { fetchFn } = stubApi({ auth_logs: busy });

    const code = await run(
      ['--ref', REF, '--out', out, '--table', 'auth_logs', '--limit', '4', '--date', '2026-12-27'],
      fetchFn
    );

    expect(code).toBe(0);
    expect(lines).toEqual(['auth_logs rows 9 files 1 truncated 0']);
  });

  it('goes on to the next table and exits 1 when one table cannot be read', async () => {
    const { fetchFn } = stubApi({});

    const code = await run(['--ref', REF, '--out', out], fetchFn);

    expect(code).toBe(1);
    expect(lines).toHaveLength(DEFAULT_TABLES.length);
    expect(lines).toContain('postgres_logs could not be read: the API answered 500');
  });

  it('names the fields of an answer that has no result list', async () => {
    const fetchFn = vi.fn(async () => Response.json({ data: [] }));

    const code = await run(['--ref', REF, '--dry-run', '--table', 'auth_logs'], fetchFn);

    expect(code).toBe(1);
    expect(lines).toEqual(['auth_logs could not be read: the answer has no result list; its fields are data']);
  });

  it('prints field names and no value in a dry run, and writes nothing', async () => {
    const { fetchFn, requests } = stubApi({ auth_logs: [{ at: DAY + 25 * HOUR + 1, line: 'secret-looking value' }] });

    const code = await run(['--ref', REF, '--dry-run', '--table', 'auth_logs'], fetchFn);

    expect(code).toBe(0);
    expect(lines).toEqual(['auth_logs rows 1 fields timestamp,event_message']);
    expect(requests).toHaveLength(1);
    expect(readdirSync(out)).toEqual([]);
  });

  it.each([
    [['--out', '/tmp/x']],
    [['--ref', 'Not-A-Ref', '--out', '/tmp/x']],
    [['--ref', REF]],
    [['--ref', REF, '--out', '/tmp/x', '--dry-run']],
    [['--ref', REF, '--out', '/tmp/x', '--table', 'auth_logs; drop']],
    [['--ref', REF, '--out', '/tmp/x', '--date', '27.12.2026']],
    [['--ref', REF, '--out', '/tmp/x', '--limit', '0']]
  ])('refuses %j as a usage error without a request', async (argv) => {
    const fetchFn = vi.fn();

    expect(await run(argv, fetchFn)).toBe(2);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('refuses to run without the access token', async () => {
    const fetchFn = vi.fn();

    expect(await run(['--ref', REF, '--dry-run'], fetchFn, {})).toBe(2);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
