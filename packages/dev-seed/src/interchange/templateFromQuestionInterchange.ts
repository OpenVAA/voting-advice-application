/**
 * A question interchange document as a dev-seed template that writes exactly the document's categories and questions.
 *
 * Every generator's synthetic count is 0, no app settings row, no portraits and no translation expansion, so a load adds nothing the file does not state.
 *
 * Prefix rules, for the effective external-id prefix `p`:
 *   - a row's `external_id` is left as the file states it: the generators prefix it with `p`, as they do every `fixed[]` row;
 *   - a question's `category` reference becomes `p` + the id when that category is in the same document, since its row is written with `p`, and stays as it is otherwise, naming a category already in the project;
 *   - `elections` and `constituencies` references are never prefixed: they name rows already in the project, which `bulk_import` resolves by external id.
 *
 * `draft` and `custom_data` are written as the file states them, except that an absent `draft` writes a draft, as the Admin App import creates one.
 */

import { toBulkImportItems } from '@openvaa/app-shared';
import type { QuestionInterchange } from '@openvaa/app-shared';
import type { QuestionCategoriesFixedRow, QuestionsFixedRow } from '../template/permittedKeys';
import type { Template } from '../template/types';

/** The seed of a converted template. Nothing in it is synthetic, so the value only fixes the run's random state. */
const INTERCHANGE_TEMPLATE_SEED = 1;

/** The options of {@link templateFromQuestionInterchange}. */
export interface TemplateFromQuestionInterchangeOptions {
  /** The effective external-id prefix of the run, baked into category references and set as the template's `externalIdPrefix`. */
  externalIdPrefix: string;
}

/**
 * Convert a parsed question interchange document into a dev-seed template of exactly its rows.
 *
 * @param doc - A document `parseQuestionInterchange` accepted.
 * @param options - The effective external-id prefix; see this module's header for where it is applied.
 * @returns A template whose `question_categories.fixed` and `questions.fixed` are the document's items as `bulk_import` items, with every synthetic count 0.
 */
export function templateFromQuestionInterchange(
  doc: QuestionInterchange,
  { externalIdPrefix }: TemplateFromQuestionInterchangeOptions
): Template {
  const items = toBulkImportItems(doc);
  const categoriesInDocument = new Set(doc.question_categories.map(({ external_id }) => external_id));

  const categories: Array<QuestionCategoriesFixedRow> = items.question_categories.map((item) => ({
    ...item,
    draft: item.draft ?? true
  }));
  const questions: Array<QuestionsFixedRow> = items.questions.map(({ category, ...item }) => ({
    ...item,
    draft: item.draft ?? true,
    category: {
      external_id: categoriesInDocument.has(category.external_id)
        ? `${externalIdPrefix}${category.external_id}`
        : category.external_id
    }
  }));

  return {
    seed: INTERCHANGE_TEMPLATE_SEED,
    externalIdPrefix,
    generateTranslationsForAllLocales: false,
    portraits: false,
    elections: { count: 0 },
    constituency_groups: { count: 0 },
    constituencies: { count: 0 },
    organizations: { count: 0 },
    alliances: { count: 0 },
    factions: { count: 0 },
    candidates: { count: 0 },
    question_categories: { count: 0, fixed: categories },
    questions: { count: 0, fixed: questions },
    nominations: { count: 0 },
    app_settings: { count: 0 },
    feedback: { count: 0 }
  };
}
