/**
 * Hand-authored constituency ids stay outside the generator's namespace.
 *
 * `ConstituenciesGenerator` emits `${externalIdPrefix}con_NN` with a counter that starts at 0 whatever `fixed[]` rows the collection already holds. A hand-authored `con_NN` row would therefore share its `external_id`, the bulk upsert's key, with a generated row as soon as the collection's `count` is raised, and one would silently overwrite the other.
 *
 * contract: pure I/O. No Supabase imports, no `createClient`, no `.rpc`.
 */

import { describe, expect, it } from 'vitest';
import { BUILT_IN_TEMPLATES } from '../../src/templates';

/** The bare form `ConstituenciesGenerator` gives a generated row before the prefix: the typecode, an underscore and digits only. */
const GENERATED_CONSTITUENCY_ID = /^con_\d+$/;

describe('built-in templates', () => {
  it('author no constituency id in the generated form', () => {
    const offenders: Array<string> = [];
    for (const [name, template] of Object.entries(BUILT_IN_TEMPLATES)) {
      for (const row of template.constituencies?.fixed ?? []) {
        const id = String(row.external_id);
        if (GENERATED_CONSTITUENCY_ID.test(id)) offenders.push(`${name}: ${id}`);
      }
    }
    expect(offenders, 'hand-authored constituency ids in the generator namespace').toEqual([]);
  });

  it("keep the default template's constituencies in their order", () => {
    const names = (BUILT_IN_TEMPLATES.default.constituencies?.fixed ?? []).map(
      (row) => (row.name as { en: string }).en
    );
    expect(names).toEqual(['Uudenmaa North', 'Uudenmaa South', 'Varsinais-Suomi', 'Satakunta East', 'Pirkanmaa']);
  });
});
