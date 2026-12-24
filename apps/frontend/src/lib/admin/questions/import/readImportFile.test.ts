/**
 * Reading an import file in the browser: the checks before any parse (presence, type, size, emptiness, row count), the decoding refusals that refuse the file as a whole, and the parsed patch with the facts of the file line.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUESTION_FORMAT } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { IMPORT_LIMITS, readImportFile as readFile } from '#lib/admin/collections/import/readImportFile.ts';
import { writeXlsxBlob, XLSX_MIME_TYPE } from '#lib/admin/collections/import/xlsx.ts';
import type { QuestionImportPatch } from '@openvaa/app-shared';
import type { ImportFileRead } from '#lib/admin/collections/import/readImportFile.ts';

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
      format: 'csv',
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
    expect(read).toMatchObject({ type: 'parsed', fileName: 'export.json', format: 'json', version: 1 });
    if (read.type !== 'parsed') return;
    expect(read.separator).toBeUndefined();
    expect(read.rows).toBe(read.result.patch.categories.length + read.result.patch.questions.length);
  });

  it('reads a JSON file with a byte order mark', async () => {
    const text = '﻿' + JSON.stringify({ format: 'openvaa-questions', version: 1, questions: [] });
    const read = await readImportFile(file(text, 'bom.json', 'application/json'), { locales: LOCALES });
    expect(read).toMatchObject({ type: 'parsed', format: 'json', version: 1, rows: 0 });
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
      expect(read).toMatchObject({ type: 'parsed', fileName: chosen.name, format: 'xlsx', rows: 1 });
      if (read.type !== 'parsed') return;
      expect(read.separator).toBeUndefined();
      expect(read.result.patch.categories.map(({ item }) => [item.external_id, item.name])).toEqual([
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
