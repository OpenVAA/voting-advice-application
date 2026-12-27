import { encodeTextList } from '@openvaa/app-shared';
import { getCellAddress } from 'write-excel-file/utility';
import { LAST_CHECKED_ROW } from '#lib/admin/collections/import/xlsx.ts';

/**
 * The formulas of a workbook's checks, each written for the first data row of a sheet.
 */

/** The longest list of values a check can hold in its formula. */
const MAX_LIST_LENGTH = 255;

/** The formula of a list of values, or `undefined` where a formula cannot hold it. */
export function listFormula(values: ReadonlyArray<string>): string | undefined {
  const text = values.join(',');
  const isPlain =
    values.length > 0 && values.every((value) => encodeTextList([value]) === value && !value.includes('"'));
  return isPlain && text.length <= MAX_LIST_LENGTH ? `"${text}"` : undefined;
}

/** The external ids of a sheet, of its filled rows alone, so that the list does not end in thousands of empty lines. */
export function rowsFormula(sheet: string): string {
  return `OFFSET(${sheet}!$A$2,0,0,MAX(1,COUNTA(${sheet}!$A$2:$A$${LAST_CHECKED_ROW})),1)`;
}

/** The formula that is true for an empty cell where the range has something. */
export function missingFormula(cell: string, range: string): string {
  return `AND(COUNTA(${range})>0,ISBLANK(${cell}))`;
}

/** A column's cell on the first data row, its column fixed. */
export function cellOf(header: ReadonlyArray<string>, text: string): string {
  return `$${getCellAddress(1, header.indexOf(text))}`;
}

/** The cells of the first data row from one column to another, by default all of them. */
export function rowRange(header: ReadonlyArray<string>, from = header[0], to = header.at(-1)!): string {
  return `${cellOf(header, from)}:${cellOf(header, to)}`;
}

/** The letters of a column by its 0-based index. */
export function letterOf(index: number): string {
  return getCellAddress(0, index).slice(0, -1);
}
