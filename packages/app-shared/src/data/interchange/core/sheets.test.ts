/**
 * The reader of a workbook's sheets: the links it turns around, the place and the declared keys of each row, and the workbooks it refuses.
 */

import { describe, expect, it } from 'vitest';
import { parseImportSheets } from './sheets';
import { PROJECT_FORMAT } from '../projectInterchange.schema';

describe('parseImportSheets', () => {
  describe('the groups of a constituency', () => {
    function read(groups: Array<Array<string>>, ...cells: Array<string>) {
      return parseImportSheets(PROJECT_FORMAT, [
        { name: 'constituency_groups', rows: groups },
        {
          name: 'constituencies',
          rows: [['external_id', 'constituency_groups'], ...cells.map((cell, index) => [`c${index + 1}`, cell])]
        }
      ]);
    }
    function groupsOf(result: ReturnType<typeof read>) {
      if (!result.success) throw new Error(JSON.stringify(result.issues));
      expect(result.issues).toEqual([]);
      return result.patch.constituency_groups;
    }

    it('are one or several, and a group that no row names has an empty list', () => {
      const groups = groupsOf(read([['external_id'], ['g1'], ['g2'], ['g3']], 'g1', 'g1, g2', ''));
      expect(groups.map(({ item }) => item)).toEqual([
        { external_id: 'g1', constituencies: ['c1', 'c2'] },
        { external_id: 'g2', constituencies: ['c2'] },
        { external_id: 'g3', constituencies: [] }
      ]);
    });

    it('join a list on the group’s own row', () => {
      const groups = groupsOf(
        read(
          [
            ['external_id', 'constituencies'],
            ['g1', 'c2']
          ],
          'g1',
          ''
        )
      );
      expect(groups[0].item.constituencies).toEqual(['c2', 'c1']);
    });

    it('can be without a row, which places the group where it is named', () => {
      const result = read([['external_id']], '', 'g9');
      const [group] = groupsOf(result);
      expect(group).toMatchObject({
        item: { external_id: 'g9', constituencies: ['c2'] },
        source: { place: { sheet: 'constituencies', row: 3 }, namedOnly: true }
      });
      expect(PROJECT_FORMAT.importSchema.safeParse(result.success && result.patch).success).toBe(true);
    });

    it.each([
      ['g1, g1', 'duplicate_reference'],
      ['["g1"', 'invalid_json_cell'],
      ['#CLEAR', 'clear_not_allowed'],
      ['00000000-0000-4000-8000-000000000001', 'uuid_reference']
    ])('refuse %s at its row and column', (cell, code) => {
      const { issues, places } = read([['external_id'], ['g1']], '', cell);
      expect(issues).toMatchObject([{ code, row: 3, column: 'constituency_groups' }]);
      expect(places[2]).toEqual({ collection: 'constituencies', sheet: 'constituencies', row: 3 });
    });
  });

  it('says which keys the columns of each row declare', () => {
    const read = parseImportSheets(PROJECT_FORMAT, [
      {
        name: 'elections',
        rows: [
          ['external_id', 'constituency_groups'],
          ['e1', ' ']
        ]
      },
      { name: 'constituency_groups', rows: [['external_id'], ['g1']] },
      {
        name: 'constituencies',
        rows: [
          ['external_id', 'constituency_groups'],
          ['c1', 'g2']
        ]
      },
      { name: 'questions', rows: [['external_id'], ['q1']] }
    ]);
    if (!read.success) throw new Error(JSON.stringify(read.issues));
    const { elections, constituency_groups: groups, constituencies, questions } = read.patch;
    expect(elections[0].item.constituency_groups).toEqual([]);
    expect(elections[0].source.declared).toBeUndefined();
    expect(groups.map(({ source }) => source.declared)).toEqual([['constituencies'], ['constituencies']]);
    expect(constituencies[0].source.declared).toBeUndefined();
    expect(questions[0].source.declared).toEqual(['choices']);
    expect(PROJECT_FORMAT.importSchema.safeParse(read.patch).success).toBe(true);
  });

  it('counts blank rows, skips the guide and names the sheets it does not know', () => {
    const read = parseImportSheets(PROJECT_FORMAT, [
      { name: 'guide', rows: [['Fill in'], ['format_version', '1']] },
      {
        name: 'Constituencies',
        rows: [
          ['external_id', 'name.en', ''],
          ['', '', ''],
          ['c1', 'Town', '']
        ]
      },
      { name: 'Notes', rows: [['Call Ann']] }
    ]);
    if (!read.success) throw new Error(JSON.stringify(read.issues));
    expect(read.places).toEqual([{ collection: 'constituencies', sheet: 'Constituencies', row: 3 }]);
    expect(read.patch.constituencies[0].source.place).toEqual({ sheet: 'Constituencies', row: 3 });
    expect(read.patch.notices).toEqual([{ code: 'skippedSheets', params: { sheets: ['Notes'] } }]);
  });

  it('places the issue of a row and names the sheet of an issue of a header', () => {
    const bad = parseImportSheets(PROJECT_FORMAT, [
      {
        name: 'questions',
        rows: [
          ['external_id', 'type'],
          ['q1', 'guess']
        ]
      }
    ]);
    expect(bad.issues[0]).toMatchObject({ row: 1, column: 'type' });
    expect(bad.places[0]).toEqual({ collection: 'questions', sheet: 'questions', row: 2 });

    const unknown = parseImportSheets(PROJECT_FORMAT, [
      {
        name: 'constituencies',
        rows: [
          ['external_id', 'colour'],
          ['c1', 'red']
        ]
      }
    ]);
    expect(unknown).toMatchObject({
      success: false,
      issues: [{ code: 'unknown_column', column: 'colour', params: { sheet: 'constituencies' } }]
    });
  });

  it('refuses a workbook of another version, one without a sheet of the format and a sheet without external ids', () => {
    const rows = [['external_id'], ['c1']];
    function codesOf(sheets: Parameters<typeof parseImportSheets>[1]) {
      return parseImportSheets(PROJECT_FORMAT, sheets).issues.map(({ code }) => code);
    }
    expect(
      codesOf([
        { name: 'guide', rows: [['format_version', '2']] },
        { name: 'constituencies', rows }
      ])
    ).toEqual(['unsupported_version']);
    expect(codesOf([{ name: 'Sheet1', rows }])).toEqual(['unsupported_format']);
    expect(codesOf([{ name: 'constituencies', rows: [['name.en'], ['Town']] }])).toEqual(['missing_column']);
  });
});
