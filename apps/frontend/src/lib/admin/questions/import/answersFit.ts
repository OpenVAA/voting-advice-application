import { isEqualJson, QUESTION_COLLECTION } from '@openvaa/app-shared';
import { mergeItem } from '#lib/admin/collections/import/mergeItem.ts';
import { planQuestionImport, QUESTION_PLANNER_KEYS } from '#lib/admin/questions/import/planQuestionImport.ts';
import { TYPE_SETTING_KEYS } from '#lib/admin/questions/questionForm.ts';
import { hasOrMayHaveAnswers } from '#lib/admin/questions/semanticDiff.ts';
import type { InterchangeQuestion, QuestionImportPatch } from '@openvaa/app-shared';
import type { ImportStoredSnapshot } from '#lib/admin/questions/import/importPlan.type.ts';
import type { QuestionType } from '#lib/admin/questions/questionForm.ts';
import type { AnswersFitItem, AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * What the import asks the database's answer-fits check: the answered questions whose type, choices or selection bounds it changes, each with only the values that change.
 */

/**
 * The fits-check items of an import. The candidates are the update rows of a plan made without verdicts whose question has answers or could not be counted; each is merged as the commit would merge it and asked about with only the values that change.
 * @param patch - The import's patch.
 * @param stored - The stored rows.
 * @param counts - The answer counts by question external id.
 * @param locales - The project's locales, default first.
 * @returns The items, empty when no question needs asking.
 */
export function answerFitItems(
  patch: QuestionImportPatch,
  stored: ImportStoredSnapshot,
  counts: Record<string, AnswerTotal | null>,
  locales: ReadonlyArray<string>
): Array<AnswersFitItem> {
  const defaultLocale = locales[0];
  const storedQuestions = new Map(stored.questions.map((entry) => [entry.item.external_id, entry.item]));
  const updates = new Set(
    planQuestionImport({ patch, stored, counts, locales, defaultLocale })
      .rows.filter((row) => row.kind === 'question' && row.outcome === 'update')
      .map((row) => row.externalId)
  );
  const items: Array<AnswersFitItem> = [];
  const mergeOptions = { defaultLocale, plannerKeys: QUESTION_PLANNER_KEYS };
  for (const entry of patch.questions) {
    const { item } = entry;
    const before = storedQuestions.get(item.external_id);
    if (!before || !updates.has(item.external_id)) continue;
    const count = counts[item.external_id];
    if (!hasOrMayHaveAnswers(count ? count.candidates + count.organizations : null)) continue;
    const { merged } = mergeItem(QUESTION_COLLECTION, before, entry, mergeOptions);
    const fitItem = answerFitChange(before, merged);
    if (fitItem) items.push(fitItem);
  }
  return items;
}

/**
 * The fits-check item of a question whose type, choices or selection bounds change: only the values that change, a removed one as null.
 * @param before - The stored question.
 * @param after - The question after the import.
 * @returns The item, or null when none of them changes.
 */
export function answerFitChange(
  before: InterchangeQuestion,
  after: { type?: string; choices?: unknown; custom_data?: Record<string, unknown> }
): AnswersFitItem | null {
  const type = after.type ?? before.type;
  const typeChanges = type !== before.type;
  const choicesChange = !isEqualJson(after.choices ?? null, before.choices ?? null);
  const boundKeys = Object.hasOwn(TYPE_SETTING_KEYS, type)
    ? TYPE_SETTING_KEYS[type as QuestionType].filter((key) => key === 'minSelections' || key === 'maxSelections')
    : [];
  const boundsChange = boundKeys.some(
    (key) => !isEqualJson(after.custom_data?.[key] ?? null, before.custom_data?.[key] ?? null)
  );
  if (!typeChanges && !choicesChange && !boundsChange) return null;
  return {
    external_id: before.external_id,
    ...(typeChanges ? { type } : {}),
    ...(choicesChange ? { choices: after.choices ?? null } : {}),
    ...(boundsChange ? { custom_data: after.custom_data ?? null } : {})
  };
}
