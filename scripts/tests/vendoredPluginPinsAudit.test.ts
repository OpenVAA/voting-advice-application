/**
 * The reader of the dependency-audit gate's third source: the inlang plugin bundles the frontend vendors, read from their provenance records as pins for the npm bulk advisory query.
 *
 * Each case is a way the reader could pass while measuring nothing: a record it reads as no pin, or a broken file it reads as an empty list.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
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
    const path = join(REPO_ROOT, 'apps/frontend/i18n-plugins/PROVENANCE.json');
    const records: Array<{ package: string }> = JSON.parse(readFileSync(path, 'utf8')).bundles;
    const read = readVendoredPluginPins(path, REPO_ROOT);

    expect(read.kind).toBe('pins');
    if (read.kind !== 'pins') return;
    expect(read.pins.map((pin) => pin.name).sort()).toEqual(records.map((record) => record.package).sort());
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
