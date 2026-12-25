import { OFFICIAL_LIST_MAX_ROWS, readCsv } from '@openvaa/app-shared';
import { IMPORT_LIMITS, importFileFormatOf } from '#lib/admin/collections/import/readImportFile.ts';
import { readXlsxRows, XLSX_MIME_TYPE } from '#lib/admin/collections/import/xlsx.ts';
import type { TranslationKey } from '#types/index.ts';
import type { ListTable } from './officialList.type';

/** The file types the list's file input offers. */
export const LIST_ACCEPT: ReadonlyArray<string> = ['.csv', '.xlsx', 'text/csv', XLSX_MIME_TYPE];

/** A read list, or the message that says why there is none. */
export type ListFileRead =
  { type: 'read'; table: ListTable } | { type: 'refused'; key: TranslationKey; params?: Record<string, number> };

/**
 * Read an official list, a CSV file or the first sheet of a workbook, in the browser.
 *
 * A CSV file may be in UTF-8 or in the encoding a western European spreadsheet program saves by default. A date cell of a workbook is read as `YYYY-MM-DD`. Blank rows are left out.
 */
export async function readListFile(file: File): Promise<ListFileRead> {
  const { maxBytes } = IMPORT_LIMITS;
  const format = importFileFormatOf(file);
  if (format !== 'csv' && format !== 'xlsx') return { type: 'refused', key: 'adminApp.officialList.file.wrongType' };
  if (file.size > maxBytes)
    return { type: 'refused', key: 'adminApp.import.file.tooLarge', params: { maxMb: maxBytes / 1024 / 1024 } };
  const table =
    format === 'csv' ? readCsvTable(new Uint8Array(await file.arrayBuffer())) : await readWorkbookTable(file);
  if (!table) return { type: 'refused', key: 'adminApp.officialList.file.unreadable' };
  if (table.rows.length === 0) return { type: 'refused', key: 'adminApp.officialList.file.empty' };
  if (table.rows.length > OFFICIAL_LIST_MAX_ROWS)
    return {
      type: 'refused',
      key: 'adminApp.import.file.tooManyRows',
      params: { maxRows: OFFICIAL_LIST_MAX_ROWS }
    };
  return { type: 'read', table };
}

function readCsvTable(bytes: Uint8Array): ListTable | undefined {
  let read = readCsv(bytes);
  if (!read.success && read.code === 'not_utf8')
    read = readCsv(new TextEncoder().encode(new TextDecoder('windows-1252').decode(bytes)));
  if (!read.success) return undefined;
  const [header = [], ...rows] = read.rows.filter((row) => row.some((cell) => cell.trim() !== ''));
  return { header, rows };
}

async function readWorkbookTable(file: File): Promise<ListTable | undefined> {
  const read = await readXlsxRows(file, { isoDates: true });
  return read.success ? { header: read.header, rows: read.rows } : undefined;
}
