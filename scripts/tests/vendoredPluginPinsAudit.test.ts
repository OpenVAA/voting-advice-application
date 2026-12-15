/**
 * The dependency-audit gate's third source: the inlang plugin bundles the frontend vendors, read from their provenance records as pins for the npm bulk advisory query and merged with the other two sources' findings.
 *
 * Each case is a way that source could pass while measuring nothing: a record it reads as no pin, a broken file it reads as an empty list, or a finding it loses in the merge. `fetch` is injected, so no case needs the network.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { mergeFindings, partitionFindings } from '../lib/audit-run.mjs';
import { advisoriesToFindings, queryBulkAdvisories } from '../lib/npm-bulk-advisories.mjs';
import { readVendoredPluginPins } from '../lib/vendored-plugin-pins.mjs';

/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const trees: Array<string> = [];

/**
 * Write `text` as `i18n-plugins/PROVENANCE.json` in a fresh temporary directory and return the directory and the file.
 * @param text - The file's content.
 */
function provenance(text: string): { root: string; path: string } {
  const root = mkdtempSync(join(tmpdir(), 'vendored-pins-'));
  trees.push(root);
  const path = join(root, 'i18n-plugins', 'PROVENANCE.json');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return { root, path };
}

afterEach(() => {
  for (const root of trees.splice(0)) rmSync(root, { recursive: true, force: true });
});

const RECORD = { file: 'plugin.js', package: '@inlang/plugin-x', version: '1.2.3' };

describe('readVendoredPluginPins', () => {
  it('reads one direct pin per record, its file relative to the root', () => {
    const { root, path } = provenance(JSON.stringify({ bundles: [RECORD] }));

    expect(readVendoredPluginPins(path, root)).toEqual({
      kind: 'pins',
      pins: [{ name: '@inlang/plugin-x', version: '1.2.3', file: join('i18n-plugins', 'plugin.js'), direct: true }]
    });
  });

  it("reads every record of the frontend's own PROVENANCE.json", () => {
    const read = readVendoredPluginPins(join(REPO_ROOT, 'apps/frontend/i18n-plugins/PROVENANCE.json'), REPO_ROOT);

    expect(read.kind).toBe('pins');
    if (read.kind !== 'pins') return;
    expect(read.pins.map((pin) => pin.name).sort()).toEqual([
      '@inlang/plugin-m-function-matcher',
      '@inlang/plugin-message-format'
    ]);
    for (const pin of read.pins) expect(pin.file).toMatch(/^apps\/frontend\/i18n-plugins\/[^/]+\.js$/);
  });

  it.each([
    ['a missing file', null],
    ['a body that is not JSON', '{'],
    ['no bundles', JSON.stringify({ note: 'x' })],
    ['an empty bundles list', JSON.stringify({ bundles: [] })],
    ['a record without a version', JSON.stringify({ bundles: [{ ...RECORD, version: '' }] })],
    ['a record that is not an object', JSON.stringify({ bundles: [null] })]
  ])('does not run on %s', (_case, text) => {
    const { root, path } = provenance('{}');
    const target = text === null ? join(root, 'missing.json') : path;
    if (text !== null) writeFileSync(path, text);

    expect(readVendoredPluginPins(target, root).kind).toBe('did-not-run');
  });
});

describe('the vendored source in the gate', () => {
  const pins = [{ name: '@inlang/plugin-x', version: '1.2.3', file: 'i18n-plugins/plugin.js', direct: true }];

  it('turns an advisory against a vendored plugin into a finding that names its bundle', async () => {
    const advisory = { id: 7, severity: 'high', url: 'https://github.com/advisories/GHSA-x', title: 'Bad' };
    let body = '';
    const fetchImpl = (async (_url: string, init: { body: string }) => {
      body = init.body;
      return new Response(JSON.stringify({ '@inlang/plugin-x': [advisory] }), { status: 200 });
    }) as unknown as typeof fetch;

    const query = await queryBulkAdvisories(pins, { fetchImpl });

    expect(JSON.parse(body)).toEqual({ '@inlang/plugin-x': ['1.2.3'] });
    expect(query.kind).toBe('findings');
    if (query.kind !== 'findings') return;
    const findings = advisoriesToFindings(query.advisories, pins, 'moderate');
    expect(findings).toEqual([
      expect.objectContaining({
        id: 7,
        package: '@inlang/plugin-x',
        dependents: ['i18n-plugins/plugin.js (@inlang/plugin-x@1.2.3)']
      })
    ]);
  });

  it('keeps a vendored-only finding through the three-way merge and reports it as fresh', () => {
    const base = { severity: 'high', ghsa: 'GHSA-x', issue: 'Bad', url: 'u' };
    const lockfile = [{ ...base, id: 1, package: 'tar', dependents: ['tar@npm:6.0.0'] }];
    const deno = [{ ...base, id: 1, package: 'tar', dependents: ['fn/index.ts (tar@6.0.0)'] }];
    const vendored = [{ ...base, id: 7, package: '@inlang/plugin-x', dependents: ['i18n-plugins/plugin.js'] }];

    const merged = mergeFindings(mergeFindings(lockfile, deno), vendored);
    const { accepted, fresh, stale } = partitionFindings(new Set([1]), merged);

    expect(accepted.map((finding: { id: number }) => finding.id)).toEqual([1]);
    expect(fresh.map((finding: { id: number }) => finding.id)).toEqual([7]);
    expect(stale).toEqual([]);
  });
});
