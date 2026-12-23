/**
 * The CSV form of a translation review sheet, read and written by the shared reader of `@openvaa/app-shared`; this module maps the reader's codes to the review scripts' messages. The scripts import the built package: turbo's `test:unit` builds it first, and a bare `tsx` run needs `yarn build --filter=@openvaa/app-shared` once.
 */

import { readCsv as readSharedCsv, writeCsv } from '@openvaa/app-shared';
import type { CsvReadErrorCode } from '@openvaa/app-shared';

export { writeCsv };

/** An input the review scripts refuse, such as a sheet that is not UTF-8 or an input file of another shape; their command lines exit with 2 on it. */
export class ReviewInputError extends Error {
  override name = 'ReviewInputError';
}

/** The message of each refusal of the shared reader, worded for a reviewer returning a sheet. */
const READ_ERROR_MESSAGES: Record<CsvReadErrorCode, string> = {
  not_utf8:
    'The sheet is not UTF-8 text. Open it in the spreadsheet program and save it again as "CSV UTF-8 (comma delimited)".',
  unclosed_quote: 'The sheet ends inside a quoted field: a closing quote is missing.'
};

/**
 * Read a review sheet with the shared `readCsv` of `@openvaa/app-shared`, which takes the delimiter (`,`, `;` or a tab) from the header row.
 * @param bytes - The file's bytes.
 * @returns The records, each a list of fields.
 * @throws A {@link ReviewInputError} if the bytes are not UTF-8, with an instruction to save the sheet as "CSV UTF-8", or a quoted field is never closed.
 */
export function readCsv(bytes: Uint8Array): Array<Array<string>> {
  const result = readSharedCsv(bytes);
  if (!result.success) throw new ReviewInputError(READ_ERROR_MESSAGES[result.code]);
  return result.rows;
}
