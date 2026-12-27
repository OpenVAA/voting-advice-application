import { IMPORT_MAX_ITEMS } from '@openvaa/app-shared';
import type { InterchangeIssue, InterchangeSheet } from '@openvaa/app-shared';
import type { Feature, FileContent, SheetOptions } from 'write-excel-file/browser';
import type * as Utility from 'write-excel-file/utility';

/**
 * Reading and writing tables of text in XLSX workbooks: one table as the first sheet, with the same header and rows as its CSV form, or a sheet per table with checks the spreadsheet program makes while it is filled in. The libraries are loaded only when a workbook is read or written, and run on the page's own thread, so no worker script is needed.
 */

/** A cell as the reader answers it, a number kept as its text in the file. */
type XlsxCell = string | boolean | Date | null;

/** How the reader reads every workbook. */
const READ_OPTIONS = { trim: false, parseNumber: (text: string) => text, worker: false };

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
    sheet = await readSheet(file, READ_OPTIONS);
  } catch {
    return { success: false, issues: [{ code: 'unsupported_format', path: [] }] };
  }
  const [header = [], ...data] = sheet.filter((row) => row.some((cell) => cell !== null && cell !== ''));
  const headerText = header.map(cellText);
  const issues: Array<InterchangeIssue> = [];
  const rows = data.map((row, index) =>
    row.map((cell, column) => {
      if (cell instanceof Date) {
        if (isoDates) return isoDate(cell);
        issues.push({ code: 'invalid_value', path: [], row: index + 1, column: headerText[column] ?? '' });
        return '';
      }
      return cellText(cell);
    })
  );
  if (header.some((cell) => cell instanceof Date)) issues.unshift({ code: 'invalid_value', path: [] });
  return issues.length ? { success: false, issues } : { success: true, header: headerText, rows };
}

/** Where a cell is: the name of its sheet, its 1-based row and its 0-based column. */
export type XlsxCellPlace = { sheet: string; row: number; column: number };

/** Every sheet of a workbook in order, and the cells whose text was a date. */
export type XlsxSheetsRead = { sheets: Array<InterchangeSheet>; dateCells: Array<XlsxCellPlace> };

/**
 * Read every sheet of a workbook as text rows, blank rows included, a date cell as `YYYY-MM-DD` and any other cell as {@link readXlsxRows} reads it.
 * @param file - The workbook.
 * @returns The sheets with the places of their date cells, or `null` for bytes that are no workbook.
 */
export async function readXlsxSheets(file: Blob): Promise<XlsxSheetsRead | null> {
  const { default: readWorkbook } = await import('read-excel-file/browser');
  const dateCells: Array<XlsxCellPlace> = [];
  try {
    const sheets = (await readWorkbook(file, READ_OPTIONS)).map(({ sheet, data }) => ({
      name: sheet,
      rows: (data as Array<Array<XlsxCell>>).map((row, index) =>
        row.map((cell, column) => {
          if (!(cell instanceof Date)) return cellText(cell);
          dateCells.push({ sheet, row: index + 1, column });
          return isoDate(cell);
        })
      )
    }));
    return { sheets, dateCells };
  } catch {
    return null;
  }
}

