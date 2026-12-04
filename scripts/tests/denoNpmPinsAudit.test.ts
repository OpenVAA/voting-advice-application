/**
 * The dependency-audit gate's second source: the exact `npm:` pins of the Edge Functions, queried against the npm bulk advisory endpoint and merged with the lockfile findings before the baseline is subtracted.
 *
 * Each case is a way that source could pass while measuring nothing: an import it skips, an answer it reads as clean, an advisory it drops, or a Deno-only accepted id it reports as stale. The function trees are written into temporary directories at run time, so no tracked file pins a vulnerable release, and `fetch` is injected, so no case needs the network.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { mergeFindings, partitionFindings } from '../lib/audit-run.mjs';
import { readDenoNpmPins } from '../lib/deno-npm-pins.mjs';
import { advisoriesToFindings, inVulnerableRange, queryBulkAdvisories } from '../lib/npm-bulk-advisories.mjs';

/** The vulnerable release the negative control plants, written only into a temporary tree. */
const PLANTED_IMPORT = "import nodemailer from 'npm:nodemailer@6.9.10';";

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
  it('reads every exact pin of every non-test source file with its file and line', () => {
    const root = tree({
      'a/index.ts': "import { x } from 'npm:@scope/pkg@1.2.3';\nimport other from 'npm:other@4.5.6';\n",
      'a/helper.ts': "import './local.ts';\nimport { y } from 'node:path';\n\nexport { z } from 'npm:third@7.8.9';\n",
      'a/index.test.ts':
        "import { describe } from 'vitest';\nimport x from 'npm:ignored@^9.9.9';\nimport 'jsr:@std/assert';\n"
    });

    expect(readDenoNpmPins(root)).toEqual({
      kind: 'pins',
      pins: [
        { name: 'third', version: '7.8.9', file: 'a/helper.ts', line: 4 },
        { name: '@scope/pkg', version: '1.2.3', file: 'a/index.ts', line: 1 },
        { name: 'other', version: '4.5.6', file: 'a/index.ts', line: 2 }
      ]
    });
  });

  it('reads the pin of a multi-line import on the line of its specifier, and skips prose that only names npm:', () => {
    const root = tree({
      'fn/index.ts': "/** Its `npm:` specifiers only Deno resolves. */\nimport {\n  a,\n  b\n} from 'npm:pkg@1.0.0';\n"
    });

    expect(readDenoNpmPins(root)).toEqual({
      kind: 'pins',
      pins: [{ name: 'pkg', version: '1.0.0', file: 'fn/index.ts', line: 5 }]
    });
  });

  it('reads a specifier on the line after its from or its import(, and a backtick specifier with no interpolation', () => {
    const root = tree({
      'fn/index.ts': [
        "import ok from 'npm:fine@1.0.0';",
        'import nodemailer from',
        "  'npm:nodemailer@6.9.10';",
        'const jose = await import(',
        '  `npm:jose@6.2.18`',
        ');',
        ''
      ].join('\n')
    });

    expect(readDenoNpmPins(root)).toEqual({
      kind: 'pins',
      pins: [
        { name: 'fine', version: '1.0.0', file: 'fn/index.ts', line: 1 },
        { name: 'nodemailer', version: '6.9.10', file: 'fn/index.ts', line: 3 },
        { name: 'jose', version: '6.2.18', file: 'fn/index.ts', line: 5 }
      ]
    });
  });

  it('reads no specifier out of a comment, on one line or across several', () => {
    const root = tree({
      'fn/index.ts': [
        "import ok from 'npm:fine@1.0.0';",
        "// import x from 'npm:pkg@^1.0.0';",
        '/*',
        "import y from 'jsr:@std/assert';",
        '*/',
        ''
      ].join('\n')
    });

    expect(readDenoNpmPins(root)).toEqual({
      kind: 'pins',
      pins: [{ name: 'fine', version: '1.0.0', file: 'fn/index.ts', line: 1 }]
    });
  });

  it('does not run when a /* after code on its line, as in a regex literal, hides an import', () => {
    const root = tree({
      'fn/index.ts': [
        "import ok from 'npm:fine@1.0.0';",
        'const RE = /[/*]/;',
        "import evil from 'npm:evil@^1.0.0';",
        'const x = 1; // */',
        ''
      ].join('\n')
    });

    const read = readDenoNpmPins(root);
    expect(read.kind).toBe('did-not-run');
    expect(read).toHaveProperty('reason', expect.stringContaining('fn/index.ts:3'));
  });

  it('does not run when a // after code on its line, as in a regex literal, hides an import', () => {
    const root = tree({
      'fn/index.ts': [
        "import ok from 'npm:fine@1.0.0';",
        "const RE = /[//]/; const m = await import('npm:evil@^1.0.0');",
        ''
      ].join('\n')
    });

    const read = readDenoNpmPins(root);
    expect(read.kind).toBe('did-not-run');
    expect(read).toHaveProperty('reason', expect.stringContaining('fn/index.ts:2'));
  });

  it.each([
    ['a template literal with an interpolation', 'const m = await import(`npm:pkg@${version}`);'],
    ['a dynamic import of a variable', 'const m = await import(specifier);'],
    ['npm: in code outside a specifier', "const specifier = 'npm:pkg@1.2.3';"]
  ])('does not run on %s, naming its file and line', (_label, line) => {
    const root = tree({ 'fn/index.ts': `import ok from 'npm:fine@1.0.0';\n${line}\n` });

    const read = readDenoNpmPins(root);
    expect(read.kind).toBe('did-not-run');
    expect(read).toHaveProperty('reason', expect.stringContaining('fn/index.ts:2'));
  });

  it.each([
    ['a caret range', "import x from 'npm:pkg@^1.2.3';"],
    ['a dist-tag', "import x from 'npm:pkg@latest';"],
    ['no version at all', "import x from 'npm:pkg';"]
  ])('does not run on an npm: specifier with %s, naming its file and line', (_label, line) => {
    const root = tree({ 'fn/index.ts': `import ok from 'npm:fine@1.0.0';\n${line}\n` });

    const read = readDenoNpmPins(root);
    expect(read.kind).toBe('did-not-run');
    expect(read).toHaveProperty('reason', expect.stringContaining('fn/index.ts:2'));
  });

  it.each([
    ['a jsr: import', "import { assert } from 'jsr:@std/assert@1.0.0';"],
    ['an https: import', "import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';"],
    ['a bare name an import map could point anywhere', "import { z } from 'zod';"],
    ['a dynamic import', "const m = await import('jsr:@std/path');"]
  ])('does not run on %s in a non-test file, naming its file and line', (_label, line) => {
    const root = tree({ 'fn/index.ts': `import ok from 'npm:fine@1.0.0';\n${line}\n` });

    const read = readDenoNpmPins(root);
    expect(read.kind).toBe('did-not-run');
    expect(read).toHaveProperty('reason', expect.stringContaining('fn/index.ts:2'));
  });

  it('does not run on a directory that is missing, holds no source file, or holds no npm: import', () => {
    const root = tree({ 'fn/README.md': 'no source here\n' });
    const noPins = tree({ 'fn/index.ts': "import { join } from 'node:path';\n" });

    expect(readDenoNpmPins(join(root, 'missing')).kind).toBe('did-not-run');
    expect(readDenoNpmPins(root).kind).toBe('did-not-run');
    expect(readDenoNpmPins(noPins).kind).toBe('did-not-run');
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
    const read = readDenoNpmPins(tree({ 'send-email/index.ts': `${PLANTED_IMPORT}\n` }));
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
          title: HIGH_ADVISORY.title,
          vulnerableVersions: HIGH_ADVISORY.vulnerable_versions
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
    { name: 'nodemailer', version: '10.0.11', file: 'account-access/index.ts' },
    { name: 'nodemailer', version: '7.0.10', file: 'send-email/index.ts' }
  ];
  const advisory = {
    package: 'nodemailer',
    id: 1123478,
    severity: 'high',
    url: HIGH_ADVISORY.url,
    title: HIGH_ADVISORY.title,
    vulnerableVersions: HIGH_ADVISORY.vulnerable_versions
  };

  it('keeps the advisories at or above the threshold, in the lockfile findings shape', () => {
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
      dependents: ['send-email/index.ts'],
      pinnedIn: ['send-email/index.ts (nodemailer@7.0.10)']
    });
  });

  it('names every pin of the package when the range cannot be read or matches none of them', () => {
    const unreadable = advisoriesToFindings([{ ...advisory, vulnerableVersions: '6.x' }], pins, 'high');
    const matchesNone = advisoriesToFindings([{ ...advisory, vulnerableVersions: '<1.0.0' }], pins, 'high');

    expect(unreadable[0].dependents).toEqual(['account-access/index.ts', 'send-email/index.ts']);
    expect(matchesNone[0].dependents).toEqual(['account-access/index.ts', 'send-email/index.ts']);
  });
});

