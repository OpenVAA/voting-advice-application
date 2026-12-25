/**
 * The structure format: a document with every link survives its table form and maps to `bulk_import` items, and the date rule and the forbidden id columns hold.
 */

import { describe, expect, it } from 'vitest';
import { bulkImportItems } from './core/bulkItems';
import { parseInterchange } from './core/parse';
import { flattenTable, unflattenTable } from './core/table';
import { STRUCTURE_FORMAT } from './structureInterchange.schema';

const document = {
  format: 'openvaa-structure',
  version: 1,
  elections: [
    {
      external_id: 'e1',
      name: { en: 'Municipal election' },
      election_start_date: '2027-04-07',
      election_date: '2027-04-18',
      nomination_shape: 'organization_list',
      multiple_rounds: false,
      current_round: 1,
      constituency_groups: ['g1']
    }
  ],
  constituency_groups: [{ external_id: 'g1', name: { en: 'Municipalities' }, constituencies: ['c1', 'c2'] }],
  constituencies: [
    { external_id: 'c1', name: { en: 'Region' } },
    { external_id: 'c2', name: { en: 'Town' }, keywords: { en: 'village, hamlet' }, parent: 'c1', sort_order: 2 }
  ]
};

function codesOf(change: object): Array<string> {
  const parsed = parseInterchange(STRUCTURE_FORMAT, {
    ...document,
    elections: [{ ...document.elections[0], ...change }]
  });
  return parsed.success ? [] : parsed.issues.map(({ code, path }) => `${code} ${path.at(-1)}`);
}

describe('STRUCTURE_FORMAT', () => {
  it('reads its own table back', () => {
    const parsed = parseInterchange(STRUCTURE_FORMAT, document);
    expect(parsed).toEqual({ success: true, data: document });
    if (!parsed.success) return;
    const table = flattenTable(STRUCTURE_FORMAT, parsed.data, { locales: ['en'] });
    expect(unflattenTable(STRUCTURE_FORMAT, table, { locales: ['en'] })).toMatchObject({
      success: true,
      data: document
    });
  });

  it('names links and the parent as bulk_import does', () => {
    const items = bulkImportItems(STRUCTURE_FORMAT, document);
    expect(items.elections[0].constituency_groups).toEqual([{ external_id: 'g1' }]);
    expect(items.constituencies[1].parent).toEqual({ external_id: 'c1' });
  });

  it('refuses a first day after the election day, a round below one and a column of ids', () => {
    expect(codesOf({ election_start_date: '2027-04-18' })).toEqual([]);
    expect(codesOf({ election_start_date: '2027-04-19' })).toEqual(['out_of_range election_start_date']);
    expect(codesOf({ current_round: 0 })).toEqual(['out_of_range current_round']);
    expect(codesOf({ constituency_group_ids: [] })).toEqual(['forbidden_key constituency_group_ids']);
  });
});