/** A date cell as `YYYY-MM-DD`. */
function isoDate(cell: Date): string {
  return cell.toISOString().slice(0, 10);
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

/** What the spreadsheet program checks in the cells of a column, and says when one is chosen. */
export type WorkbookCheck = {
  /** `list` offers the values of `formula`, `custom` needs `formula` to be true; formulas are written for the first data row. */
  type: 'list' | 'custom' | 'date' | 'decimal' | 'none';
  formula?: string;
  /** Whether another value is refused rather than warned of. */
  strict?: boolean;
  /** What the message beside a chosen cell says, under its title. */
  title: string;
  prompt: string;
  /** What is said of another value. */
  error?: string;
};

/** A column of a workbook's sheet. */
export type WorkbookColumn = {
  /** In characters. */
  width: number;
  /** Whether what is typed stays text, so an id keeps its leading zeros. */
  isText?: boolean;
  check?: WorkbookCheck;
  /** A formula for the first data row that is true where the cell must still be filled, which highlights it. */
  missing?: string;
};

/** A sheet of a workbook. `header`: whether the first row names the columns and stays in view; `headings`: the 0-based rows in bold. */
export type WorkbookSheet = {
  name: string;
  rows: ReadonlyArray<ReadonlyArray<string>>;
  columns: ReadonlyArray<WorkbookColumn>;
  header: boolean;
  headings?: ReadonlyArray<number>;
};

/** The last row the checks reach: the header and as many rows as an import takes. */
export const LAST_CHECKED_ROW = IMPORT_MAX_ITEMS + 1;

/** How many empty rows below the data keep typed values as text. */
const EMPTY_ROWS = 300;

/** The longest title a check may have, by the file format. */
const MAX_TITLE_LENGTH = 32;

/** The longest prompt or error a check may have, by the file format. */
export const MAX_PROMPT_LENGTH = 255;

const HEADER_STYLE = { fontWeight: 'bold', backgroundColor: '#e5e7eb', textColor: '#111827' } as const;
const HEADING_STYLE = { fontWeight: 'bold' } as const;
const MISSING_STYLE = { backgroundColor: '#fde68a' } as const;

/**
 * Write a workbook with a sheet per table, every filled cell as a text cell except the numbers of a column of numbers, and the checks of its columns.
 * @param sheets - The sheets.
 * @returns The workbook.
 */
export async function writeXlsxWorkbook(sheets: ReadonlyArray<WorkbookSheet>): Promise<Blob> {
  const [{ default: writeExcelFile }, utility] = await Promise.all([
    import('write-excel-file/browser'),
    import('write-excel-file/utility')
  ]);
  const checks: Feature<string | FileContent> = {
    files: {
      transform: {
        'xl/worksheets/sheet{id}.xml': {
          transform: (xml, _options, { sheetIndex }) => {
            const markup = checksMarkup(sheets[sheetIndex].columns, utility);
            return markup
              ? utility.insertElementMarkupAccordingToOrderOfSiblings(
                  xml,
                  markup,
                  utility.getOrderOfSiblings('xl/worksheets/sheet{id}.xml', 'worksheet') ?? [],
                  'worksheet'
                )
              : xml;
          }
        }
      }
    }
  };
  return writeExcelFile(
    sheets.map(({ name, rows, columns, header, headings = [] }) => ({
      sheet: name,
      data: [
        ...rows.map((row, index) =>
          row.map((value, column) =>
            header && index === 0
              ? { value, type: String, ...HEADER_STYLE }
              : value === ''
                ? emptyCell(columns[column])
                : { ...filledCell(value, columns[column], !header), ...(headings.includes(index) ? HEADING_STYLE : {}) }
          )
        ),
        ...(header ? Array.from({ length: EMPTY_ROWS }, () => columns.map(emptyCell)) : [])
      ],
      columns: columns.map(({ width }) => ({ width })),
      ...(header ? { stickyRowsCount: 1 } : { showGridLines: false }),
      ...highlights(columns)
    })),
    { worker: false, features: [checks] }
  ).toBlob();
}

/** A filled cell: a number as one in a column of numbers, any other value as text. */
function filledCell(value: string, { check }: WorkbookColumn, wrap: boolean) {
  const number = Number(value);
  return check?.type === 'decimal' && String(number) === value
    ? { value: number, type: Number, alignVertical: 'top' as const }
    : { value, type: String, format: '@', wrap, alignVertical: 'top' as const };
}

type ConditionalFormatting = NonNullable<SheetOptions<FileContent>['conditionalFormatting']>[number];

/** The highlights of the cells that must still be filled. The writer takes no empty list. */
function highlights(columns: ReadonlyArray<WorkbookColumn>): Pick<SheetOptions<FileContent>, 'conditionalFormatting'> {
  const conditionalFormatting = columns.flatMap(({ missing }, index): Array<ConditionalFormatting> => {
    const column = index + 1;
    return missing
      ? [
          {
            cellRange: { from: { row: 2, column }, to: { row: LAST_CHECKED_ROW, column } },
            condition: { formula: missing },
            style: MISSING_STYLE
          }
        ]
      : [];
  });
  return conditionalFormatting.length ? { conditionalFormatting } : {};
}

/** An empty cell that keeps what is typed into it as text, where its column does. */
function emptyCell({ isText }: WorkbookColumn): { type: StringConstructor; format: string } | null {
  return isText ? { type: String, format: '@' } : null;
}

/** The markup of a sheet's checks, empty without any. */
function checksMarkup(
  columns: ReadonlyArray<WorkbookColumn>,
  { getCellAddress, getOpeningTagMarkup, sanitizeTextContent }: typeof Utility
): string {
  const markup = columns.flatMap(({ check }, index) => {
    if (!check) return [];
    const { type, strict, title, prompt, error } = check;
    const attributes = {
      type,
      ...(type === 'date' || type === 'decimal' ? { operator: 'greaterThan' } : {}),
      errorStyle: strict ? 'stop' : 'warning',
      allowBlank: 1,
      showInputMessage: 1,
      showErrorMessage: 1,
      errorTitle: cut(title, MAX_TITLE_LENGTH),
      ...(error ? { error: cut(error, MAX_PROMPT_LENGTH) } : {}),
      promptTitle: cut(title, MAX_TITLE_LENGTH),
      prompt: cut(prompt, MAX_PROMPT_LENGTH),
      sqref: `${getCellAddress(1, index)}:${getCellAddress(LAST_CHECKED_ROW - 1, index)}`
    };
    const formula = type === 'date' ? '1' : type === 'decimal' ? '-1E+100' : check.formula;
    const inner = formula === undefined ? '' : `<formula1>${sanitizeTextContent(formula)}</formula1>`;
    // A line break written as itself in an attribute is read as a space.
    const tag = getOpeningTagMarkup('dataValidation', attributes).replaceAll('\n', '&#10;');
    return [`${tag}${inner}</dataValidation>`];
  });
  return markup.length ? `<dataValidations count="${markup.length}">${markup.join('')}</dataValidations>` : '';
}

/** A text cut to a length, with an ellipsis where something is left out. */
export function cut(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}
