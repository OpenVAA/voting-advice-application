/**
 * The dependency-audit gate's second source: the npm releases the Edge Functions load, as `deno info --json` reports them, queried against the npm bulk advisory endpoint and merged with the lockfile findings before the baseline is subtracted.
 *
 * Each case is a way that source could pass while measuring nothing: a module it cannot see, an answer it reads as clean, an advisory it drops, or a Deno-only accepted id it reports as stale. `deno info` is injected, so no tracked file pins a vulnerable release, save in one case that runs the workspace Deno on a tree importing only `node:path`; `fetch` is injected, so no case needs the network.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { mergeFindings, partitionFindings } from '../lib/audit-run.mjs';
import { readDenoNpmPins } from '../lib/deno-npm-pins.mjs';
import { advisoriesToFindings, queryBulkAdvisories } from '../lib/npm-bulk-advisories.mjs';

const trees: Array<string> = [];

/**
 * Write `files` into a fresh temporary directory and return its path.
 * @param files - Source text by path relative to the tree.
 */
function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'deno-pins-'));
  trees.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

afterEach(() => {
  for (const root of trees.splice(0)) rmSync(root, { recursive: true, force: true });
});

type DenoInfo = { modules?: Array<Record<string, unknown>>; npmPackages?: Record<string, unknown> };

/**
 * A `deno info` runner that answers each entry point from `infos`, and records the entries it was asked for.
 * @param infos - The JSON `deno info --json` prints, by entry point.
 * @param status - The exit status of every run.
 */
function fakeDenoInfo(infos: Record<string, DenoInfo | string>, status: number | null = 0) {
  const entries: Array<string> = [];
  function runDenoInfo(entry: string) {
    entries.push(entry);
    const info = infos[entry] ?? {};
    return { status, stdout: typeof info === 'string' ? info : JSON.stringify(info), stderr: 'deno failed' };
  }
  return { entries, runDenoInfo };
}

/**
 * The `deno info` JSON of a function whose graph pulls in `packages`.
 * @param packages - `name@version` of each npm release.
 * @param specifiers - The specifiers of its modules.
 * @param imported - `name@version` of each release the function imports as an `npm:` module; the others are only
 *   dependencies of those.
 */
function info(
  packages: Array<string>,
  specifiers: Array<string> = ['file:///fn/index.ts'],
  imported: Array<string> = packages
): DenoInfo {
  return {
    modules: [
      ...specifiers.map((specifier) => ({ kind: 'esm', specifier })),
      ...imported.map((key) => ({ kind: 'npm', specifier: `npm:${key}`, npmPackage: key }))
    ],
    npmPackages: Object.fromEntries(
      packages.map((key) => {
        const at = key.lastIndexOf('@');
        return [key, { name: key.slice(0, at), version: key.slice(at + 1), dependencies: [] }];
      })
    )
  };
}

/**
 * A `fetch` that records its calls and answers `status` with `body`.
 * @param status - The HTTP status to answer.
 * @param body - The response body text.
 */
function fakeFetch(status: number, body: string) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  async function fetchImpl(url: string | URL | Request, init?: RequestInit): Promise<Response> {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(body, { status });
  }
  return { calls, fetchImpl: fetchImpl as typeof fetch };
}

const HIGH_ADVISORY = {
  id: 1123478,
  url: 'https://github.com/advisories/GHSA-rcmh-qjqh-p98v',
  title: 'addressparser is vulnerable to DoS caused by recursive calls',
  severity: 'high',
  vulnerable_versions: '>=3.0.0 <=7.0.10'
};