describe('inVulnerableRange', () => {
  it.each([
    ['6.9.10', '>=3.0.0 <=7.0.10', true],
    ['10.0.11', '<=9.0.0', false],
    ['1.2.3', '<1.2.3-beta.2', false],
    ['1.2.3', '>=1.2.3-rc.1 <1.2.4', true],
    ['2.0.0', '<1.0.0 || >=2.0.0', true],
    ['1.5.0', '<1.0.0 || >=2.0.0', false],
    ['1.0.0', '*', true],
    ['1.0.0', '1.x', undefined]
  ])('places %s against %s as %s', (version, range, expected) => {
    expect(inVulnerableRange(version, range)).toBe(expected);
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
    dependents: ['identity-callback/index.ts'],
    pinnedIn: ['identity-callback/index.ts (jose@6.2.12)']
  };

  it("keeps one row per advisory id, with both sources' dependents", () => {
    const both = {
      ...denoOnly,
      id: 1,
      package: 'tar',
      dependents: ['fn/index.ts'],
      pinnedIn: ['fn/index.ts (tar@6.0.0)']
    };

    const merged = mergeFindings([lockfile], [both, denoOnly]);

    expect(merged.map((finding: { id: number }) => finding.id)).toEqual([1, 2]);
    expect(merged[0].dependents).toEqual(['tar@npm:6.0.0', 'fn/index.ts']);
    expect(merged[0].pinnedIn).toEqual(['fn/index.ts (tar@6.0.0)']);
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
