import {
  collectionsOf,
  decodeUtf8Text,
  IMPORT_MAX_ITEMS,
  isPlainObject,
  namedColumn,
  parseImportJson,
  parseImportSheets,
  parseImportTable,
  readCsv
} from '@openvaa/app-shared';
import { readXlsxRows, readXlsxSheets, XLSX_MIME_TYPE } from './xlsx';
import type {
  CsvDelimiter,
  ImportParseResult,
  ImportPatch,
  ImportSheetPlace,
  InterchangeFormat,
  InterchangeIssue,
  InterchangeSheet
} from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';
import type { ImportLimits, TransferFileFormat } from './importDescription.type';
import type { XlsxCellPlace } from './xlsx';

/**
 * The browser's reading of an import file: the checks a file must pass before it is parsed, then the parse into a patch. The file never leaves the browser; the server receives only the patch.
 */

/** The largest import file: 5 MB, and as many data rows as an import has items (a table file's rows below its header, a JSON file's items). */
export const IMPORT_LIMITS: ImportLimits = { maxBytes: 5 * 1024 * 1024, maxRows: IMPORT_MAX_ITEMS };

/** The extension and the MIME type of each file format. */
export const TRANSFER_FILE_TYPES: Readonly<Record<TransferFileFormat, { extension: string; mimeType: string }>> = {
  xlsx: { extension: '.xlsx', mimeType: XLSX_MIME_TYPE },
  csv: { extension: '.csv', mimeType: 'text/csv' },
  json: { extension: '.json', mimeType: 'application/json' }
};

/**
 * The file formats that an export writes and an import reads, in the order they are offered.
 * @param hasWorkbook - Whether the table form is a workbook with a sheet per collection, which a CSV file cannot hold.
 */
export function transferFormats(hasWorkbook: boolean): ReadonlyArray<TransferFileFormat> {
  return hasWorkbook ? ['xlsx', 'json'] : ['xlsx', 'csv', 'json'];
}

/** The name of a CSV delimiter, as the file line words it. */
export type ImportSeparator = 'comma' | 'semicolon' | 'tab';

/**
 * The result of reading an import file.
 * - `refused`: the file failed a check before its parse; `key` is the message of the file field.
 * - `fileIssues`: the file could not be read, or its parse refused it as a whole; the issues are the field's error.
 * - `parsed`: the file's patch, with the facts of the file line: its name, file format, JSON version or CSV separator, its number of data rows (of a table file) or items (of a JSON file), and where each row is in a workbook of several sheets.
 */
export type ImportFileRead =
  | { type: 'refused'; key: TranslationKey; params?: Record<string, number> }
  | { type: 'fileIssues'; issues: Array<InterchangeIssue> }
  | {
      type: 'parsed';
      fileName: string;
      fileFormat: TransferFileFormat;
      version?: number;
      separator?: ImportSeparator;
      rows: number;
      /** The place of the 1-based data row `n` at index `n - 1`. */
      places?: ReadonlyArray<ImportSheetPlace>;
      result: Extract<ImportParseResult<ImportPatch>, { success: true }>;
    };

/** What a read needs besides the file. */
export type ReadImportFileOptions = {
  /** The format the file is read as. */
  format: InterchangeFormat;
  /** The locales the project serves. */
  locales: ReadonlyArray<string>;
  /** Whether the table form is a workbook with a sheet per collection, so no CSV file is taken. @defaultValue false */
  isWorkbook?: boolean;
  /** @defaultValue {@link IMPORT_LIMITS} */
  limits?: ImportLimits;
};

const SEPARATORS: Readonly<Record<CsvDelimiter, ImportSeparator>> = {
  ',': 'comma',
  ';': 'semicolon',
  '\t': 'tab'
};

/**
 * Read an import file.
 *
 * In order: a missing file, a file format the import does not read (by extension, or by MIME type when the name has no known extension), a file over the limit and an empty file are refused with a `file.*` key; then the bytes are decoded (`not_utf8`, `unclosed_quote`, `not_an_object` for text that is not JSON, `unsupported_format` for bytes that are no workbook and `invalid_value` for a date cell of a single table answer file issues; in a workbook with a sheet per collection, a date cell outside the dates and the answers is an `invalid_value` of its row; a workbook's cells are read as text, untrimmed); a file of more data rows than the limit is refused; and the content is parsed into a patch, whose document-level refusal answers file issues.
 * @param file - The chosen file, or `undefined` when none is chosen.
 * @param options - The format and the project's locales.
 * @returns The refusal, the file issues, or the parsed patch with the facts of the file line.
 */
export async function readImportFile(file: File | undefined, options: ReadImportFileOptions): Promise<ImportFileRead> {
  if (!file) return { type: 'refused', key: 'adminApp.import.file.missing' };
  const { isWorkbook = false, limits: { maxBytes } = IMPORT_LIMITS } = options;
  const fileFormat = importFileFormatOf(file);
  if (!fileFormat || !transferFormats(isWorkbook).includes(fileFormat))
    return {
      type: 'refused',
      key: isWorkbook ? 'adminApp.import.file.notJsonOrWorkbook' : 'adminApp.import.file.wrongType'
    };
  if (file.size > maxBytes)
    return { type: 'refused', key: 'adminApp.import.file.tooLarge', params: { maxMb: maxBytes / 1024 / 1024 } };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) return empty();
  if (fileFormat === 'xlsx') return (isWorkbook ? readWorkbook : readFirstSheet)(file.name, bytes, options);
  return fileFormat === 'csv' ? readTable(file.name, bytes, options) : readJson(file.name, bytes, options);
}

