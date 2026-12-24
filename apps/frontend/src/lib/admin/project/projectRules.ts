import { ENTITY_FORMAT, QUESTION_FORMAT } from '@openvaa/app-shared';
import { importElections, importQuestions } from '#lib/admin/entities/import/entityImportContext.ts';
import { ENTITY_PLANNER_KEYS, entityRules } from '#lib/admin/entities/import/entityRules.ts';
import { QUESTION_PLANNER_KEYS, questionRules } from '#lib/admin/questions/import/planQuestionImport.ts';
import { STRUCTURE_LINK_KEYS } from '#lib/admin/structure/structure.ts';
import type { AdminQuestionEditorRow, AnyImportPatch, QuestionImportPatch } from '@openvaa/app-shared';
import type { PlanImportInput } from '#lib/admin/collections/import/importDescription.type.ts';
import type { CheckedReply, ImportStoredRows } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { ImportRules } from '#lib/admin/collections/import/planImport.ts';
import type { PlanningRow } from '#lib/admin/collections/import/planRows.ts';
import type { EntityImportContext } from '#lib/admin/entities/import/entityImportContext.ts';
import type { ImportStoredSnapshot, PlanQuestionImportInput } from '#lib/admin/questions/import/importPlan.type.ts';

/**
 * The rules of an import of a whole project: each collection keeps the rules of its own import, and those of the questions and the entities also know the rows that the same file brings.
 */

/** What the rules read besides the rows. */
export type ProjectImportContext = {
  entities: EntityImportContext;
  /** What the question rules read of the stored categories and questions besides their items, in the items' order. */
  questions: Pick<PlanQuestionImportInput, 'counts' | 'answersFit'> &
    Pick<ImportStoredSnapshot, 'scope'> & {
      categories: ReadonlyArray<{ id: string; draft: boolean }>;
      editorRows: ReadonlyArray<AdminQuestionEditorRow>;
    };
};

const QUESTION_COLLECTIONS = Object.keys(QUESTION_FORMAT.collections);
const ENTITY_COLLECTIONS = Object.keys(ENTITY_FORMAT.collections);

/** The rows after the import that a later collection's rules read. */
const READ_AHEAD = ['elections', 'constituency_groups', ...QUESTION_COLLECTIONS];

/**
 * The rules, for one plan.
 * @param input - What the plan is made of.
 */
export function projectRules({
  patch,
  checked: { stored },
  locales,
  defaultLocale
}: PlanImportInput<Pick<CheckedReply, 'stored'>>): ImportRules {
  const context = stored.context as ProjectImportContext;
  const own = questionRules({
    patch: patch as unknown as QuestionImportPatch,
    stored: questionSnapshot(stored.items, context.questions, patch),
    counts: context.questions.counts,
    answersFit: context.questions.answersFit,
    locales,
    defaultLocale
  });
  const after = new Map(
    READ_AHEAD.map((name) => [name, new Map(stored.items[name].map(({ item }) => [item.external_id, item]))])
  );
  // The collections are planned in the format's order, the entities last, so every row they name is known by then.
  let entityContext: EntityImportContext | undefined;
  const entities = entityRules({
    context: () => (entityContext ??= { ...context.entities, ...contextAfter(after) }),
    locales,
    defaultLocale
  });

  return {
    plannerKeys: (name) =>
      isQuestions(name) ? QUESTION_PLANNER_KEYS : ENTITY_COLLECTIONS.includes(name) ? ENTITY_PLANNER_KEYS : [],
    linkKeys: (name) => (isQuestions(name) ? [] : STRUCTURE_LINK_KEYS),
    decidingKey: own.decidingKey,
    resolves: own.resolves,
    adjust: (planned) => {
      const { collection, merged, patchItem, stored: before } = planned;
      if (isQuestions(collection)) own.adjust(planned);
      else if (ENTITY_COLLECTIONS.includes(collection)) entities.adjust(planned);
      const draft = isQuestions(collection) && !before ? { draft: patchItem.draft !== false } : {};
      after.get(collection)?.set(merged.external_id, { ...merged, ...draft });
    },
    itemIssues: own.itemIssues,
    complete: (rows) => {
      const completed = own.complete(rows.filter(isQuestionRow));
      return [...completed.filter(({ row }) => row.kind === 'autoCategory'), ...rows];
    },
    confirm: (rows) => own.confirm(rows.filter(isQuestionRow)),
    fileNotices: entities.fileNotices,
    commitItem: (planned, item) =>
      ENTITY_COLLECTIONS.includes(planned.collection) ? entities.commitItem(planned, item) : item,
    versions: (planned) => (ENTITY_COLLECTIONS.includes(planned.collection) ? entities.versions(planned) : [])
  };
}

/**
 * The stored categories and questions as the question import reads them. An election or a constituency that the file brings has no id yet, and is known by its external id.
 * @param items - The stored rows of the project's collections.
 * @param context - The rest of the snapshot.
 * @param patch - The project's patch.
 */
export function questionSnapshot(
  items: ImportStoredRows['items'],
  { categories, editorRows, scope }: ProjectImportContext['questions'],
  patch: AnyImportPatch
): ImportStoredSnapshot {
  function withFile(name: 'elections' | 'constituencies'): Record<string, string> {
    const entries = (patch as unknown as Record<string, ReadonlyArray<{ item: { external_id: string } }>>)[name];
    return { ...Object.fromEntries(entries.map(({ item }) => [item.external_id, item.external_id])), ...scope[name] };
  }
  return {
    categories: items.question_categories.map(({ item, updated_at }, index) => ({
      item,
      updated_at,
      ...categories[index]
    })),
    questions: items.questions.map(({ item }, index) => ({ item, editorRow: editorRows[index] })),
    scope: { elections: withFile('elections'), constituencies: withFile('constituencies') }
  } as ImportStoredSnapshot;
}

/** The elections and questions as they are after the import. A question's category that no row describes is one the import creates, as a draft. */
function contextAfter(
  after: ReadonlyMap<string, ReadonlyMap<unknown, ImportItem>>
): Pick<EntityImportContext, 'elections' | 'questions'> {
  function rowsOf(name: string): Array<ImportItem> {
    return [...after.get(name)!.values()];
  }
  const categories = after.get('question_categories')!;
  return {
    elections: importElections(rowsOf('elections'), rowsOf('constituency_groups')),
    questions: importQuestions(
      rowsOf('question_categories'),
      rowsOf('questions').map((question) =>
        categories.has(question.category) ? question : { ...question, draft: true }
      )
    )
  };
}

function isQuestions(collection: string): boolean {
  return QUESTION_COLLECTIONS.includes(collection);
}

function isQuestionRow({ collection }: PlanningRow): boolean {
  return isQuestions(collection);
}
