import { orderKeyBetween, parsePathColumn } from '@openvaa/app-shared';
import { locateIssue } from '#lib/admin/collections/import/planRows.ts';
import { closestExternalId } from '#lib/admin/questions/import/closestExternalId.ts';
import { categoryTypeOf, toEditorRow } from '#lib/admin/questions/import/toEditorRow.ts';
import { rowToFormModel } from '#lib/admin/questions/questionForm.ts';
import { addedReasons, categoryReadiness, questionReadiness } from '#lib/admin/questions/readiness.ts';
import {
  hasOrMayHaveAnswers,
  needsConfirmation,
  semanticDiff,
  wordingChanges
} from '#lib/admin/questions/semanticDiff.ts';
import type { AdminQuestionRow, InterchangeCategory, InterchangeQuestion } from '@openvaa/app-shared';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { PlanningRow } from '#lib/admin/collections/import/planRows.ts';
import type { PlanQuestionImportInput, QuestionConfirmation } from '#lib/admin/questions/import/importPlan.type.ts';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type { CategoryType } from '#lib/admin/questions/semanticDiff.ts';

/**
 * The question import's own rules: a row's status, its order key, the categories the import creates, the confirmation it needs and the server's verdicts on it. Each step writes into the planner's working rows and reads nothing but them and the planner's input.
 */

/** The category type a category without one gets in the database. */
const DEFAULT_CATEGORY_TYPE: CategoryType = 'opinion';

/**
 * The server's verdict: a question whose stored answers would not fit it after the import is the error `refused_answers`.
 * @param rows - The planning rows.
 * @param input - The planner's input, with `answersFit`.
 */
export function serverVerdicts(rows: ReadonlyArray<PlanningRow>, input: PlanQuestionImportInput): void {
  for (const planned of rows) {
    const { kind, externalId } = planned.row;
    if (kind === 'question' && input.answersFit?.[externalId] === false)
      planned.row.issues.push(locateIssue({ code: 'refused_answers', path: [] }, planned, { fromFile: true }));
  }
}

/**
 * The categories the import creates because a question names one the project and the file lack: one draft row per id, in the order the questions first name them, each with only its external id and status until the order keys are assigned. Each naming question gets the notice `autoCategory` with the closest stored external id, or `autoCategoryNoMatch`.
 * @param rows - The planning rows of the file.
 * @param input - The planner's input.
 * @returns The rows of the created categories.
 */
export function autoCategories(rows: ReadonlyArray<PlanningRow>, input: PlanQuestionImportInput): Array<PlanningRow> {
  const known = new Set([
    ...input.stored.categories.map(({ item }) => item.external_id),
    ...rows.filter(({ collection }) => collection === 'question_categories').map(({ row }) => row.externalId)
  ]);
  const storedIds = input.stored.categories.map(({ item }) => item.external_id);
  const created = new Map<string, PlanningRow>();
  for (const planned of rows) {
    const category = planned.merged.category;
    if (planned.collection !== 'questions' || planned.row.issues.length > 0 || typeof category !== 'string') continue;
    if (known.has(category)) continue;
    const closest = closestExternalId(category, storedIds);
    planned.row.notices.push(
      closest === undefined
        ? { code: 'autoCategoryNoMatch', params: { category } }
        : { code: 'autoCategory', params: { category, closest } }
    );
    if (!created.has(category))
      created.set(category, {
        collection: 'question_categories',
        patchItem: {},
        paths: [],
        merged: { external_id: category, draft: true },
        cleared: [],
        row: {
          kind: 'autoCategory',
          externalId: category,
          outcome: 'create',
          changes: [],
          issues: [],
          notices: [],
          names: {}
        }
      });
  }
  return [...created.values()];
}

/**
 * The status of every row.
 *
 * - An update keeps its stored status; a `draft` cell that differs is the notice `draftIgnored`.
 * - A new question or category is a draft unless its cell says `false` (the notice `newDraftDefault` when the cell is empty). `false` publishes it only when it passes the readiness checks of publishing, a category's over the questions in it after the import; otherwise the row is the error `not_ready` with the reasons, never a draft instead. A published new question gets `newPublished`, saying whether voters see it at once or once its category is published; a published new category `categoryPublishes` with the number of questions it makes public.
 * - A clear that leaves a published stored row not ready in that locale is the error `clear_required` there. Whatever else a published stored row would lack that it does not lack now is the error `published_incomplete`, as the database refuses it.
 * @param rows - The planning rows, auto-created categories included.
 * @param input - The planner's input.
 */