/** The file format of a file: by its extension, else by its MIME type; `undefined` for any other file. */
export function importFileFormatOf(file: File): TransferFileFormat | undefined {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase();
  const type = file.type.split(';')[0].trim().toLowerCase();
  const formats = transferFormats(false);
  return (
    formats.find((format) => TRANSFER_FILE_TYPES[format].extension === `.${extension}`) ??
    formats.find((format) => TRANSFER_FILE_TYPES[format].mimeType === type)
  );
}

function empty(): ImportFileRead {
  return { type: 'refused', key: 'adminApp.import.file.empty' };
}

function tooManyRows({ maxRows }: ImportLimits): ImportFileRead {
  return { type: 'refused', key: 'adminApp.import.file.tooManyRows', params: { maxRows } };
}

function fileIssues(issues: Array<InterchangeIssue>): ImportFileRead {
  return { type: 'fileIssues', issues };
}

/** Read a CSV file. */
function readTable(
  fileName: string,
  bytes: Uint8Array,
  { format, locales, limits = IMPORT_LIMITS }: ReadImportFileOptions
): ImportFileRead {
  const read = readCsv(bytes);
  if (!read.success) return fileIssues([{ code: read.code, path: [] }]);
  const rows = read.rows.filter((row) => row.some((cell) => cell.trim() !== ''));
  if (rows.length === 0) return empty();
  const dataRows = rows.length - 1;
  if (dataRows > limits.maxRows) return tooManyRows(limits);
  const result = parseImportTable(format, rows, { locales, delimiter: read.delimiter });
  if (!result.success) return fileIssues(result.issues);
  return { type: 'parsed', fileName, fileFormat: 'csv', separator: SEPARATORS[read.delimiter], rows: dataRows, result };
}

/** Read the first sheet of an XLSX workbook. */
async function readFirstSheet(
  fileName: string,
  bytes: Uint8Array<ArrayBuffer>,
  { format, locales, limits = IMPORT_LIMITS }: ReadImportFileOptions
): Promise<ImportFileRead> {
  const read = await readXlsxRows(new Blob([bytes]));
  if (!read.success) return fileIssues(read.issues);
  if (read.header.length === 0) return empty();
  if (read.rows.length > limits.maxRows) return tooManyRows(limits);
  const result = parseImportTable(format, [read.header, ...read.rows], { locales });
  if (!result.success) return fileIssues(result.issues);
  return { type: 'parsed', fileName, fileFormat: 'xlsx', rows: read.rows.length, result };
}

/** Read an XLSX workbook with a sheet per collection. */
async function readWorkbook(
  fileName: string,
  bytes: Uint8Array<ArrayBuffer>,
  { format, locales, limits = IMPORT_LIMITS }: ReadImportFileOptions
): Promise<ImportFileRead> {
  const read = await readXlsxSheets(new Blob([bytes]));
  if (!read) return fileIssues([{ code: 'unsupported_format', path: [] }]);
  const { sheets, dateCells } = read;
  const { places, ...result } = parseImportSheets(format, sheets, { locales });
  if (places.length > limits.maxRows) return tooManyRows(limits);
  if (!result.success) return fileIssues(result.issues);
  if (places.length === 0) return empty();
  const refused = new Set(result.issues.map(cellOf));
  result.issues.push(
    ...misplacedDates(format, sheets, dateCells, places).filter((issue) => !refused.has(cellOf(issue)))
  );
  return { type: 'parsed', fileName, fileFormat: 'xlsx', rows: places.length, places, result };
}

/** The key of the cell an issue is about. */
function cellOf({ row, column }: InterchangeIssue): string {
  return `${row}:${column}`;
}

/**
 * The issues of the date cells in columns that hold no dates, where the spreadsheet program turned an entry such as `1-2` into a date. An answer's column is left to the import's own checks, and so is a cell of no row that is read.
 */
function misplacedDates(
  format: InterchangeFormat,
  sheets: ReadonlyArray<InterchangeSheet>,
  dateCells: ReadonlyArray<XlsxCellPlace>,
  places: ReadonlyArray<ImportSheetPlace>
): Array<InterchangeIssue> {
  return dateCells.flatMap(({ sheet, row, column }) => {
    const index = places.findIndex((place) => place.sheet === sheet && place.row === row);
    if (index < 0) return [];
    const header = sheets.find(({ name }) => name === sheet)!.rows.find((cells) => cells.some((cell) => cell.trim()))!;
    const text = (header[column] ?? '').trim();
    const named = namedColumn(format.table, text);
    const { fields } = format.collections[places[index].collection];
    const takesDate = named?.kind === 'answer' || (named?.kind === 'item' && fields[named.column]?.type === 'date');
    return takesDate ? [] : [{ code: 'invalid_value', path: [], row: index + 1, column: text }];
  });
}

/** Read a JSON file. */
function readJson(
  fileName: string,
  bytes: Uint8Array,
  { format, locales, limits = IMPORT_LIMITS }: ReadImportFileOptions
): ImportFileRead {
  const text = decodeUtf8Text(bytes);
  if (text === undefined) return fileIssues([{ code: 'not_utf8', path: [] }]);
  if (text.trim() === '') return empty();
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return fileIssues([{ code: 'not_an_object', path: [] }]);
  }
  const items = itemCount(format, input);
  if (items > limits.maxRows) return tooManyRows(limits);
  const result = parseImportJson(format, input, { locales });
  if (!result.success) return fileIssues(result.issues);
  return { type: 'parsed', fileName, fileFormat: 'json', version: result.patch.format_version, rows: items, result };
}

/** The number of items in a JSON file's collections, counting only lists. */
function itemCount(format: InterchangeFormat, input: unknown): number {
  if (!isPlainObject(input)) return 0;
  return collectionsOf(format).reduce((sum, [name]) => {
    const items = input[name];
    return sum + (Array.isArray(items) ? items.length : 0);
  }, 0);
}
