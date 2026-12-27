/**
 * Reading an import file in the browser: the checks before any parse (presence, type, size, emptiness, row count), the decoding refusals that refuse the file as a whole, and the parsed patch with the facts of the file line.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_FORMAT, QUESTION_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { IMPORT_LIMITS, readImportFile as readFile } from './readImportFile';
import { writeXlsxBlob, XLSX_MIME_TYPE } from './xlsx';
import type { QuestionImportPatch } from '@openvaa/app-shared';
import type { ImportFileRead } from './readImportFile';

const FIXTURES = join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  '..',
  '..',
  'packages/app-shared/src/data/interchange/fixtures'
);
const LOCALES = ['en', 'fi'];

type QuestionFileRead =
  | Exclude<ImportFileRead, { type: 'parsed' }>
  | (Extract<ImportFileRead, { type: 'parsed' }> & { result: { patch: QuestionImportPatch } });

function readImportFile(file: File | undefined, { locales }: { locales: Array<string> }) {
  return readFile(file, { format: QUESTION_FORMAT, locales }) as Promise<QuestionFileRead>;
}

function file(content: BlobPart | Array<BlobPart>, name: string, type = ''): File {
  return new File(Array.isArray(content) ? content : [content], name, { type });
}

function fixture(name: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(readFileSync(join(FIXTURES, name)));
}

describe('readImportFile limits', () => {
  it('refuses a missing file', async () => {
    expect(await readImportFile(undefined, { locales: LOCALES })).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.missing'
    });
  });

  it('refuses a file that is neither JSON nor CSV', async () => {
    expect(await readImportFile(file('a', 'notes.txt', 'text/plain'), { locales: LOCALES })).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.wrongType'
    });
  });

  it('reads the type from the MIME type when the name has no known extension', async () => {
    const read = await readImportFile(file('{}', 'export', 'application/json'), { locales: LOCALES });
    expect(read.type).toBe('fileIssues');
  });

  it('refuses a file one byte over 5 MB before reading it', async () => {
    const big = file(new Uint8Array(IMPORT_LIMITS.maxBytes + 1), 'big.csv', 'text/csv');
    expect(await readImportFile(big, { locales: LOCALES })).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.tooLarge',
      params: { maxMb: 5 }
    });
  });

  it('refuses an empty file', async () => {
    expect(await readImportFile(file('', 'empty.csv', 'text/csv'), { locales: LOCALES })).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.empty'
    });
    expect(await readImportFile(file('  \n', 'empty.json', 'application/json'), { locales: LOCALES })).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.empty'
    });
  });

  it('refuses a CSV of 5,001 data rows and reads one of 5,000', async () => {
    const header = 'format_version,kind,external_id,name.en\r\n';
    function rows(count: number): string {
      return header + Array.from({ length: count }, (_, i) => `1,category,c${i},Category ${i}\r\n`).join('');
    }
    expect(await readImportFile(file(rows(5001), 'many.csv', 'text/csv'), { locales: LOCALES })).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.tooManyRows',
      params: { maxRows: 5000 }
    });
    const read = await readImportFile(file(rows(5000), 'many.csv', 'text/csv'), { locales: LOCALES });
    expect(read.type).toBe('parsed');
    if (read.type === 'parsed') expect(read.rows).toBe(5000);
  });

  it('refuses a JSON file of more than 5,000 items', async () => {
    const doc = {
      format: 'openvaa-questions',
      version: 1,
      question_categories: Array.from({ length: 5001 }, (_, i) => ({ external_id: `c${i}` }))
    };
    expect(
      await readImportFile(file(JSON.stringify(doc), 'many.json', 'application/json'), { locales: LOCALES })
    ).toEqual({ type: 'refused', key: 'adminApp.import.file.tooManyRows', params: { maxRows: 5000 } });
  });
});

describe('readImportFile file issues', () => {
  it('answers not_utf8 for a CSV that is not UTF-8', async () => {
    const latin1 = new Uint8Array([0x6b, 0x69, 0x6e, 0x64, 0x0a, 0xe4, 0x0a]);
    expect(await readImportFile(file(latin1, 'latin1.csv', 'text/csv'), { locales: LOCALES })).toEqual({
      type: 'fileIssues',
      issues: [{ code: 'not_utf8', path: [] }]
    });
  });

  it('answers not_utf8 for a JSON file that is not UTF-8', async () => {
    const latin1 = new Uint8Array([0x7b, 0xe4, 0x7d]);
    expect(await readImportFile(file(latin1, 'latin1.json', 'application/json'), { locales: LOCALES })).toEqual({
      type: 'fileIssues',
      issues: [{ code: 'not_utf8', path: [] }]
    });
  });

  it('answers unclosed_quote for a CSV whose quote never closes', async () => {
    const read = await readImportFile(file('kind,name.en\r\n"open', 'q.csv', 'text/csv'), { locales: LOCALES });
    expect(read).toEqual({ type: 'fileIssues', issues: [{ code: 'unclosed_quote', path: [] }] });
  });

  it('answers not_an_object for text that is not JSON', async () => {
    expect(await readImportFile(file('{ nope', 'bad.json', 'application/json'), { locales: LOCALES })).toEqual({
      type: 'fileIssues',
      issues: [{ code: 'not_an_object', path: [] }]
    });
  });

  it('answers missing_column for a header without external_id', async () => {
    const read = await readImportFile(file('format_version,kind,name.en\r\n1,category,Economy\r\n', 'x.csv'), {
      locales: LOCALES
    });
    expect(read.type).toBe('fileIssues');
    if (read.type === 'fileIssues') expect(read.issues.map(({ code }) => code)).toContain('missing_column');
  });
});

describe('readImportFile parsed', () => {
  it('reads the Nordic fixture: semicolons, three rows, a decimal comma notice', async () => {
    const read = await readImportFile(file(fixture('nordicExcel.csv'), 'nordic.csv', 'text/csv'), {
      locales: LOCALES
    });
    expect(read).toMatchObject({
      type: 'parsed',
      fileName: 'nordic.csv',
      fileFormat: 'csv',
      separator: 'semicolon',
      rows: 3
    });
    if (read.type !== 'parsed') return;
    expect(read.result.success).toBe(true);
    expect(read.result.patch.questions.map(({ item }) => item.external_id)).toContain('nordic-q-likert');
    expect(read.result.patch.notices.map(({ code }) => code)).toContain('decimalComma');
  });

  it('reads a JSON export with its version', async () => {
    const read = await readImportFile(file(fixture('allQuestionTypes.v1.json'), 'export.json', 'application/json'), {
      locales: LOCALES
    });
    expect(read).toMatchObject({ type: 'parsed', fileName: 'export.json', fileFormat: 'json', version: 1 });
    if (read.type !== 'parsed') return;
    expect(read.separator).toBeUndefined();
    expect(read.rows).toBe(read.result.patch.question_categories.length + read.result.patch.questions.length);
  });

  it('reads a JSON file with a byte order mark', async () => {
    const text = '﻿' + JSON.stringify({ format: 'openvaa-questions', version: 1, questions: [] });
    const read = await readImportFile(file(text, 'bom.json', 'application/json'), { locales: LOCALES });
    expect(read).toMatchObject({ type: 'parsed', fileFormat: 'json', version: 1, rows: 0 });
  });
});

describe('readImportFile XLSX', () => {
  const HEADER = ['format_version', 'kind', 'external_id', 'name.en', 'category_type'];

  async function workbook(rows: Array<Array<string>>, name = 'export.xlsx', type = XLSX_MIME_TYPE): Promise<File> {
    return file(await (await writeXlsxBlob(HEADER, rows)).arrayBuffer(), name, type);
  }

  it('reads a workbook by its extension or its MIME type', async () => {
    const rows = [['1', 'category', '007', "'=Economy", 'opinion']];
    for (const chosen of [await workbook(rows, 'export.xlsx', ''), await workbook(rows, 'export', XLSX_MIME_TYPE)]) {
      const read = await readImportFile(chosen, { locales: LOCALES });
      expect(read).toMatchObject({ type: 'parsed', fileName: chosen.name, fileFormat: 'xlsx', rows: 1 });
      if (read.type !== 'parsed') return;
      expect(read.separator).toBeUndefined();
      expect(read.result.patch.question_categories.map(({ item }) => [item.external_id, item.name])).toEqual([
        ['007', { en: '=Economy' }]
      ]);
    }
  });

  it('answers invalid_value with the row and column of a date cell', async () => {
    const { default: writeExcelFile } = await import('write-excel-file/browser');
    const blob = await writeExcelFile(
      [
        HEADER.map((value) => ({ value })),
        ['1', 'category', 'c1', '', 'opinion'].map((value) => ({ value })),
        [
          { value: '1' },
          { value: 'category' },
          { value: 'c2' },
          { value: new Date(0), type: Date, format: 'yyyy-mm-dd' },
          { value: 'opinion' }
        ]
      ],
      {},
      { worker: false }
    ).toBlob();
    expect(await readImportFile(file(await blob.arrayBuffer(), 'dates.xlsx'), { locales: LOCALES })).toEqual({
      type: 'fileIssues',
      issues: [{ code: 'invalid_value', path: [], row: 2, column: 'name.en' }]
    });
  });

  it('refuses a workbook with no rows as empty', async () => {
    const { default: writeExcelFile } = await import('write-excel-file/browser');
    const blob = await writeExcelFile([[{ value: '' }]], {}, { worker: false }).toBlob();
    expect(await readImportFile(file(await blob.arrayBuffer(), 'blank.xlsx'), { locales: LOCALES })).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.empty'
    });
  });

  it('refuses a workbook of more than 5,000 data rows', async () => {
    const rows = Array.from({ length: IMPORT_LIMITS.maxRows + 1 }, (_, i) => [
      '1',
      'category',
      `c${i}`,
      `C ${i}`,
      'opinion'
    ]);
    expect(await readImportFile(await workbook(rows), { locales: LOCALES })).toEqual({
      type: 'refused',
      key: 'adminApp.import.file.tooManyRows',
      params: { maxRows: IMPORT_LIMITS.maxRows }
    });
  });

  it('refuses a file named .xlsx that is no workbook', async () => {
    expect(await readImportFile(file('kind\r\n', 'fake.xlsx'), { locales: LOCALES })).toEqual({
      type: 'fileIssues',
      issues: [{ code: 'unsupported_format', path: [] }]
    });
  });
});

describe('readImportFile of a workbook with a sheet per collection', () => {
  const DATE = new Date(Date.UTC(2026, 1, 1));

  /** Read a workbook of sheets whose cells are texts or dates. */
  async function readSheets(sheets: Record<string, Array<Array<string | Date>>>): Promise<ImportFileRead> {
    const { default: writeExcelFile } = await import('write-excel-file/browser');
    const blob = await writeExcelFile(
      Object.entries(sheets).map(([sheet, rows]) => ({
        sheet,
        data: rows.map((row) =>
          row.map((value) =>
            value instanceof Date ? { value, type: Date, format: 'yyyy-mm-dd' } : { value, type: String }
          )
        )
      })),
      { worker: false }
    ).toBlob();
    return readFile(file(await blob.arrayBuffer(), 'project.xlsx'), {
      format: PROJECT_FORMAT,
      locales: LOCALES,
      isWorkbook: true
    });
  }

  it('answers invalid_value for a date cell in an id, with the row that its place names', async () => {
    const read = await readSheets({
      constituency_groups: [
        ['external_id', 'name.en'],
        ['g1', 'Area']
      ],
      constituencies: [
        ['external_id', 'name.en', 'constituency_groups'],
        ['a1', 'Town', 'g1'],
        [DATE, 'Village', 'g1']
      ]
    });
    if (read.type !== 'parsed') throw new Error(JSON.stringify(read));
    expect(read.result.issues).toEqual([{ code: 'invalid_value', path: [], row: 3, column: 'external_id' }]);
    expect(read.places![2]).toMatchObject({ sheet: 'constituencies', row: 3 });
  });

  it.each([
    ['type', 'invalid_value'],
    ['sort_order', 'invalid_number']
  ])('answers one issue for a date cell in %s, which the parse refuses itself', async (field, code) => {
    const read = await readSheets({
      questions: [
        ['external_id', 'name.en', field],
        ['q1', 'Lower?', DATE]
      ]
    });
    if (read.type !== 'parsed') throw new Error(JSON.stringify(read));
    expect(read.result.issues).toMatchObject([{ code, row: 1, column: field }]);
    expect(read.result.issues).toHaveLength(1);
  });

  it('reads a date cell of a date field and of an answer', async () => {
    const read = await readSheets({
      elections: [
        ['external_id', 'name.en', 'election_date'],
        ['e1', 'Council', DATE]
      ],
      candidates: [
        ['external_id', 'first_name', 'last_name', 'answers.born'],
        ['c1', 'Ada', 'Otso', DATE]
      ]
    });
    if (read.type !== 'parsed') throw new Error(JSON.stringify(read));
    expect(read.result.issues).toEqual([]);
    expect(read.result.patch).toMatchObject({ elections: [{ item: { election_date: '2026-02-01' } }] });
  });

  it('passes over a date cell on a sheet that holds no collection', async () => {
    const read = await readSheets({
      elections: [
        ['external_id', 'name.en'],
        ['e1', 'Council']
      ],
      Notes: [
        ['external_id', 'when'],
        [DATE, DATE]
      ]
    });
    if (read.type !== 'parsed') throw new Error(JSON.stringify(read));
    expect(read.result.issues).toEqual([]);
    expect(read.result.patch.notices).toEqual([{ code: 'skippedSheets', params: { sheets: ['Notes'] } }]);
  });
});
