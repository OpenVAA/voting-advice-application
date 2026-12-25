import { flattenTable, writeCsv } from '@openvaa/app-shared';
import { writeXlsxBlob } from './xlsx';
import type { InterchangeFormat, TableExpansion } from '@openvaa/app-shared';
import type { TransferFileFormat } from './importDescription.type';

/**
 * The browser's writing of an export file: its name, its content in the chosen format and the download that saves it.
 */

/** The longest project part of an export file name. */
const MAX_NAME_LENGTH = 40;

/** The project part of a file name when the project's name has no letter or digit. */
const FALLBACK_NAME = 'project';

/** The options of a CSV or XLSX export. */
export type ExportTableOptions = {
  /** The project's locales: each localized field gets one column per locale, even where every cell is empty. */
  locales: ReadonlyArray<string>;
  /** The Columns setting. */
  expansion: TableExpansion;
};

/**
 * The name of an export file: `{project}-{slug}-{YYYY-MM-DD}.{ext}`.
 *
 * The project part is the name lower-cased, with the letters and digits of every script kept and each run of anything else made one `-`, trimmed of dashes and cut to 40 characters; `project` when nothing is left. The date is the day in the given time zone.
 * @param projectName - The project's name, or `null` when it is unknown.
 * @param slug - What the file holds, such as `questions`.
 * @param ext - The file extension.
 * @param now - The moment of the export.
 * @param timeZone - The admin's time zone; the runtime's own by default.
 * @returns The file name.
 */
export function exportFileName(
  projectName: string | null,
  slug: string,
  ext: TransferFileFormat,
  now: Date,
  timeZone?: string
): string {
  return `${projectSlug(projectName)}-${slug}-${isoDate(now, timeZone)}.${ext}`;
}

/** The project part of a file name. */
function projectSlug(projectName: string | null): string {
  const slug = (projectName ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  const cut = [...slug].slice(0, MAX_NAME_LENGTH).join('').replace(/-+$/, '');
  return cut || FALLBACK_NAME;
}

/** The day of a moment in a time zone, as `YYYY-MM-DD`. */
function isoDate(now: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now)
    .reduce<Record<string, string>>((all, { type, value }) => ({ ...all, [type]: value }), {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * The content of an export file.
 *
 * JSON is the canonical document, pretty-printed with a trailing newline. CSV is its table form under the chosen Columns setting, with a column per locale for each localized field: UTF-8 with a byte order mark, CRLF line ends, and every text cell neutralised so a spreadsheet program never runs it as a formula. XLSX is the same table rows in the first sheet of a workbook, every cell a text cell; its writer is loaded only for an XLSX export.
 * @param interchange - The document's format.
 * @param document - The canonical interchange document.
 * @param fileFormat - The file format.
 * @param options - The locales and the Columns setting of a CSV or XLSX export.
 * @returns The file's content.
 */
export async function exportBlob(
  interchange: InterchangeFormat,
  document: object,
  fileFormat: TransferFileFormat,
  options?: ExportTableOptions
): Promise<Blob> {
  if (fileFormat === 'json') return new Blob([JSON.stringify(document, null, 2) + '\n'], { type: 'application/json' });
  const table = flattenTable(interchange, document, options);
  if (fileFormat === 'xlsx') {
    const [header = [], ...rows] = table;
    return writeXlsxBlob(header, rows);
  }
  const bytes = writeCsv(table);
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'text/csv;charset=utf-8' });
}

/**
 * Save a file through the browser's download: a temporary `<a download>` is clicked, then removed and its object URL revoked. Must run in the browser.
 * @param blob - The file's content.
 * @param fileName - The name the file is saved under.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
}
