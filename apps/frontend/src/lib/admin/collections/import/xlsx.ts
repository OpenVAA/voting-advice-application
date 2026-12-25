import type { InterchangeIssue } from '@openvaa/app-shared';

/**
 * Reading and writing a table of text as the first sheet of an XLSX workbook, with the same header and rows as its CSV form. The libraries are loaded only when a workbook is read or written, and run on the page's own thread, so no worker script is needed.
 */

/** A cell as the reader answers it, a number kept as its text in the file. */
type XlsxCell = string | boolean | Date | null;

/** The MIME type of an XLSX workbook. */
export const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * The result of reading a workbook: its header and data rows, every cell as text, or the issues that refuse it.
 */
export type XlsxRowsRead =
  | { success: true; header: Array<string>; rows: Array<Array<string>> }
  | { success: false; issues: Array<InterchangeIssue> };

/**
 * Read the first sheet of a workbook as text rows.
 *
 * Text is kept untrimmed, a number is its text in the file, a boolean is `TRUE` or `FALSE` and an empty cell is `''`. All-empty rows are dropped, and the first row left is the header. Unless `isoDates` is set, a date cell answers `invalid_value` with its 1-based data row and the header text of its column (a date in the header, without either); bytes that are no workbook answer `unsupported_format`.
 * @param file - The workbook.
 * @param options - `isoDates`: read a date cell of a data row as `YYYY-MM-DD`.
 * @returns The header and data rows, or the issues.
 */
export async function readXlsxRows(file: Blob, { isoDates = false } = {}): Promise<XlsxRowsRead> {
  const { readSheet } = await import('read-excel-file/browser');
  let sheet: Array<Array<XlsxCell>>;
  try {
    sheet = await readSheet(file, { trim: false, parseNumber: (text) => text, worker: false });
  } catch {
    return { success: false, issues: [{ code: 'unsupported_format', path: [] }] };
  }
  const [header = [], ...data] = sheet.filter((row) => row.some((cell) => cell !== null && cell !== ''));
  const headerText = header.map(cellText);
  const issues: Array<InterchangeIssue> = [];
  const rows = data.map((row, index) =>
    row.map((cell, column) => {
      if (cell instanceof Date) {
        if (isoDates) return cell.toISOString().slice(0, 10);
        issues.push({ code: 'invalid_value', path: [], row: index + 1, column: headerText[column] ?? '' });
        return '';
      }
      return cellText(cell);
    })
  );
  if (header.some((cell) => cell instanceof Date)) issues.unshift({ code: 'invalid_value', path: [] });
  return issues.length ? { success: false, issues } : { success: true, header: headerText, rows };
}

/** The text of a cell other than a date. */
function cellText(cell: XlsxCell): string {
  if (cell === null) return '';
  if (typeof cell === 'boolean') return cell ? 'TRUE' : 'FALSE';
  return String(cell);
}

/**
 * Write the header and data rows into the first sheet of a workbook, every cell as a text cell, so a spreadsheet program shows each value as written and never turns an id with leading zeros into a number.
 * @param header - The header row.
 * @param rows - The data rows.
 * @returns The workbook.
 */
export async function writeXlsxBlob(
  header: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string>>
): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const sheet = [header, ...rows].map((row) => row.map((value) => ({ value, type: String })));
  return writeExcelFile(sheet, { stickyRowsCount: 1 }, { worker: false }).toBlob();
}
