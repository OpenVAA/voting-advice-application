import { parseQuestionImportJson, parseQuestionImportTable, readCsv } from '@openvaa/app-shared';
import { readXlsxRows, XLSX_MIME_TYPE } from './xlsx';
import type { CsvDelimiter, InterchangeIssue, QuestionImportParseResult } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';

/**
 * The browser's reading of an import file: the checks a file must pass before it is parsed, then the parse into a patch. The file never leaves the browser; the server receives only the patch.
 */

/** The largest import file, in bytes: 5 MB. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** The most data rows (a table file's rows below its header, a JSON file's items) an import file may have. */
export const MAX_IMPORT_ROWS = 5000;

/** The file types the file input offers: by extension and by MIME type. */
export const IMPORT_ACCEPT: ReadonlyArray<string> = [
  '.json',
  '.csv',
  '.xlsx',
  'application/json',
  'text/csv',
  XLSX_MIME_TYPE
];

/** A file format the import reads. */
type ImportFormat = 'json' | 'csv' | 'xlsx';

/** The name of a CSV delimiter, as the file line words it. */
export type ImportSeparator = 'comma' | 'semicolon' | 'tab';

/**
 * The result of reading an import file.
 * - `refused`: the file failed a check before its parse; `key` is the message of the file field.
 * - `fileIssues`: the file could not be read, or its parse refused it as a whole; the issues are the field's error.
 * - `parsed`: the file's patch, with the facts of the file line: its name, format, JSON version or CSV separator, and its number of data rows (of a table file) or items (of a JSON file).
 */
export type ImportFileRead =
  | { type: 'refused'; key: TranslationKey; params?: Record<string, number> }
  | { type: 'fileIssues'; issues: Array<InterchangeIssue> }
  | {
      type: 'parsed';
      fileName: string;
      format: ImportFormat;
      version?: number;
      separator?: ImportSeparator;
      rows: number;
      result: Extract<QuestionImportParseResult, { success: true }>;
    };

/** What a read needs besides the file. */
export type ReadImportFileOptions = {
  /** The locales the project serves. */
  locales: ReadonlyArray<string>;
};

/** The byte order mark a spreadsheet program may write at a file's start. */
const BOM = '﻿';

const SEPARATORS: Readonly<Record<CsvDelimiter, ImportSeparator>> = {
  ',': 'comma',
  ';': 'semicolon',
  '\t': 'tab'
};

/**
 * Read an import file.
 *
 * In order: a missing file, a type other than JSON, CSV or XLSX (by extension, or by MIME type when the name has no known extension), a file over {@link MAX_IMPORT_BYTES} and an empty file are refused with a `file.*` key; then the bytes are decoded (`not_utf8`, `unclosed_quote`, `not_an_object` for text that is not JSON, `unsupported_format` for bytes that are no workbook and `invalid_value` for a date cell of a workbook answer file issues; a workbook's cells are read as text, untrimmed); a file of more than {@link MAX_IMPORT_ROWS} data rows is refused; and the content is parsed into a patch, whose document-level refusal answers file issues.
 * @param file - The chosen file, or `undefined` when none is chosen.
 * @param options - The project's locales.
 * @returns The refusal, the file issues, or the parsed patch with the facts of the file line.
 */
export async function readImportFile(file: File | undefined, options: ReadImportFileOptions): Promise<ImportFileRead> {
  if (!file) return { type: 'refused', key: 'adminApp.import.file.missing' };
  const format = formatOf(file);
  if (!format) return { type: 'refused', key: 'adminApp.import.file.wrongType' };
  if (file.size > MAX_IMPORT_BYTES)
    return { type: 'refused', key: 'adminApp.import.file.tooLarge', params: { maxMb: MAX_IMPORT_BYTES / 1024 / 1024 } };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) return empty();
  if (format === 'xlsx') return readWorkbook(file.name, bytes, options);
  return format === 'csv' ? readTable(file.name, bytes, options) : readJson(file.name, bytes, options);
}

/** The format of a file: by its extension, else by its MIME type; `undefined` for any other file. */
function formatOf(file: File): ImportFormat | undefined {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase();
  if (extension === 'json' || extension === 'csv' || extension === 'xlsx') return extension;
  const type = file.type.split(';')[0].trim().toLowerCase();
  if (type === 'application/json') return 'json';
  if (type === 'text/csv') return 'csv';
  if (type === XLSX_MIME_TYPE) return 'xlsx';
  return undefined;
}

function empty(): ImportFileRead {
  return { type: 'refused', key: 'adminApp.import.file.empty' };
}

function tooManyRows(): ImportFileRead {
  return { type: 'refused', key: 'adminApp.import.file.tooManyRows', params: { maxRows: MAX_IMPORT_ROWS } };
}

function fileIssues(issues: Array<InterchangeIssue>): ImportFileRead {
  return { type: 'fileIssues', issues };
}

/** Read a CSV file. */
function readTable(fileName: string, bytes: Uint8Array, { locales }: ReadImportFileOptions): ImportFileRead {
  const read = readCsv(bytes);
  if (!read.success) return fileIssues([{ code: read.code, path: [] }]);
  const rows = read.rows.filter((row) => row.some((cell) => cell.trim() !== ''));
  if (rows.length === 0) return empty();
  const dataRows = rows.length - 1;
  if (dataRows > MAX_IMPORT_ROWS) return tooManyRows();
  const result = parseQuestionImportTable(rows, { locales, delimiter: read.delimiter });
  if (!result.success) return fileIssues(result.issues);
  return { type: 'parsed', fileName, format: 'csv', separator: SEPARATORS[read.delimiter], rows: dataRows, result };
}

/** Read an XLSX workbook. */
async function readWorkbook(
  fileName: string,
  bytes: Uint8Array<ArrayBuffer>,
  { locales }: ReadImportFileOptions
): Promise<ImportFileRead> {
  const read = await readXlsxRows(new Blob([bytes]));
  if (!read.success) return fileIssues(read.issues);
  if (read.header.length === 0) return empty();
  if (read.rows.length > MAX_IMPORT_ROWS) return tooManyRows();
  const result = parseQuestionImportTable([read.header, ...read.rows], { locales });
  if (!result.success) return fileIssues(result.issues);
  return { type: 'parsed', fileName, format: 'xlsx', rows: read.rows.length, result };
}

/** Read a JSON file. */
function readJson(fileName: string, bytes: Uint8Array, { locales }: ReadImportFileOptions): ImportFileRead {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return fileIssues([{ code: 'not_utf8', path: [] }]);
  }
  if (text.startsWith(BOM)) text = text.slice(BOM.length);
  if (text.trim() === '') return empty();
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return fileIssues([{ code: 'not_an_object', path: [] }]);
  }
  const items = itemCount(input);
  if (items > MAX_IMPORT_ROWS) return tooManyRows();
  const result = parseQuestionImportJson(input, { locales });
  if (!result.success) return fileIssues(result.issues);
  return { type: 'parsed', fileName, format: 'json', version: result.patch.version, rows: items, result };
}

/** The number of items in a JSON file's two collections, counting only lists. */
function itemCount(input: unknown): number {
  if (typeof input !== 'object' || input === null) return 0;
  const { question_categories, questions } = input as Record<string, unknown>;
  return (
    (Array.isArray(question_categories) ? question_categories.length : 0) +
    (Array.isArray(questions) ? questions.length : 0)
  );
}
