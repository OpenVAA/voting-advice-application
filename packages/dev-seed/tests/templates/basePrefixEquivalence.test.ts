/**
 * `e2e/base` declares its external-id prefix, writes its row ids bare and emits every row under the prefix.
 *
 * The generators prepend `externalIdPrefix` to a `fixed[]` row's own `external_id` and to nothing else, so a row id that carried the prefix literally would be emitted with it twice, while the references (`parent`, `election`, `constituency`, answer-map keys, …) are written in full.
 *
 * contract: pure I/O. No Supabase imports, no `createClient`, no `.rpc`.
 */

import { describe, expect, it } from 'vitest';
import { fanOutLocales } from '../../src/locales';
import { runPipeline } from '../../src/pipeline';
import { BUILT_IN_OVERRIDES, BUILT_IN_TEMPLATES } from '../../src/templates';

const PREFIX = 'test-e2e-base-';
const PROJECT_ID = '00000000-0000-0000-0000-0000000000e2';
const EMITTED_ROWS_DIGEST = '1ca1a5de690792838d5b425b47c954592b64380c8125655bb804a42109f365fb';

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
});