export function applyStatus(rows: ReadonlyArray<PlanningRow>, input: PlanQuestionImportInput): void {
  const { locales } = input;
  const questions = rows.filter(({ collection }) => collection === 'questions');
  const categories = rows.filter(
    ({ collection, row }) => collection === 'question_categories' && row.kind !== 'autoCategory'
  );

  for (const planned of rows) {
    if (!planned.stored || planned.row.kind === 'autoCategory') continue;
    const storedDraft = planned.stored.item.draft === true;
    planned.merged.draft = storedDraft;
    const given = planned.patchItem.draft;
    if (typeof given === 'boolean' && given !== storedDraft)
      planned.row.notices.push({
        code: 'draftIgnored',
        params: { kind: planned.row.kind, status: storedDraft ? 'draft' : 'published' }
      });
    if (!storedDraft) publishedLacks(planned, locales);
  }

  for (const planned of questions) {
    if (planned.stored || planned.row.issues.length > 0) continue;
    publishOrDraft(planned, () => questionReadiness(readinessItem(planned.merged), locales));
  }

  const afterImport = questionsAfterImport(rows, input);
  for (const planned of categories) {
    if (planned.stored || planned.row.issues.length > 0) continue;
    const inCategory = afterImport.filter(({ category }) => category === planned.row.externalId);
    const published = publishOrDraft(planned, () =>
      categoryReadiness(
        readinessItem(planned.merged),
        inCategory.map(({ row }) => row),
        locales
      )
    );
    if (published)
      planned.row.notices.push({
        code: 'categoryPublishes',
        params: { count: inCategory.filter(({ row }) => !row.draft).length }
      });
  }

  const publishedCategories = new Set([
    ...input.stored.categories.filter(({ draft }) => !draft).map(({ item }) => item.external_id),
    ...categories
      .filter(({ merged, row }) => !row.issues.length && merged.draft === false)
      .map(({ row }) => row.externalId)
  ]);
  for (const planned of questions) {
    if (planned.stored || planned.row.issues.length > 0 || planned.merged.draft !== false) continue;
    const category = String(planned.merged.category);
    planned.row.notices.push({
      code: 'newPublished',
      params: publishedCategories.has(category) ? { whenClause: 'now' } : { whenClause: 'category', category }
    });
  }
}

/** Decide a new row's status from its cell; answers whether it is published. */
function publishOrDraft(planned: PlanningRow, readiness: () => Array<ReadinessReason>): boolean {
  const given = planned.patchItem.draft;
  if (given === false) {
    const reasons = readiness();
    if (reasons.length === 0) {
      planned.merged.draft = false;
      return true;
    }
    planned.row.issues.push(
      locateIssue({ code: 'not_ready', path: ['draft'], params: { reasons } }, planned, { fromFile: true })
    );
    return false;
  }
  planned.merged.draft = true;
  if (given === undefined) planned.row.notices.push({ code: 'newDraftDefault', params: {} });
  return false;
}

/** What a published row may not lose: a `clear_required` issue for each clear that leaves it not ready in the cleared locale, and one `published_incomplete` for the reasons the import adds that no clear explains. A category is judged by its own texts alone. */
function publishedLacks(planned: PlanningRow, locales: ReadonlyArray<string>): void {
  function readiness(from: ImportItem): Array<ReadinessReason> {
    const item = readinessItem(from);
    return planned.collection === 'questions' ? questionReadiness(item, locales) : categoryReadiness(item, [], locales);
  }
  const { issues } = planned.row;
  const valid = issues.length === 0;
  const reasons = readiness(planned.merged);
  const missing = new Set(reasons.flatMap(lackedTexts));
  const explained = new Set<string>();
  for (const entry of planned.cleared) {
    const label = choiceLabelOf(entry);
    const key = label ? `choices.${label.locale}` : entry;
    if (!missing.has(key)) continue;
    explained.add(key);
    const column = planned.row.source?.columns[entry] ?? planned.paths.find(({ column }) => column === entry)?.column;
    const path = label ? ['choices', label.choiceId, 'label', label.locale] : entry.split('.');
    issues.push(
      locateIssue({ code: 'clear_required', path, ...(column ? { column } : {}) }, planned, { fromFile: true })
    );
  }
  if (!valid) return;
  const unexplained = addedReasons(readiness(planned.stored!.item), reasons).flatMap(
    (reason): Array<ReadinessReason> => {
      if (!('locales' in reason)) return [reason];
      const left = reason.locales.filter((locale) => !explained.has(lackedText(reason, locale)));
      return left.length > 0 ? [{ ...reason, locales: left }] : [];
    }
  );
  if (unexplained.length > 0)
    issues.push(
      locateIssue({ code: 'published_incomplete', path: [], params: { reasons: unexplained } }, planned, {
        fromFile: true
      })
    );
}

/** The texts a reason says are missing, as {@link lackedText} names each. */
function lackedTexts(reason: ReadinessReason): Array<string> {
  return 'locales' in reason ? reason.locales.map((locale) => lackedText(reason, locale)) : [];
}

