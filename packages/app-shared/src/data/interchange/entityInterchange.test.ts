/**
 * The entity format: a document of every entity type survives its table form and maps to `bulk_import` items.
 */

import { describe, expect, it } from 'vitest';
import { bulkImportItems } from './core/bulkItems';
import { parseInterchange } from './core/parse';
import { parseImportJson, parseImportTable } from './core/parseImport';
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

  it('refuses a candidate without a last name and a faction without an organization', () => {
    const [candidate] = document.candidates;
    const [faction] = document.factions;
    const read = parseInterchange(ENTITY_FORMAT, {
      ...document,
      candidates: [{ ...candidate, last_name: undefined }],
      factions: [{ ...faction, organization: undefined }]
    });
    expect(read).toMatchObject({
      success: false,
      issues: [{ path: ['candidates', 0, 'last_name'] }, { path: ['factions', 0, 'organization'] }]
    });
  });

  it('imports a candidate and a faction that leave out what a new one requires', () => {
    const { format, version } = document;
    const read = parseImportJson(ENTITY_FORMAT, {
      format,
      version,
      candidates: [{ external_id: 'c1', sort_order: 3 }],
      factions: [{ external_id: 'f1', name: { en: 'Left wing' } }]
    });
    expect(read).toMatchObject({
      success: true,
      issues: [],
      patch: { candidates: [{ item: { sort_order: 3 } }], factions: [{ item: { external_id: 'f1' } }] }
    });
  });

  it('refuses the database id of a nomination’s election', () => {
    const nominations = [{ election: 'e1', constituency: 'k1', election_id: 'x' }];
    const read = parseInterchange(ENTITY_FORMAT, {
      ...document,
      candidates: [{ ...document.candidates[0], nominations }]
    });
    expect(read).toMatchObject({
      issues: [{ code: 'forbidden_key', path: ['candidates', 0, 'nominations', 0, 'election_id'] }]
    });
  });

  it("names a faction's organization as bulk_import does", () => {
    expect(bulkImportItems(ENTITY_FORMAT, document).factions[0].organization).toEqual({ external_id: 'o1' });
  });
});

describe('nominations and answers in a table', () => {
  const candidate = {
    external_id: 'c1',
    first_name: 'Aino',
    last_name: 'Example',
    nominations: [
      { election: 'e1', constituency: 'k1', organization: 'o1', election_symbol: '007', confirmed: true },
      { election: 'e2', constituency: 'k2', election_round: 2 }
    ],
    answers: {
      'q.1': { value: '=1+1', info: { en: 'Why', fi: 'Miksi' } },
      q2: { value: 'plain', info: 'One text' }
    }
  };
  const full = {
    ...document,
    candidates: [candidate, { external_id: 'c2', first_name: 'B', last_name: 'B' }]
  };

  /** The rows of a table, each as a record of its filled cells. */
  function filled([header, ...rows]: Array<Array<string>>): Array<Record<string, string>> {
    return rows.map((row) => Object.fromEntries(header.map((key, i) => [key, row[i]]).filter(([, cell]) => cell)));
  }

  /** A patch import of one candidate row. */
  function importRow(cells: Record<string, string>) {
    const row: Record<string, string> = { format_version: '1', kind: 'candidate', external_id: 'c1', ...cells };
    return parseImportTable(ENTITY_FORMAT, [Object.keys(row), Object.values(row)], { locales: ['en', 'fi'] });
  }

  it.each(['default', 'all', 'none'] as const)('reads back the %s expansion', (expansion) => {
    const table = flattenTable(ENTITY_FORMAT, full, { locales: ['en', 'fi'], expansion });
    expect(unflattenTable(ENTITY_FORMAT, table, { locales: ['en', 'fi'] })).toMatchObject({
      success: true,
      data: full
    });
  });

  it('writes each value of a nomination and each answer in a column of its own', () => {
    const [, row] = filled(flattenTable(ENTITY_FORMAT, full, { locales: ['en', 'fi'] }));
    expect(row).toMatchObject({
      'nominations.1.organization': 'o1',
      'nominations.1.election_symbol': '007',
      'nominations.2.election_round': '2',
      'answers.q.1': "'=1+1",
      'answers.q.1.info.fi': 'Miksi',
      answers: '{"q2":{"info":"One text"}}'
    });
    expect(row).not.toHaveProperty('nominations');
  });

  it('writes the columns of one nomination, and of the named questions, when nothing holds them', () => {
    const [header] = flattenTable(ENTITY_FORMAT, document, { questions: ['q9'] });
    expect(header).toContain('nominations.1.election');
    expect(header).not.toContain('nominations.2.election');
    expect(header).toContain('answers.q9');
    expect(header).not.toContain('answers');
  });

  it('reads the filled numbers of a row as one list, each value with its column', () => {
    const read = importRow({
      'nominations.1.election': '',
      'nominations.3.election': 'e1',
      'nominations.3.organization': '#CLEAR',
      'answers.q1': '3',
      'answers.q2': '#CLEAR'
    });
    expect(read).toMatchObject({ success: true, issues: [] });
    const [{ item, source }] = read.success ? read.patch.candidates : [];
    expect(item).toMatchObject({
      nominations: [{ election: 'e1', organization: '#CLEAR' }],
      answers: { q1: { value: '3' }, q2: '#CLEAR' }
    });
    expect(source.columns).toMatchObject({
      'nominations.0.election': 'nominations.3.election',
      'answers.q1': 'answers.q1'
    });
  });

  it.each([
    [{ confirmed: '#CLEAR' }, 'clear_required', 'confirmed'],
    [{ 'nominations.1.confirmed': 'maybe' }, 'invalid_boolean', 'nominations.1.confirmed'],
    [{ 'nominations.1.election': '#CLEAR' }, 'clear_required', 'nominations.1.election'],
    [{ 'nominations.1.alliance': 'a1' }, 'cell_not_allowed_for_kind', 'nominations.1.alliance'],
    [{ nominations: '[]', 'nominations.1.election': 'e1' }, 'conflicting_value', 'nominations.1.election'],
    [{ answers: '{"q1":{"value":1}}', 'answers.q1': '2' }, 'conflicting_value', 'answers.q1']
  ])('refuses %o', (cells, code, column) => {
    expect(importRow(cells)).toMatchObject({ issues: [{ code, column, row: 1 }] });
  });

  it('refuses an unknown value of a nomination and of an answer in JSON', () => {
    const read = parseImportJson(ENTITY_FORMAT, {
      format: 'openvaa-entities',
      version: 1,
      candidates: [{ external_id: 'c1', nominations: [{ alliance: 'a1' }], answers: { q1: { by: 'x' } } }]
    });
    expect(read).toMatchObject({ issues: [{ code: 'unknown_key' }, {}] });
  });
});
