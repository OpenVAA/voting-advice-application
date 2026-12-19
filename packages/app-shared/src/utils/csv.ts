/**
 * The CSV form shared by every spreadsheet exchange: written as UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting, which spreadsheet programs open with the right encoding; read back from whatever such a program saves, a comma-, semicolon- or tab-delimited file, as long as it is UTF-8. The reader answers codes, which the caller words for its own audience.
 */

/** The byte order mark that tells a spreadsheet program the file is UTF-8. */
const BOM = String.fromCharCode(0xfeff);

/** The delimiters a saved sheet may use: a spreadsheet in a Finnish or Swedish locale saves with `;`, and a tab-separated export with a tab. */
const DELIMITERS = [',', ';', '\t'] as const;

/** A delimiter {@link readCsv} accepts. */
export type CsvDelimiter = (typeof DELIMITERS)[number];

/** Why {@link readCsv} could not read a file: its bytes are not UTF-8, or a quoted field is never closed. */
export type CsvReadErrorCode = 'not_utf8' | 'unclosed_quote';

/** The result of {@link readCsv}: the records and the delimiter they were split on, or the code of the refusal. */
export type CsvReadResult =
  { success: true; rows: Array<Array<string>>; delimiter: CsvDelimiter } | { success: false; code: CsvReadErrorCode };

/**
 * Write rows as CSV.
 * @param rows - The records, each a list of fields.
 * @returns The UTF-8 bytes, starting with the byte order mark, each record ended by CRLF.
 */
export function writeCsv(rows: ReadonlyArray<ReadonlyArray<string>>): Uint8Array {
  const text = rows.map((row) => row.map(quoteField).join(',') + '\r\n').join('');
  return new TextEncoder().encode(BOM + text);
}

/**
 * Quote a field when it holds a quote, a delimiter or a line break, doubling its inner quotes.
 */
function quoteField(field: string): string {
  return /[",;\t\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field;
}

/**
 * Decode a saved file's bytes as strict UTF-8, dropping a leading byte order mark.
 * @param bytes - The file's bytes, with or without a byte order mark.
 * @returns The text, or `undefined` when the bytes are not UTF-8.
 */
export function decodeUtf8Text(bytes: Uint8Array): string | undefined {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
  return text.startsWith(BOM) ? text.slice(BOM.length) : text;
}

/**
 * Read a CSV file. The delimiter is the first `,`, `;` or tab outside quotes on the header row.
 * @param bytes - The file's bytes, with or without a byte order mark.
 * @returns The records, each a list of fields, and the delimiter; or `not_utf8` when the bytes are not UTF-8 and `unclosed_quote` when a quoted field is never closed.
 */
export function readCsv(bytes: Uint8Array): CsvReadResult {
  const text = decodeUtf8Text(bytes);
  if (text === undefined) return { success: false, code: 'not_utf8' };
  const delimiter = detectDelimiter(text);
  const rows = parse(text, delimiter);
  return rows ? { success: true, rows, delimiter } : { success: false, code: 'unclosed_quote' };
}

/**
 * The delimiter of the header row: the first `,`, `;` or tab outside quotes, or `,` when the row has a single field.
 */
function detectDelimiter(text: string): CsvDelimiter {
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && isDelimiter(char)) return char;
    else if (!quoted && (char === '\n' || char === '\r')) break;
  }
  return ',';
}

/** Whether a character is one of the {@link DELIMITERS}. */
function isDelimiter(char: string): char is CsvDelimiter {
  return (DELIMITERS as ReadonlyArray<string>).includes(char);
}

/**
 * Split RFC 4180 text into records. A record ends at CRLF, LF or CR outside quotes; a final line end adds no empty record.
 * @returns The records, or `undefined` when the text ends inside a quoted field.
 */
function parse(text: string, delimiter: CsvDelimiter): Array<Array<string>> | undefined {
  const rows: Array<Array<string>> = [];
  let row: Array<string> = [];
  let field = '';
  let quoted = false;
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 2;
        continue;
      }
      if (char === '"') quoted = false;
      else field += char;
      i++;
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\r' || char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      if (char === '\r' && text[i + 1] === '\n') i++;
    } else {
      field += char;
    }
    i++;
  }
  if (quoted) return undefined;
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
