/**
 * The workbook of a project: its guide, the checks and highlights each column gets from the project format, and that a filled one is read back as the project's rows with the place of each problem.
 */

import { describe, expect, it } from 'vitest';
import { sourceLocation } from '#lib/admin/collections/import/importMessages.ts';
import { ImportSession } from '#lib/admin/collections/import/importSession.svelte.ts';
import { readImportFile } from '#lib/admin/collections/import/readImportFile.ts';
import { writeXlsxWorkbook } from '#lib/admin/collections/import/xlsx.ts';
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

function sheets(extended = false): Record<string, WorkbookSheet> {
  return Object.fromEntries(
    projectWorkbook(PROJECT, WORDS, { locales: LOCALES, extended }).map((sheet) => [sheet.name, sheet])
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

  it('keeps the texts of every check within what the file format allows a list', () => {
    for (const { columns } of Object.values(sheets(true)))
      for (const { check } of columns)
        if (check?.type === 'list' && check.formula?.startsWith('"'))
          expect(check.formula.length).toBeLessThanOrEqual(257);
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
      postAction: () => Promise.reject(new Error('A file with errors is not checked by the server')),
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
