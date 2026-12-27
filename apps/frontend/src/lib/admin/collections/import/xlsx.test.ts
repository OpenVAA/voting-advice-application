/**
 * The XLSX reader and writer: every cell is written as text and read back untrimmed, a date cell is an invalid value, and a file that is no workbook is refused as a whole. The checks and highlights of a workbook of several sheets are read from the markup of its sheet.
 */

import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { LAST_CHECKED_ROW, readXlsxRows, writeXlsxBlob, writeXlsxWorkbook, XLSX_MIME_TYPE } from './xlsx';
import type { WorkbookColumn } from './xlsx';

const HEADER = ['format_version', 'kind', 'external_id', 'name.en', 'name.fi', 'info.en'];

describe('writeXlsxBlob and readXlsxRows', () => {
  it('round-trips every cell as the same text', async () => {
    const rows = [
      ['1', 'category', '00123', '  padded  ', '', 'tab\there'],
      ['1', 'question', '12345678901234567890', "'=SUM(1)", 'Ääni ja 選挙', 'line one\nline two'],
      ['', 'question', '1.50', '-0', 'TRUE', '#CLEAR']
    ];
    const blob = await writeXlsxBlob(HEADER, rows);
    expect(blob.type).toBe(XLSX_MIME_TYPE);
    const read = await readXlsxRows(blob);
    expect(read).toEqual({ success: true, header: HEADER, rows });
  });

  it('reads a header-only workbook as no data rows', async () => {
    const read = await readXlsxRows(await writeXlsxBlob(HEADER, []));
    expect(read).toEqual({ success: true, header: HEADER, rows: [] });
  });

  it('reads a numeric cell as the number text the file stores', async () => {
    const { default: writeExcelFile } = await import('write-excel-file/browser');
    const blob = await writeExcelFile(
      [
        [{ value: 'external_id' }, { value: 'min' }],
        [{ value: 'q' }, { value: 2.5, type: Number }]
      ],
      {},
      { worker: false }
    ).toBlob();
    expect(await readXlsxRows(blob)).toEqual({ success: true, header: ['external_id', 'min'], rows: [['q', '2.5']] });
  });

  it('answers invalid_value with the row and column of a date cell', async () => {
    const { default: writeExcelFile } = await import('write-excel-file/browser');
    const blob = await writeExcelFile(
      [
        [{ value: 'kind' }, { value: 'external_id' }, { value: 'name.en' }],
        [{ value: 'category' }, { value: 'c1' }, { value: 'Economy' }],
        [
          { value: 'question' },
          { value: 'q1' },
          { value: new Date(Date.UTC(2027, 3, 1)), type: Date, format: 'yyyy-mm-dd' }
        ]
      ],
      {},
      { worker: false }
    ).toBlob();
    expect(await readXlsxRows(blob)).toEqual({
      success: false,
      issues: [{ code: 'invalid_value', path: [], row: 2, column: 'name.en' }]
    });
  });

  it('refuses bytes that are no workbook as unsupported_format', async () => {
    expect(await readXlsxRows(new Blob(['kind,name.en\r\n']))).toEqual({
      success: false,
      issues: [{ code: 'unsupported_format', path: [] }]
    });
  });
});

describe('writeXlsxWorkbook', () => {
  /** The markup of a sheet with one row of data and a column for each of the given ones. */
  async function sheetMarkup(columns: ReadonlyArray<Omit<WorkbookColumn, 'width'>>): Promise<string> {
    const blob = await writeXlsxWorkbook([
      {
        name: 'questions',
        header: true,
        columns: columns.map((column) => ({ width: 9, ...column })),
        rows: [columns.map((_, index) => `column ${index}`), columns.map(() => 'value')]
      }
    ]);
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    return strFromU8(files['xl/worksheets/sheet1.xml']);
  }

  /** The attributes of an opening tag as they are written. */
  function attribute(markup: string, name: string): string | undefined {
    return new RegExp(` ${name}="([^"]*)"`).exec(markup)?.[1];
  }

  it('writes each check with its type, cells, formula and prompt, and highlights a missing cell', async () => {
    const xml = await sheetMarkup([
      {
        check: { type: 'list', formula: '"a,b"', strict: true, title: 'Type', prompt: 'a = R&D\nb = "Other"' },
        missing: 'AND(COUNTA($A2:$B2)>0,ISBLANK($A2))'
      },
      {
        check: { type: 'custom', formula: 'COUNTIF($B$2:$B$9,$B2)=1', title: 'Id', prompt: 'An id', error: 'Repeated' }
      }
    ]);
    const checks = xml.match(/<dataValidation [^]*?<\/dataValidation>/g)!;
    expect(xml).toContain('<dataValidations count="2">');
    expect(checks).toHaveLength(2);
    expect(checks.map((check) => attribute(check, 'type'))).toEqual(['list', 'custom']);
    expect(checks.map((check) => attribute(check, 'errorStyle'))).toEqual(['stop', 'warning']);
    expect(checks.map((check) => attribute(check, 'sqref'))).toEqual([
      `A2:A${LAST_CHECKED_ROW}`,
      `B2:B${LAST_CHECKED_ROW}`
    ]);
    expect(checks[0]).toContain('<formula1>"a,b"</formula1>');
    expect(checks[1]).toContain('<formula1>COUNTIF($B$2:$B$9,$B2)=1</formula1>');
    expect(attribute(checks[0], 'prompt')).toBe('a = R&amp;D&#10;b = &quot;Other&quot;');
    expect(attribute(checks[1], 'error')).toBe('Repeated');

    const highlights = xml.match(/<conditionalFormatting [^]*?<\/conditionalFormatting>/g)!;
    expect(highlights).toHaveLength(1);
    expect(attribute(highlights[0], 'sqref')).toBe(`A2:A${LAST_CHECKED_ROW}`);
    expect(highlights[0]).toContain('<formula>AND(COUNTA($A2:$B2)&gt;0,ISBLANK($A2))</formula>');
  });

  it('cuts a title and a prompt to what the file format allows, with an ellipsis', async () => {
    const xml = await sheetMarkup([{ check: { type: 'none', title: 't'.repeat(33), prompt: 'p'.repeat(256) } }]);
    expect(attribute(xml, 'promptTitle')).toBe(`${'t'.repeat(31)}…`);
    expect(attribute(xml, 'prompt')).toBe(`${'p'.repeat(254)}…`);
    const whole = await sheetMarkup([{ check: { type: 'none', title: 't'.repeat(32), prompt: 'p'.repeat(255) } }]);
    expect(attribute(whole, 'promptTitle')).toBe('t'.repeat(32));
    expect(attribute(whole, 'prompt')).toBe('p'.repeat(255));
  });
});
