import type { InterchangeCategory, InterchangeQuestion, QuestionInterchange } from './questionInterchange.schema';

/**
 * A question interchange document as the items of a `bulk_import` call. The items carry no project: the caller stamps `project_id` on each before the call.
 */

/** A reference to a row by external id, as `bulk_import` resolves it. */
export type BulkImportReference = { external_id: string };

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

/**
 * Map a parsed document to `bulk_import` items, one per category and question in document order.
 *
 * A question's `category` becomes `{ external_id }`, the form `bulk_import` resolves a relationship by, and `elections` and `constituencies` become lists of `{ external_id }`, which `bulk_import` resolves into the scope columns. Every other key is carried as it is, and a key absent from the document is absent from the item, so an upsert leaves that column unchanged. No item carries a project or a row id.
 * @param doc - A document `parseQuestionInterchange` accepted.
 * @returns The items of the `question_categories` and `questions` collections.
 */
export function toBulkImportItems(doc: QuestionInterchange): {
  question_categories: Array<BulkImportQuestionCategoryItem>;
  questions: Array<BulkImportQuestionItem>;
} {
  return {
    question_categories: doc.question_categories.map(({ elections, constituencies, ...rest }) => ({
      ...rest,
      ...scopeReferences(elections, constituencies)
    })),
    questions: doc.questions.map(({ category, elections, constituencies, ...rest }) => ({
      ...rest,
      category: { external_id: category },
      ...scopeReferences(elections, constituencies)
    }))
  };
}

/** The scope lists that are present, as references. */
function scopeReferences(
  elections: Array<string> | undefined,
  constituencies: Array<string> | undefined
): { elections?: Array<BulkImportReference>; constituencies?: Array<BulkImportReference> } {
  return {
    ...(elections ? { elections: elections.map((external_id) => ({ external_id })) } : {}),
    ...(constituencies ? { constituencies: constituencies.map((external_id) => ({ external_id })) } : {})
  };
}