/** A missing text as the entry that clears it, `<field>.<locale>`; `choices.<locale>` for any choice's label. */
function lackedText(reason: Extract<ReadinessReason, { locales: Array<string> }>, locale: string): string {
  switch (reason.code) {
    case 'nameMissing':
      return `name.${locale}`;
    case 'fieldMissing':
      return `${reason.field}.${locale}`;
    case 'choiceLabelsMissing':
      return `choices.${locale}`;
  }
}

/** The choice id and locale of a choice label entry, `choices.<id>.label.<locale>`. */
function choiceLabelOf(entry: string): { choiceId: string; locale: string } | undefined {
  const parsed = parsePathColumn(entry, ['choices']);
  return parsed?.choiceId !== undefined && parsed.key === 'label'
    ? { choiceId: parsed.choiceId, locale: parsed.locale }
    : undefined;
}

/** A question after the import: its category and the fields the readiness checks read, its id being its external id. */
type QuestionAfterImport = { category: string; row: AdminQuestionRow };

/** Every question after the import, stored ones the file does not name included; rows with errors are left out. */
function questionsAfterImport(
  rows: ReadonlyArray<PlanningRow>,
  input: PlanQuestionImportInput
): Array<QuestionAfterImport> {
  const named = new Set(rows.filter(({ collection }) => collection === 'questions').map(({ row }) => row.externalId));
  const items: Array<ImportItem> = [
    ...input.stored.questions.filter(({ item }) => !named.has(item.external_id)).map(({ item }) => item),
    ...rows
      .filter(({ collection, row }) => collection === 'questions' && row.issues.length === 0)
      .map(({ merged }) => merged)
  ];
  return items.map((item) => ({
    category: String(item.category),
    row: {
      ...readinessItem(item),
      id: String(item.external_id),
      draft: item.draft === true
    } as AdminQuestionRow
  }));
}

/** The fields the readiness checks read, from an interchange item. */
function readinessItem(item: ImportItem): Pick<AdminQuestionRow, 'name' | 'short_name' | 'info' | 'type' | 'choices'> {
  return {
    name: (item.name as AdminQuestionRow['name']) ?? null,
    short_name: (item.short_name as AdminQuestionRow['short_name']) ?? null,
    info: (item.info as AdminQuestionRow['info']) ?? null,
    type: item.type as AdminQuestionRow['type'],
    choices: (item.choices as AdminQuestionRow['choices']) ?? null
  };
}

/**
 * The order keys of new rows. A given `sort_order` is written as given, and an update without one keeps its key. A new category without one goes after the last category, a new question without one last in its category, several in file order, through `orderKeyBetween` over the keys after the import; with the notice `sortOrderAppendedCategory` or `sortOrderAppended`. Auto-created categories come after the file's. When no key fits after the last one, the row is the error `invalid_number` at `sort_order`.
 * @param rows - The planning rows, auto-created categories included.
 * @param input - The planner's input.
 */
export function assignOrderKeys(rows: ReadonlyArray<PlanningRow>, input: PlanQuestionImportInput): void {
  const categoryRows = rows.filter(({ collection }) => collection === 'question_categories');
  const questionRows = rows.filter(({ collection }) => collection === 'questions');
  const namedCategories = new Set(categoryRows.map(({ row }) => row.externalId));
  const namedQuestions = new Set(questionRows.map(({ row }) => row.externalId));

  let lastCategory = maxKey([
    ...input.stored.categories
      .filter(({ item }) => !namedCategories.has(item.external_id))
      .map(({ item }) => item.sort_order),
    ...categoryRows.map(({ merged }) => merged.sort_order)
  ]);
  const appendedCategories = [
    ...categoryRows.filter(({ row }) => row.kind !== 'autoCategory'),
    ...categoryRows.filter(({ row }) => row.kind === 'autoCategory')
  ];
  for (const planned of appendedCategories) {
    if (planned.stored || planned.row.issues.length > 0 || typeof planned.merged.sort_order === 'number') continue;
    const key = orderKeyBetween(lastCategory);
    if (key === undefined) {
      planned.row.issues.push(
        locateIssue({ code: 'invalid_number', path: ['sort_order'] }, planned, { fromFile: true })
      );
      continue;
    }
    planned.merged.sort_order = lastCategory = key;
    if (planned.row.kind !== 'autoCategory')
      planned.row.notices.push({ code: 'sortOrderAppendedCategory', params: {} });
  }

  const lastInCategory = new Map<string, number | undefined>();
  const keyed: Array<[unknown, unknown]> = [
    ...input.stored.questions
      .filter(({ item }) => !namedQuestions.has(item.external_id))
      .map(({ item }) => [item.category, item.sort_order] as [unknown, unknown]),
    ...questionRows.map(({ merged }) => [merged.category, merged.sort_order] as [unknown, unknown])
  ];
  for (const [category, key] of keyed)
    lastInCategory.set(String(category), maxKey([lastInCategory.get(String(category)), key]));
  for (const planned of questionRows) {
    if (planned.stored || planned.row.issues.length > 0 || typeof planned.merged.sort_order === 'number') continue;
    const category = String(planned.merged.category);
    const key = orderKeyBetween(lastInCategory.get(category));
    if (key === undefined) {
      planned.row.issues.push(
        locateIssue({ code: 'invalid_number', path: ['sort_order'] }, planned, { fromFile: true })
      );
      continue;
    }
    planned.merged.sort_order = key;
    lastInCategory.set(category, key);
    planned.row.notices.push({ code: 'sortOrderAppended', params: { category } });
  }
}

