/**
 * The entity format: a document of every entity type survives its table form and maps to `bulk_import` items.
 */

import { describe, expect, it } from 'vitest';
import { bulkImportItems } from './core/bulkItems';
import { parseInterchange } from './core/parse';
import { flattenTable, unflattenTable } from './core/table';
import { ENTITY_FORMAT } from './entityInterchange.schema';

const document = {
  format: 'openvaa-entities',
  version: 1,
  organizations: [{ external_id: 'o1', name: { en: 'Party' }, color: { normal: '#112233' }, confirmed: true }],
  candidates: [{ external_id: 'c1', first_name: 'Aino', last_name: 'Example', sort_order: 2 }],
  factions: [{ external_id: 'f1', name: { en: 'Wing' }, organization: 'o1' }],
  alliances: [{ external_id: 'a1', name: { en: 'Alliance' }, info: { en: 'Two parties' } }]
};

describe('ENTITY_FORMAT', () => {
  it('reads its own table back', () => {
    const parsed = parseInterchange(ENTITY_FORMAT, document);
    expect(parsed).toEqual({ success: true, data: document });
    if (!parsed.success) return;
    const table = flattenTable(ENTITY_FORMAT, parsed.data, { locales: ['en'] });
    expect(unflattenTable(ENTITY_FORMAT, table, { locales: ['en'] })).toMatchObject({ success: true, data: document });
  });

  it("names a faction's organization as bulk_import does", () => {
    expect(bulkImportItems(ENTITY_FORMAT, document).factions[0].organization).toEqual({ external_id: 'o1' });
  });
});