describe('readDenoNpmPins', () => {
  it('reads every npm release of every function directory, skipping _-prefixed module directories, and marks the imported ones direct', () => {
    const root = tree({ 'b/index.ts': '', 'a/index.ts': '', '_shared/clients.ts': '' });
    const { entries, runDenoInfo } = fakeDenoInfo({
      'a/index.ts': info(['@scope/pkg@1.2.3', 'tslib@2.8.1'], undefined, ['@scope/pkg@1.2.3']),
      'b/index.ts': info(['other@4.5.6'])
    });

    expect(readDenoNpmPins(root, { runDenoInfo })).toEqual({
      kind: 'pins',
      pins: [
        { name: '@scope/pkg', version: '1.2.3', file: 'a/index.ts', direct: true },
        { name: 'tslib', version: '2.8.1', file: 'a/index.ts', direct: false },
        { name: 'other', version: '4.5.6', file: 'b/index.ts', direct: true }
      ]
    });
    expect(entries).toEqual(['a/index.ts', 'b/index.ts']);
  });

  it.each([
    ['a jsr: module', 'jsr:@std/assert@1.0.0'],
    ['a jsr module Deno fetched over https', 'https://jsr.io/@std/assert/1.0.0/mod.ts'],
    ['an http: module', 'http://deno.land/std@0.168.0/http/server.ts']
  ])('does not run on %s, naming the function and the module', (_label, specifier) => {
    const root = tree({ 'fn/index.ts': '' });
    const { runDenoInfo } = fakeDenoInfo({
      'fn/index.ts': info(['fine@1.0.0'], ['file:///fn/index.ts', specifier])
    });

    const read = readDenoNpmPins(root, { runDenoInfo });
    expect(read.kind).toBe('did-not-run');
    expect(read).toHaveProperty('reason', expect.stringContaining('fn/index.ts'));
    expect(read).toHaveProperty('reason', expect.stringContaining(specifier));
  });

  it('does not run on a module Deno could not resolve', () => {
    const root = tree({ 'fn/index.ts': '' });
    const unresolved = info(['fine@1.0.0']);
    unresolved.modules?.push({ specifier: 'file:///fn/missing.ts', error: 'Module not found' });

    const read = readDenoNpmPins(root, { runDenoInfo: fakeDenoInfo({ 'fn/index.ts': unresolved }).runDenoInfo });
    expect(read.kind).toBe('did-not-run');
    expect(read).toHaveProperty('reason', expect.stringContaining('file:///fn/missing.ts'));
  });

  it.each([
    ['exits non-zero', fakeDenoInfo({ 'fn/index.ts': info(['fine@1.0.0']) }, 1)],
    ['is killed by a signal', fakeDenoInfo({ 'fn/index.ts': info(['fine@1.0.0']) }, null)],
    ['prints something other than JSON', fakeDenoInfo({ 'fn/index.ts': 'error: not json' })],
    ['names no npm package', fakeDenoInfo({ 'fn/index.ts': info([]) })]
  ])('does not run when deno info %s', (_label, { runDenoInfo }) => {
    const read = readDenoNpmPins(tree({ 'fn/index.ts': '' }), { runDenoInfo });

    expect(read.kind).toBe('did-not-run');
    expect(read).toHaveProperty('reason', expect.stringContaining('fn/index.ts'));
  });

  it('does not run on a directory that is missing or holds no function directory', () => {
    const root = tree({ '_shared/clients.ts': '' });
    const { entries, runDenoInfo } = fakeDenoInfo({});

    expect(readDenoNpmPins(join(root, 'missing'), { runDenoInfo }).kind).toBe('did-not-run');
    expect(readDenoNpmPins(root, { runDenoInfo }).kind).toBe('did-not-run');
    expect(entries).toEqual([]);
  });

  it('asks the workspace Deno, and does not run on a function that loads no npm package', () => {
    const root = tree({ 'fn/index.ts': "import { join } from 'node:path';\nexport const x = join('a', 'b');\n" });

    const read = readDenoNpmPins(root);
    expect(read).toEqual({ kind: 'did-not-run', reason: 'deno info --json fn/index.ts names no npm package.' });
  });
});

describe('queryBulkAdvisories', () => {
  const pins = [
    { name: 'nodemailer', version: '10.0.11' },
    { name: 'jose', version: '6.2.12' },
    { name: 'nodemailer', version: '10.0.11' }
  ];

  it('POSTs every pinned package and version once', async () => {
    const { calls, fetchImpl } = fakeFetch(200, '{}');

    await queryBulkAdvisories(pins, { fetchImpl, url: 'https://registry.test/bulk' });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://registry.test/bulk');
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ nodemailer: ['10.0.11'], jose: ['6.2.12'] });
  });

  it('is clean on a 200 with no advisory', async () => {
    expect(await queryBulkAdvisories(pins, fakeFetch(200, '{}'))).toEqual({ kind: 'clean' });
  });

  it('reports the planted release as a finding carrying the numeric advisory id', async () => {
    const read = readDenoNpmPins(tree({ 'support-notify/index.ts': '' }), {
      runDenoInfo: fakeDenoInfo({ 'support-notify/index.ts': info(['nodemailer@6.9.10']) }).runDenoInfo
    });
    if (read.kind !== 'pins') throw new Error(`the planted tree was not read: ${read.reason}`);
    const { calls, fetchImpl } = fakeFetch(200, JSON.stringify({ nodemailer: [HIGH_ADVISORY] }));

    const query = await queryBulkAdvisories(read.pins, { fetchImpl });

    expect(JSON.parse(String(calls[0].init.body))).toEqual({ nodemailer: ['6.9.10'] });
    expect(query).toEqual({
      kind: 'findings',
      advisories: [
        {
          package: 'nodemailer',
          id: 1123478,
          severity: 'high',
          url: HIGH_ADVISORY.url,
          title: HIGH_ADVISORY.title
        }
      ]
    });
  });

  it.each([
    ['a 500', () => fakeFetch(500, '{}').fetchImpl],
    ['a 404', () => fakeFetch(404, 'not found').fetchImpl],
    ['a 200 whose body is not JSON', () => fakeFetch(200, '<html>maintenance</html>').fetchImpl],
    ['a 200 whose body is an array', () => fakeFetch(200, '[]').fetchImpl],
    [
      'an advisory whose id is a GHSA string',
      () => fakeFetch(200, JSON.stringify({ nodemailer: [{ ...HIGH_ADVISORY, id: 'GHSA-rcmh-qjqh-p98v' }] })).fetchImpl
    ],
    [
      'a fetch that throws',
      () =>
        (async () => {
          throw new Error('getaddrinfo ENOTFOUND registry.npmjs.org');
        }) as typeof fetch
    ]
  ])('does not run on %s', async (_label, makeFetch) => {
    const query = await queryBulkAdvisories(pins, { fetchImpl: makeFetch() });

    expect(query.kind).toBe('did-not-run');
  });

  it('does not run with no pin to query', async () => {
    expect((await queryBulkAdvisories([], fakeFetch(200, '{}'))).kind).toBe('did-not-run');
  });
});

