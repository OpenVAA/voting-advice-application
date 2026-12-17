/**
 * The CSV form of a translation review sheet: written as UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting, which spreadsheet programs open with the right encoding; read back from whatever such a program saves, a comma- or semicolon-delimited file, as long as it is UTF-8.
 */

/** An input the review scripts cannot decide on, such as a sheet that is not UTF-8 or an input file of another shape; their command lines exit with 2 on it. */
export class CannotDecideError extends Error {
  override name = 'CannotDecideError';
}

/** The byte order mark that tells a spreadsheet program the file is UTF-8. */
const BOM = String.fromCharCode(0xfeff);

/** The delimiters a returned sheet may use: a spreadsheet in a Finnish or Swedish locale saves with `;`. */
const DELIMITERS = [',', ';'] as const;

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
  return /[",;\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field;
}

/**
 * Read a CSV file. The delimiter is the first `,` or `;` outside quotes on the header row.
 * @param bytes - The file's bytes.
 * @returns The records, each a list of fields.
 * @throws A {@link CannotDecideError} if the bytes are not UTF-8, with an instruction to save the sheet as "CSV UTF-8", or a quoted field is never closed.
 */
export function readCsv(bytes: Uint8Array): Array<Array<string>> {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new CannotDecideError(
      'The sheet is not UTF-8 text. Open it in the spreadsheet program and save it again as "CSV UTF-8 (comma delimited)".'
    );
  }
  if (text.startsWith(BOM)) text = text.slice(BOM.length);
  return parse(text, detectDelimiter(text));
}

/**
 * The delimiter of the header row: the first `,` or `;` outside quotes, or `,` when the row has a single field.
 */
function detectDelimiter(text: string): string {
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (DELIMITERS as ReadonlyArray<string>).includes(char)) return char;
    else if (!quoted && (char === '\n' || char === '\r')) break;
  }
  return ',';
}

/**
 * Split RFC 4180 text into records. A record ends at CRLF, LF or CR outside quotes; a final line end adds no empty record.
 */
function parse(text: string, delimiter: string): Array<Array<string>> {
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
  if (quoted) throw new CannotDecideError('The sheet ends inside a quoted field: a closing quote is missing.');
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
