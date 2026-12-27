/**
 * The workbook of a project: its guide, the checks and highlights each column gets from the project format, and that a filled one is read back as the project's rows with the place of each problem.
 */

import { parseImportSheets, PROJECT_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { sourceLocation } from '#lib/admin/collections/import/importMessages.ts';
import { ImportSession } from '#lib/admin/collections/import/importSession.svelte.ts';
import { planImport } from '#lib/admin/collections/import/planImport.ts';
import { readImportFile } from '#lib/admin/collections/import/readImportFile.ts';
import { writeXlsxWorkbook } from '#lib/admin/collections/import/xlsx.ts';
import { STRUCTURE_LINK_KEYS } from '#lib/admin/structure/structure.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { PROJECT_TRANSFER } from './projectTransfer';
import { projectWorkbook, writeProjectWorkbook } from './projectWorkbook';
import type { ImportMessageContext } from '#lib/admin/collections/import/importMessages.ts';
import type { WorkbookSheet } from '#lib/admin/collections/import/xlsx.ts';

const LOCALES = ['en', 'fi'];

const WORDS: ImportMessageContext = {
  t: ((key: string, params?: Record<string, unknown>) =>
    params ? `${key}${JSON.stringify(params)}` : key) as unknown as ImportMessageContext['t'],
  locale: 'en',
  localeNames: { en: 'English', fi: 'Suomi' },
  description: PROJECT_TRANSFER
};

const PROJECT = {
  format: 'openvaa-project',
  version: 1,
  elections: [
    {
      external_id: 'e1',
      name: { en: 'Council' },
      nomination_shape: 'organization_list_and_independents',
      constituency_groups: ['g1']
    }
  ],
  constituency_groups: [{ external_id: 'g1', name: { en: 'Area' }, constituencies: ['a1'] }],
  constituencies: [{ external_id: 'a1', name: { en: 'Town' } }],
  question_categories: [{ external_id: 'cat', name: { en: 'Taxes' }, category_type: 'opinion', draft: false }],
  questions: [
    {
      external_id: 'q1',
      type: 'singleChoiceOrdinal',
      category: 'cat',
      name: { en: 'Lower?' },
      choices: [
        { id: '1', label: { en: 'No' }, normalizableValue: 1 },
        { id: '2', label: { en: 'Yes' }, normalizableValue: 2 }
      ],
      draft: false
    }
  ],
  organizations: [],
  candidates: [],
  factions: [],
  alliances: []
};

function sheets(extended = false, project: typeof PROJECT = PROJECT): Record<string, WorkbookSheet> {
  return Object.fromEntries(
    projectWorkbook(project, WORDS, { locales: LOCALES, extended }).map((sheet) => [sheet.name, sheet])
  );
}

function column(sheet: WorkbookSheet, text: string) {
  const index = sheet.rows[0].indexOf(text);
  expect(index, text).toBeGreaterThanOrEqual(0);
  return sheet.columns[index];
}

/** The sheets with new rows, given by column, below the ones they have. */
async function filled(added: Record<string, Array<Record<string, string>>>): Promise<File> {
  const book = projectWorkbook(PROJECT, WORDS, { locales: LOCALES, extended: false }).map((sheet) => ({
    ...sheet,
    rows: [
      ...sheet.rows,
      ...(added[sheet.name] ?? []).map((row) => {
        for (const key of Object.keys(row)) expect(sheet.rows[0]).toContain(key);
        return sheet.rows[0].map((text) => row[text] ?? '');
      })
    ]
  }));
  return new File([await (await writeXlsxWorkbook(book)).arrayBuffer()], 'project.xlsx');
}

const OPTIONS = { format: PROJECT_TRANSFER.format, locales: LOCALES, isWorkbook: true };

describe('projectWorkbook', () => {
  it('has the guide first, which names every other sheet, the fixed values and the format version', () => {
    const [guide, ...others] = projectWorkbook(PROJECT, WORDS, { locales: LOCALES, extended: false });
    expect(guide.name).toBe('guide');
    const firsts = guide.rows.map(([text]) => text);
    for (const { name } of others) expect(firsts).toContain(name);
    expect(guide.rows).toContainEqual([
      'questions: type',
      'singleChoiceOrdinal',
      expect.stringContaining('adminApp.questions')
    ]);
    expect(guide.rows.at(-1)).toEqual(['format_version', '1']);
  });

  it('offers the fixed values and the rows of another sheet, and warns of a repeated id', () => {
    const { questions } = sheets();
    expect(column(questions, 'type').check).toMatchObject({
      type: 'list',
      formula: expect.stringContaining('singleChoiceOrdinal'),
      strict: true
    });
    expect(column(questions, 'category').check).toMatchObject({
      type: 'list',
      formula: expect.stringContaining('question_categories!$A$2')
    });
    expect(column(sheets().constituencies, 'constituency_groups').check).toMatchObject({
      type: 'list',
      formula: expect.stringContaining('constituency_groups!$A$2')
    });
    expect(column(questions, 'draft').check).toMatchObject({ type: 'list', formula: '"TRUE,FALSE"' });
    expect(column(questions, 'external_id').check).toMatchObject({
      type: 'custom',
      formula: 'COUNTIF($A$2:$A$5001,$A2)=1'
    });
  });

  it('offers the choices of a question in the column of its answers, with their labels', () => {
    expect(column(sheets().candidates, 'answers.q1').check).toMatchObject({
      type: 'list',
      formula: '"1,2"',
      title: 'Lower?',
      prompt: 'Lower?\n1 = No\n2 = Yes'
    });
  });

  it('highlights a needed cell of a row that has something, and the first choices of a question that needs them', () => {
    const { questions, candidates } = sheets();
    expect(column(questions, 'name.en').missing).toMatch(/^AND\(COUNTA\(\$A2:\$[A-Z]+2\)>0,ISBLANK\(\$[A-Z]+2\)\)$/);
    expect(column(questions, 'name.fi').missing).toBeUndefined();
    expect(column(questions, 'choices.1.label.en').missing).toContain('="singleChoiceOrdinal"');
    expect(column(questions, 'choices.3.label.en').missing).toBeUndefined();
    expect(column(candidates, 'nominations.1.election').missing).toBeDefined();
  });

  it('says when a cell is needed in the message of every column that highlights it', () => {
    for (const extended of [false, true])
      for (const { rows, columns } of Object.values(sheets(extended)))
        columns.forEach(({ missing, check }, index) => {
          const needed = /^adminApp\.project\.workbook\.checks\.needed(Row|Group|Choices)/;
          expect(needed.test(check?.prompt ?? ''), rows[0][index]).toBe(missing !== undefined);
        });
    const { questions, candidates } = sheets();
    expect(column(questions, 'name.en').check).toEqual({
      type: 'none',
      title: expect.any(String),
      prompt: 'adminApp.project.workbook.checks.neededRow'
    });
    expect(column(questions, 'choices.1.label.en').check?.prompt).toBe(
      'adminApp.project.workbook.checks.neededChoices'
    );
    expect(column(candidates, 'nominations.1.election').check?.prompt).toMatch(
      /^adminApp\.project\.workbook\.checks\.neededGroup\{"group":"nominations\.1"\}\n/
    );
  });

  describe('for a question whose message would be too long', () => {
    /** The prompt of the answers to the question with another name, choices and type. */
    function promptOf(question: Partial<(typeof PROJECT)['questions'][number]>): string {
      const project = { ...PROJECT, questions: [{ ...PROJECT.questions[0], ...question }] };
      return column(sheets(false, project).candidates, 'answers.q1').check!.prompt;
    }

    it('shortens the question and keeps what each choice means', () => {
      const prompt = promptOf({ name: { en: 'Long '.repeat(60) } });
      expect(prompt).toHaveLength(255);
      expect(prompt).toMatch(/^Long .*…\n1 = No\n2 = Yes$/);
    });

    it('refers to the sheet of questions when the choices alone are too long', () => {
      const choices = ['1', '2', '3'].map((id, index) => ({
        id,
        label: { en: 'label '.repeat(20) },
        normalizableValue: index + 1
      }));
      expect(promptOf({ choices })).toBe(
        'Lower?\nadminApp.project.workbook.checks.choicesOnSheet{"sheet":"questions"}'
      );
      expect(promptOf({ choices, type: 'multipleChoiceCategorical' })).toBe(
        'Lower?\nadminApp.project.workbook.checks.severalChoices\nadminApp.project.workbook.checks.choicesOnSheet{"sheet":"questions"}'
      );
    });
  });

  it('keeps a list of fixed values within the 255 characters a formula can hold', () => {
    for (const { columns } of Object.values(sheets(true)))
      for (const { check } of columns)
        if (check?.type === 'list' && check.formula?.startsWith('"'))
          expect(check.formula.slice(1, -1).length).toBeLessThanOrEqual(255);
  });
});

describe('a workbook read back', () => {
  it('gives the rows it was written from', async () => {
    const blob = await writeProjectWorkbook(PROJECT, WORDS, { locales: LOCALES, extended: true });
    const read = await readImportFile(new File([await blob.arrayBuffer()], 'project.xlsx'), OPTIONS);
    if (read.type !== 'parsed') throw new Error(JSON.stringify(read));
    expect(read.result.issues).toEqual([]);
    expect(read.rows).toBe(5);
    expect(read.result.patch).toMatchObject({
      elections: [{ item: { external_id: 'e1', constituency_groups: ['g1'] } }],
      questions: [{ item: { external_id: 'q1', category: 'cat' }, source: { place: { sheet: 'questions', row: 2 } } }]
    });
  });

  it('names the sheet and the row of each problem', async () => {
    const file = await filled({
      questions: [
        { external_id: 'q2', type: 'boolean', category: 'cat', 'name.en': 'Fine?' },
        { external_id: 'q3', type: 'nonsense', category: 'cat', 'name.en': 'Not fine?' }
      ]
    });
    const session = new ImportSession({
      description: PROJECT_TRANSFER,
      commands: fakeAdminCommands(() => {
        throw new Error('A file with errors is not checked by the server');
      }),
      locales: LOCALES,
      defaultLocale: 'en'
    });
    await session.choose(file);
    expect(session.plan?.commit).toBeNull();
    const [row, ...rest] = session.plan!.rows;
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ kind: 'question', issues: [{ column: 'type' }] });
    expect(sourceLocation(row.source!, row.kind, WORDS)).toBe(
      'adminApp.import.row.locationSheet{"sheet":"questions","row":4}'
    );
  });

  /** The plan of a workbook with the given sheets, over the stored project. */
  function planOf(sheets: Parameters<typeof parseImportSheets>[1], removeLinks: boolean) {
    const read = parseImportSheets(PROJECT_FORMAT, sheets);
    if (!read.success) throw new Error(JSON.stringify(read.issues));
    const items = Object.fromEntries(
      Object.keys(PROJECT_FORMAT.collections).map((name) => [
        name,
        PROJECT[name as 'elections'].map((item) => ({ item, updated_at: null }))
      ])
    );
    return planImport({
      format: PROJECT_FORMAT,
      patch: read.patch,
      stored: { items, references: {} } as unknown as Parameters<typeof planImport>[0]['stored'],
      locales: LOCALES,
      defaultLocale: 'en',
      removeLinks,
      rules: { linkKeys: STRUCTURE_LINK_KEYS }
    });
  }

  describe('with another group on a constituency', () => {
    /** The plan of a workbook whose one constituency names `group`; the project has it in g1. */
    function planOfGroup(group: string, removeLinks: boolean) {
      const sheets = [
        {
          name: 'constituency_groups',
          rows: [
            ['external_id', 'name.en'],
            ['g1', 'Area'],
            ['g2', 'Region']
          ]
        },
        {
          name: 'constituencies',
          rows: [
            ['external_id', 'constituency_groups'],
            ['a1', group]
          ]
        }
      ];
      return planOf(sheets, removeLinks);
    }

    it('tells of the stored group it leaves, which the admin can choose to remove', () => {
      const kept = planOfGroup('g2', false);
      expect(kept.leftOutLinks).toBe(1);
      expect(kept.rows).toMatchObject([
        { externalId: 'g1', outcome: 'unchanged', notices: [{ code: 'linksKept', params: { ids: ['a1'] } }] },
        { externalId: 'g2', outcome: 'create' },
        { externalId: 'a1', outcome: 'unchanged' }
      ]);
      expect(planOfGroup('g2', true).rows[0]).toMatchObject({ externalId: 'g1', outcome: 'update' });
    });

    it('names the row of a group that does not exist', () => {
      const { commit, rows } = planOfGroup('g1, g9', false);
      expect(commit).toBeNull();
      const failed = rows.filter(({ outcome }) => outcome === 'error');
      expect(failed).toMatchObject([
        {
          externalId: 'g9',
          source: { place: { sheet: 'constituencies', row: 2 } },
          issues: [{ code: 'unresolved_reference', column: 'constituency_groups', params: { id: 'g9' } }]
        }
      ]);
    });
  });

  it('leaves the groups of an election as they are for a cell with only a space', () => {
    const { leftOutLinks, rows } = planOf(
      [
        {
          name: 'elections',
          rows: [
            ['external_id', 'constituency_groups'],
            ['e1', ' ']
          ]
        }
      ],
      true
    );
    expect(leftOutLinks).toBe(0);
    expect(rows).toMatchObject([{ externalId: 'e1', outcome: 'unchanged' }]);
  });

  it('refuses a CSV file, and a workbook with no row in it', async () => {
    expect(await readImportFile(new File(['kind'], 'project.csv'), OPTIONS)).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.notJsonOrWorkbook'
    });
    const blob = await writeXlsxWorkbook([
      { name: 'elections', header: true, columns: [{ width: 9 }], rows: [['external_id']] }
    ]);
    expect(await readImportFile(new File([await blob.arrayBuffer()], 'empty.xlsx'), OPTIONS)).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.empty'
    });
  });
});
