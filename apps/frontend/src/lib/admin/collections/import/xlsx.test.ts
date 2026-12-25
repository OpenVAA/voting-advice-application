/**
 * The XLSX reader and writer: every cell is written as text and read back untrimmed, a date cell is an invalid value, and a file that is no workbook is refused as a whole.
 */

import { describe, expect, it } from 'vitest';
import { readXlsxRows, writeXlsxBlob, XLSX_MIME_TYPE } from './xlsx';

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
