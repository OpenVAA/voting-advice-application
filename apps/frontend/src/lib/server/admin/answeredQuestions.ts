import {
  answerCountsText,
  categoryCountsText,
  semanticChangeText,
  wordingChangeText
} from '#lib/admin/questions/semanticText.ts';
import { getLocale, t } from '#lib/i18n/index.ts';
import type { ImportPlanRow } from '#lib/admin/collections/import/importPlan.type.ts';
import type { QuestionConfirmation } from '#lib/admin/questions/import/importPlan.type.ts';

/**
 * An answered question that an import changes, or a category of answered questions whose type it changes, and what a person is warned of before it: how many have answered, what changes in what the answers mean, and that the answers are kept. `personOnly` says that only a person may confirm the change; a program may make a new wording after a preview.
 */
export type AnsweredQuestionChange = {
  kind: 'question' | 'category';
  external_id: string;
  personOnly: boolean;
  warnings: Array<string>;
};

/**
 * The answered questions that an import rewords, or whose answers would mean something else after it, and the categories of such questions whose type changes.
 * @param rows - The rows of the import's plan.
 */
export function answeredQuestionsOf(rows: ReadonlyArray<ImportPlanRow>): Array<AnsweredQuestionChange> {
  return rows.flatMap(({ kind, externalId, confirm }) => {
    if (!confirm) return [];
    const { changes, wording, counts } = confirm as QuestionConfirmation;
    return {
      kind: kind as AnsweredQuestionChange['kind'],
      external_id: externalId,
      personOnly: changes.length > 0,
      warnings: [
        kind === 'category' ? categoryCountsText(counts, t) : answerCountsText(counts, t),
        ...wording.map((field) => wordingChangeText(field, t)),
        ...changes.map((change) => semanticChangeText(change, getLocale(), t)),
        t('adminApp.questions.editor.confirm.consequence')
      ]
    };
  });
}