describe('advisoriesToFindings', () => {
  const pins = [
    { name: 'nodemailer', version: '10.0.11', file: 'account-access/index.ts', direct: true },
    { name: 'nodemailer', version: '7.0.10', file: 'support-notify/index.ts', direct: true },
    { name: 'jose', version: '6.2.18', file: 'identity-callback/index.ts', direct: true }
  ];
  const advisory = {
    package: 'nodemailer',
    id: 1123478,
    severity: 'high',
    url: HIGH_ADVISORY.url,
    title: HIGH_ADVISORY.title
  };

  it('keeps the advisories at or above the threshold, in the lockfile findings shape, naming every pin of the package', () => {
    const findings = advisoriesToFindings(
      [advisory, { ...advisory, id: 2, severity: 'critical' }, { ...advisory, id: 3, severity: 'moderate' }],
      pins,
      'high'
    );

    expect(findings.map((finding: { id: number }) => finding.id)).toEqual([1123478, 2]);
    expect(findings[0]).toEqual({
      id: 1123478,
      package: 'nodemailer',
      severity: 'high',
      ghsa: 'GHSA-rcmh-qjqh-p98v',
      issue: HIGH_ADVISORY.title,
      url: HIGH_ADVISORY.url,
      dependents: ['account-access/index.ts (nodemailer@10.0.11)', 'support-notify/index.ts (nodemailer@7.0.10)']
    });
  });
});

/**
 * The advisory ids of `rows` joined into one line, so a failure reads as two short strings.
 * @param rows - Findings, or bare ids.
 */
function ids(rows: Array<{ id: number } | number>): string {
  return rows.map((row) => (typeof row === 'number' ? row : row.id)).join(',');
}

describe('merging and partitioning the two sources', () => {
  const lockfile = {
    id: 1,
    package: 'tar',
    severity: 'high',
    ghsa: 'GHSA-a',
    issue: 'a',
    url: 'u',
    dependents: ['tar@npm:6.0.0']
  };
  const denoOnly = {
    id: 2,
    package: 'jose',
    severity: 'high',
    ghsa: 'GHSA-b',
    issue: 'b',
    url: 'u',
    dependents: ['identity-callback/index.ts (jose@6.2.12)']
  };

  it("keeps one row per advisory id, with both sources' dependents", () => {
    const both = {
      ...denoOnly,
      id: 1,
      package: 'tar',
      dependents: ['fn/index.ts (tar@6.0.0)']
    };

    const merged = mergeFindings([lockfile], [both, denoOnly]);

    expect(merged.map((finding: { id: number }) => finding.id)).toEqual([1, 2]);
    expect(merged[0].dependents).toEqual(['tar@npm:6.0.0', 'fn/index.ts (tar@6.0.0)']);
  });

  it('reports nothing fresh and nothing stale when every finding of either source is accepted', () => {
    const findings = mergeFindings([lockfile], [denoOnly]);

    const { accepted, fresh, stale } = partitionFindings(new Set([1, 2]), findings);

    expect(ids(accepted)).toBe('1,2');
    expect(ids(fresh)).toBe('');
    expect(ids(stale)).toBe('');
  });

  it('reports a Deno finding outside the baseline as fresh', () => {
    const findings = mergeFindings([lockfile], [denoOnly, { ...denoOnly, id: 3 }]);

    const { fresh } = partitionFindings(new Set([1, 2]), findings);

    expect(ids(fresh)).toBe('3');
  });

  it('reports an accepted id neither source found as stale', () => {
    const { accepted, stale } = partitionFindings(new Set([1, 2, 4]), mergeFindings([lockfile], [denoOnly]));

    expect(ids(accepted)).toBe('1,2');
    expect(ids(stale)).toBe('4');
  });
});
