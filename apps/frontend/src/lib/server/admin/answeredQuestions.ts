import { hasOrMayHaveAnswers } from '#lib/admin/questions/semanticDiff.ts';
import { answerCountsText, semanticChangeText } from '#lib/admin/questions/semanticText.ts';
import { getLocale, t } from '#lib/i18n/index.ts';
import type { FieldChange } from '#lib/admin/collections/import/fieldChanges.ts';
import type { ImportPlanRow } from '#lib/admin/collections/import/importPlan.type.ts';
import type { QuestionConfirmation } from '#lib/admin/questions/import/importPlan.type.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * An answered question that an import changes, and what a person is warned of before it: how many have answered, what changes in what the answers mean, and that the answers are kept. `needsConfirmation` says that the import is made only when a person confirms the change; a new wording alone needs none.
 */
export type AnsweredQuestionChange = {
  kind: 'question' | 'category';
  external_id: string;
  personOnly: boolean;
  warnings: Array<string>;
};

/** The texts that say what a question asks. */
const WORDING_FIELDS: ReadonlyArray<string> = ['name', 'info'];

/**
 * The answered questions that an import rewords, or whose answers would mean something else after it, and the categories of such questions whose type changes.
 * @param rows - The rows of the import's plan.
 * @param counts - The answer counts by question external id. A question without one may have answers.
 */
export function answeredQuestionsOf(
  rows: ReadonlyArray<ImportPlanRow>,
  counts: Readonly<Record<string, AnswerTotal | null>>
): Array<AnsweredQuestionChange> {
  return rows.flatMap(({ kind, externalId, outcome, changes, confirm }) => {
    if (kind !== 'question' || outcome !== 'update') return [];
    const count = (Object.hasOwn(counts, externalId) && counts[externalId]) || null;
    if (!confirm && !(changes.some(rewords) && hasOrMayHaveAnswers(count && count.candidates + count.organizations)))
      return [];
    const semantic = (confirm as QuestionConfirmation | undefined)?.changes ?? [];
    return {
      external_id: externalId,
      needsConfirmation: !!confirm,
      warnings: [
        answerCountsText(count, t),
        ...semantic.map((change) => semanticChangeText(change, getLocale(), t)),
        t('adminApp.questions.editor.confirm.consequence')
      ]
    };
  });
}

/** Whether a change replaces or clears a text of the question; a translation added where there was none does not. */
function rewords({ ref, before }: FieldChange): boolean {
  return 'field' in ref && WORDING_FIELDS.includes(ref.field) && !!before;
}
