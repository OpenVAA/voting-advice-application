/**
 * `e2e/base` declares its external-id prefix and seeds the same rows as when every id carried it literally.
 *
 * The generators prepend `externalIdPrefix` to a `fixed[]` row's own `external_id` and to nothing else, so the template writes its row ids bare and its references (`parent`, `election`, `constituency`, answer-map keys, …) in full. The digest below is the SHA-256 of the canonical JSON (keys sorted) of every collection the pipeline emits for the template with a fixed project id; it was recorded from the template whose row ids carried the prefix literally, so any id the conversion changed changes the digest.
 *
 * contract: pure I/O. No Supabase imports, no `createClient`, no `.rpc`.
 */

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fanOutLocales } from '../../src/locales';
import { runPipeline } from '../../src/pipeline';
import { BUILT_IN_OVERRIDES, BUILT_IN_TEMPLATES } from '../../src/templates';

const PREFIX = 'test-e2e-base-';
const PROJECT_ID = '00000000-0000-0000-0000-0000000000e2';
const EMITTED_ROWS_DIGEST = '4f39f736702c470e05de92e4b55a497549c00fb01d516a883a2902282b5fff43';

const COLLECTIONS = [
  'elections',
  'constituency_groups',
  'constituencies',
  'organizations',
  'alliances',
  'question_categories',
  'questions',
  'candidates',
  'nominations',
  'app_settings'
] as const;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => canonical(v === undefined ? null : v)).join(',')}]`;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const entries = Object.keys(value)
      .sort()
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function emittedRows(): Record<string, Array<Record<string, unknown>>> {
  const template = { ...BUILT_IN_TEMPLATES['e2e/base'], projectId: PROJECT_ID };
  const rows = runPipeline(template, BUILT_IN_OVERRIDES['e2e/base'] ?? {});
  return fanOutLocales(rows, template, template.seed ?? 42);
}

describe('e2e/base external-id prefix', () => {
  const template = BUILT_IN_TEMPLATES['e2e/base'];

  it('declares the prefix', () => {
    expect(template.externalIdPrefix).toBe(PREFIX);
  });

  it('writes no fixed row id with the prefix', () => {
    const prefixed: Array<string> = [];
    for (const collection of COLLECTIONS) {
      for (const row of template[collection]?.fixed ?? []) {
        const id = String((row as Record<string, unknown>).external_id);
        if (id.startsWith(PREFIX)) prefixed.push(`${collection}: ${id}`);
      }
    }
    expect(prefixed).toEqual([]);
  });

  it('emits every row under the prefix', () => {
    const rows = emittedRows();
    const unprefixed = COLLECTIONS.flatMap((collection) =>
      (rows[collection] ?? [])
        .map((row) => String(row.external_id))
        .filter((id) => !id.startsWith(PREFIX))
        .map((id) => `${collection}: ${id}`)
    );
    expect(unprefixed).toEqual([]);
  });

  it('emits the rows it emitted with the prefix written into every id', () => {
    const rows = emittedRows();
    const digest = createHash('sha256').update(canonical(rows)).digest('hex');
    expect(digest).toBe(EMITTED_ROWS_DIGEST);
  });
});
