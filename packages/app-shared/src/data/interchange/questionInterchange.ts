import { bulkImportItems } from './core/bulkItems';
import { interchangeFromStoredRows } from './core/fromStoredRows';
import { parseInterchange } from './core/parse';
import { unflattenTable } from './core/table';
import { QUESTION_FORMAT } from './questionInterchange.schema';
import type { BulkImportReference } from './core/bulkItems';
import type { InterchangePatchItem } from './core/format';
import type { StoredRowsInput, StoredRowsResult } from './core/fromStoredRows';
import type { InterchangeParseResult, ParseInterchangeOptions } from './core/parse';
import type { ImportPatch } from './core/patch.schema';
import type { TableOptions, TableParseResult } from './core/table';
import type { InterchangeCategory, InterchangeQuestion, QuestionInterchange } from './questionInterchange.schema';

/**
 * The functions of the interchange core over the question format, with the question types.
 */

/** The stored columns of a question category the mapper reads; a generated `question_categories` row is assignable to it. */
export type StoredQuestionCategoryRow = {
  id: string;
  external_id: string | null;
  name: unknown;
  short_name: unknown;
  info: unknown;
  color: unknown;
  image: unknown;
  sort_order: number | null;
  subtype: string | null;
  custom_data: unknown;
  category_type: string | null;
  draft: boolean | null;
  election_ids: unknown;
  constituency_ids: unknown;
  election_rounds: unknown;
  entity_type: unknown;
};

/** The stored columns of a question the mapper reads; a generated `questions` row is assignable to it. */
export type StoredQuestionRow = Omit<StoredQuestionCategoryRow, 'category_type'> & {
  type: string;
  category_id: string;
  choices: unknown;
  settings: unknown;
  allow_open: boolean | null;
  required: boolean | null;
};

/** A category item of an import. */
export type CategoryPatch = InterchangePatchItem<(typeof QUESTION_FORMAT)['collections']['question_categories']>;

/** A question item of an import. */
export type QuestionPatch = InterchangePatchItem<(typeof QUESTION_FORMAT)['collections']['questions']>;

/** The patch a question import posts. */
export type QuestionImportPatch = ImportPatch<(typeof QUESTION_FORMAT)['collections']>;

/** The answer of the parse of a question document. */
export type QuestionInterchangeParseResult = InterchangeParseResult<QuestionInterchange>;

/** The answer of the read of a question table as a document. */
export type QuestionTableParseResult = TableParseResult<QuestionInterchange>;

/** A question category as a `bulk_import` item, its scope references as `{ external_id }` objects. */
export type BulkImportQuestionCategoryItem = Omit<InterchangeCategory, 'elections' | 'constituencies'> & {
  elections?: Array<BulkImportReference>;
  constituencies?: Array<BulkImportReference>;
};

/** A question as a `bulk_import` item, its category and scope references as `{ external_id }` objects. */
export type BulkImportQuestionItem = Omit<InterchangeQuestion, 'category' | 'elections' | 'constituencies'> & {
  category: BulkImportReference;
  elections?: Array<BulkImportReference>;
  constituencies?: Array<BulkImportReference>;
};

/** {@link parseInterchange} of a question document. */
export function parseQuestionInterchange(
  input: unknown,
  options?: ParseInterchangeOptions
): QuestionInterchangeParseResult {
  return parseInterchange(QUESTION_FORMAT, input, options);
}

/** {@link unflattenTable} of a question table. */
export function unflattenQuestionTable(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  options?: TableOptions
): QuestionTableParseResult {
  return unflattenTable(QUESTION_FORMAT, rows, options);
}

/** {@link interchangeFromStoredRows} of stored categories and questions, with the external ids of the elections and constituencies they are scoped to. */
export function questionInterchangeFromStoredRows({
  categories,
  questions,
  electionExternalIds,
  constituencyExternalIds,
  ...options
}: {
  categories: ReadonlyArray<StoredQuestionCategoryRow>;
  questions: ReadonlyArray<StoredQuestionRow>;
  electionExternalIds: ReadonlyMap<string, string>;
  constituencyExternalIds: ReadonlyMap<string, string>;
} & Pick<StoredRowsInput, 'locales' | 'unservedLocales'>): StoredRowsResult<QuestionInterchange> {
  return interchangeFromStoredRows(QUESTION_FORMAT, {
    rows: { question_categories: categories, questions },
    externalIds: { elections: electionExternalIds, constituencies: constituencyExternalIds },
    ...options
  });
}

/** {@link bulkImportItems} of a question document. */
export function toBulkImportItems(doc: QuestionInterchange): {
  question_categories: Array<BulkImportQuestionCategoryItem>;
  questions: Array<BulkImportQuestionItem>;
} {
  return bulkImportItems(QUESTION_FORMAT, doc) as unknown as ReturnType<typeof toBulkImportItems>;
}
