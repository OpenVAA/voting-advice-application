import { entriesOf } from '@openvaa/app-shared';
import type { AnyImportPatch, QuestionImportPatch } from '@openvaa/app-shared';
import type { PlanImportInput } from '#lib/admin/collections/import/importDescription.type.ts';
import type { CheckedReply, ImportStoredRows } from '#lib/admin/collections/import/importPlan.type.ts';
import type {
  ImportStoredSnapshot,
  PlanQuestionImportInput,
  QuestionImportContext
} from '#lib/admin/questions/import/importPlan.type.ts';

/**
 * The stored rows of an import with categories and questions, of them alone or of a whole project, as the question import's planner reads them.
 */

/**
 * The input of the question import's planner and rules.
 * @param input - What the plan is made of. Its patch and stored rows may hold other collections besides.
 * @param context - What the import reads besides the stored items.
 */
export function questionPlanInput(
  { patch, checked: { stored }, locales, defaultLocale }: PlanImportInput<Pick<CheckedReply, 'stored'>>,
  context: QuestionImportContext
): PlanQuestionImportInput {
  return {
    patch: patch as QuestionImportPatch,
    stored: questionSnapshot(stored, context, patch),
    counts: context.counts,
    answersFit: context.answersFit,
    locales,
    defaultLocale
  };
}

/**
 * The stored categories and questions. An election or a constituency that the file brings has no id yet, and is known by its external id.
 * @param stored - The stored rows.
 * @param context - The rest of the snapshot.
 * @param patch - The import's patch.
 */
export function questionSnapshot(
  { items, unservedLocales }: Pick<ImportStoredRows, 'items' | 'unservedLocales'>,
  { categories, editorRows, scope }: QuestionImportContext,
  patch: AnyImportPatch
): ImportStoredSnapshot {
  function withFile(name: 'elections' | 'constituencies'): Record<string, string> {
    const ids = entriesOf(patch, name).map(({ item }) => item.external_id);
    return { ...Object.fromEntries(ids.map((id) => [id, id])), ...scope[name] };
  }
  return {
    categories: items.question_categories.map((entry, index) => ({ ...entry, ...categories[index] })),
    questions: items.questions.map(({ item }, index) => ({ item, editorRow: editorRows[index] })),
    scope: { elections: withFile('elections'), constituencies: withFile('constituencies') },
    ...(unservedLocales ? { unservedLocales: [...unservedLocales] } : {})
  } as ImportStoredSnapshot;
}