/** The largest finite number of a list, or `undefined` when it has none. */
function maxKey(keys: ReadonlyArray<unknown>): number | undefined {
  const numbers = keys.filter((key): key is number => typeof key === 'number' && Number.isFinite(key));
  return numbers.length > 0 ? Math.max(...numbers) : undefined;
}

/**
 * The confirmation an update of an answered question needs: the editor's semantic diff between the stored row and the merged question, the texts it rewords, filled-in translations not counting, and the answer counts. A question whose answers could not be counted asks too. Only an update asks.
 *
 * A category whose type changes asks as well when one of its stored questions has answers, whether or not the file names that question.
 * @param rows - The planning rows.
 * @param input - The planner's input, with the counts.
 */
export function semanticConfirmation(rows: ReadonlyArray<PlanningRow>, input: PlanQuestionImportInput): void {
  const { stored, locales } = input;
  const fileCategories = rows
    .filter(({ collection, row }) => collection === 'question_categories' && row.kind === 'category')
    .map(({ merged }) => merged as { external_id: string; category_type?: CategoryType });
  const editorRows = new Map(stored.questions.map(({ item, editorRow }) => [item.external_id, editorRow]));
  for (const planned of rows) {
    if (planned.collection === 'question_categories') categoryTypeConfirmation(planned, input);
    const storedEditorRow = editorRows.get(planned.row.externalId);
    if (planned.collection !== 'questions' || planned.row.outcome !== 'update' || !storedEditorRow) continue;
    const merged = planned.merged as InterchangeQuestion;
    const storedCategory = stored.categories.find(({ id }) => id === storedEditorRow.category_id);
    const model = rowToFormModel(toEditorRow(merged, storedEditorRow, stored), { locales });
    const changes = semanticDiff({
      stored: storedEditorRow,
      storedCategoryType: storedCategory?.item.category_type ?? DEFAULT_CATEGORY_TYPE,
      model,
      targetCategoryType: categoryTypeOf(merged.category, stored, fileCategories) ?? DEFAULT_CATEGORY_TYPE,
      locales
    });
    const counts = Object.hasOwn(input.counts, planned.row.externalId) ? input.counts[planned.row.externalId] : null;
    const wording = wordingChanges(storedEditorRow, model, locales);
    if (!needsConfirmation({ changes, wording }, counts ? counts.candidates + counts.organizations : null)) continue;
    planned.row.confirm = { changes, wording, counts } satisfies QuestionConfirmation;
    planned.meaningChanged = changes.length > 0;
  }
}

/** The confirmation an update of a category's type needs, with the answers of its stored questions together. The database checks the category before the questions are written, so a question the file moves away counts too. */
function categoryTypeConfirmation(planned: PlanningRow, { stored, counts }: PlanQuestionImportInput): void {
  const category = stored.categories.find(({ item }) => item.external_id === planned.row.externalId);
  if (planned.row.outcome !== 'update' || !category) return;
  const from = category.item.category_type ?? DEFAULT_CATEGORY_TYPE;
  const to = (planned.merged as InterchangeCategory).category_type ?? DEFAULT_CATEGORY_TYPE;
  if (from === to) return;
  const answers = stored.questions
    .filter(({ editorRow }) => editorRow.category_id === category.id)
    .map(({ item }) => (Object.hasOwn(counts, item.external_id) ? counts[item.external_id] : null));
  const total = answers.reduce(
    (sum, count) =>
      sum &&
      count && {
        candidates: sum.candidates + count.candidates,
        organizations: sum.organizations + count.organizations
      },
    { candidates: 0, organizations: 0 }
  );
  if (!hasOrMayHaveAnswers(total && total.candidates + total.organizations)) return;
  planned.row.confirm = {
    changes: [{ code: 'categoryType', from, to }],
    wording: [],
    counts: total
  } satisfies QuestionConfirmation;
  planned.meaningChanged = true;
}
