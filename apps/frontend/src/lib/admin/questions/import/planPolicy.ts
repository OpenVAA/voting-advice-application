import { keyBetween, QUESTION_INTERCHANGE_CLEAR_TOKEN } from '@openvaa/app-shared';
import { closestExternalId } from '#lib/admin/questions/import/closestExternalId.ts';
import { categoryTypeOf, toEditorRow } from '#lib/admin/questions/import/toEditorRow.ts';
import { rowToFormModel } from '#lib/admin/questions/questionForm.ts';
import { categoryReadiness, questionReadiness } from '#lib/admin/questions/readiness.ts';
import { needsConfirmation, semanticDiff } from '#lib/admin/questions/semanticDiff.ts';
import type {
  AdminQuestionEditorRow,
  AdminQuestionRow,
  ImportPathValue,
  ImportSource,
  InterchangeQuestion
} from '@openvaa/app-shared';
import type {
  ImportIssue,
  ImportNotice,
  ImportPlanRow,
  PlanQuestionImportInput
} from '#lib/admin/questions/import/importPlan.type.ts';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type { CategoryType } from '#lib/admin/questions/semanticDiff.ts';

/**
 * The import's policy: the rules that decide, after the merge and the schema run, a row's status, its order key, the categories the import creates, its notices, the acknowledgement it needs and the server's verdicts on it. The planner calls each step in a fixed order on its working rows; each step writes into those rows and reads nothing but them and the planner's input.
 */

/** A document collection, as an issue path names it. */
export type PlanCollection = 'question_categories' | 'questions';

/** An item of either kind, read key by key. */
type Item = Record<string, unknown>;

/**
 * A row while it is planned.
 * - `row`: the plan row being built.
 * - `collection`: the collection its issue paths name.
 * - `patchItem`, `paths`: what the file gave; empty for an auto-created category.
 * - `storedItem`: the stored item in its interchange form, absent for a create.
 * - `storedRow`: a stored question's editor row.
 * - `merged`: the item after the merge, which the policy completes with the status and order key of a create.
 * - `cleared`: the values the clear token removed.
 */
export type PlanningRow = {
  row: ImportPlanRow;
  collection: PlanCollection;
  patchItem: Item;
  paths: ReadonlyArray<ImportPathValue>;
  storedItem?: Item;
  storedRow?: AdminQuestionEditorRow;
  merged: Item;
  cleared: ReadonlyArray<string>;
};

/** An issue with its path relative to the item. */
export type ItemIssue = {
  code: ImportIssue['code'];
  path: ReadonlyArray<string | number>;
  column?: string;
  params?: object;
};

/** The category type a category without one gets in the database. */
const DEFAULT_CATEGORY_TYPE: CategoryType = 'opinion';

/** The values the clear token can remove, so an empty cell over one of them is worth a notice. */
const CLEARABLE_KEYS: ReadonlyArray<string> = [
  'short_name',
  'info',
  'color',
  'subtype',
  'elections',
  'constituencies',
  'election_rounds',
  'entity_type',
  'allow_open',
  'required'
];

/** A localized cell, `<field>.<locale>`. */
const LOCALIZED_ENTRY = /^(name|short_name|info)\.([^.]+)$/;

/** A choice label cell, `choices.<id>.label.<locale>`. */
const CHOICE_LABEL_ENTRY = /^choices\.(.+)\.label\.([^.]+)$/;

/** An external id of digits only. */
const DIGITS = /^\d+$/;

/**
 * Locate an issue in the file. A value the file gave carries its JSON path and, in a table, its row and column; a value that comes from the stored row carries the item's path and row alone, or the `type` column when the file changed the type, which is then what made the stored value invalid.
 * @param issue - The issue, its path relative to the item.
 * @param planned - The row it concerns.
 * @param fromFile - Whether the value is known to come from the file; otherwise it is when the row is a create or the file gave its key.
 * @returns The located issue.
 */
export function locateIssue(issue: ItemIssue, planned: PlanningRow, fromFile = false): ImportIssue {
  const { source } = planned.row;
  const { patchItem, paths } = planned;
  const base: Array<string | number> = source ? [planned.collection, source.position] : [planned.collection];
  const row = source?.row === undefined ? {} : { row: source.row };
  const params = issue.params ? { params: issue.params } : {};
  const column = issue.column ?? (source ? columnOf(issue.path, source, paths) : undefined);
  const key = issue.path[0];
  const given =
    fromFile ||
    !planned.storedItem ||
    column !== undefined ||
    (typeof key === 'string' && (Object.hasOwn(patchItem, key) || paths.some(({ root }) => root === key)));
  if (given)
    return {
      code: issue.code,
      path: [...base, ...issue.path],
      ...row,
      ...(column === undefined ? {} : { column }),
      ...params
    } as ImportIssue;
  if (Object.hasOwn(patchItem, 'type'))
    return {
      code: issue.code,
      path: [...base, 'type'],
      ...row,
      ...(source?.columns.type === undefined ? {} : { column: source.columns.type }),
      ...params
    } as ImportIssue;
  return { code: issue.code, path: base, ...row, ...params } as ImportIssue;
}

/**
 * The server's verdicts (D-19, D-08): a question whose stored answers would not fit it after the import is the error `refused_answers`; a row the database would refuse is `refused_invalid`, or `refused_category` with the category it names.
 * @param rows - The planning rows.
 * @param input - The planner's input, with `answersFit` and `refusals`.
 */
export function serverVerdicts(rows: ReadonlyArray<PlanningRow>, input: PlanQuestionImportInput): void {
  for (const planned of rows) {
    const { kind, externalId } = planned.row;
    if (kind === 'question' && input.answersFit?.[externalId] === false)
      planned.row.issues.push(locateIssue({ code: 'refused_answers', path: [] }, planned, true));
    const refusal = input.refusals?.[`${kind === 'question' ? 'question' : 'category'}:${externalId}`];
    if (refusal)
      planned.row.issues.push(
        locateIssue(
          {
            code: refusal,
            path: [],
            ...(refusal === 'refused_category' ? { params: { category: planned.merged.category } } : {})
          },
          planned,
          true
        )
      );
  }
}

/**
 * The categories the import creates because a question names one the project and the file lack (IO-05, D-11): one draft row per id, in the order the questions first name them, each with only its external id and status until the order keys are assigned. Each naming question gets the notice `autoCategory` with the closest stored external id, or `autoCategoryNoMatch`.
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
 * The status of every row (D-01, D-02, D-03, D-05).
 *
 * - An update keeps its stored status; a `draft` cell that differs is the notice `draftIgnored`.
 * - A new question or category is a draft unless its cell says `false` (the notice `newDraftDefault` when the cell is empty). `false` publishes it only when it passes the readiness checks of publishing, a category's over the questions in it after the import; otherwise the row is the error `not_ready` with the reasons, never a draft instead. A published new question gets `newPublished`, saying whether voters see it at once or once its category is published; a published new category `categoryPublishes` with the number of questions it makes public.
 * - A clear that leaves a published stored row not ready in that locale is the error `clear_required` there.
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
    if (!planned.storedItem || planned.row.kind === 'autoCategory') continue;
    const storedDraft = planned.storedItem.draft === true;
    planned.merged.draft = storedDraft;
    const given = planned.patchItem.draft;
    if (typeof given === 'boolean' && given !== storedDraft)
      planned.row.notices.push({
        code: 'draftIgnored',
        params: { kind: planned.row.kind, status: storedDraft ? 'draft' : 'published' }
      });
    if (!storedDraft) clearsLeavingUnready(planned, locales);
  }

  for (const planned of questions) {
    if (planned.storedItem || planned.row.issues.length > 0) continue;
    publishOrDraft(planned, () => questionReadiness(readinessItem(planned.merged), locales));
  }

  const afterImport = questionsAfterImport(rows, input);
  for (const planned of categories) {
    if (planned.storedItem || planned.row.issues.length > 0) continue;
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
    if (planned.storedItem || planned.row.issues.length > 0 || planned.merged.draft !== false) continue;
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
    planned.row.issues.push(locateIssue({ code: 'not_ready', path: ['draft'], params: { reasons } }, planned, true));
    return false;
  }
  planned.merged.draft = true;
  if (given === undefined) planned.row.notices.push({ code: 'newDraftDefault', params: {} });
  return false;
}

/** The clear_required issues of a published row whose clears leave it not ready in the cleared locales. */
function clearsLeavingUnready(planned: PlanningRow, locales: ReadonlyArray<string>): void {
  if (planned.cleared.length === 0) return;
  const item = readinessItem(planned.merged);
  const reasons =
    planned.collection === 'questions' ? questionReadiness(item, locales) : categoryReadiness(item, [], locales);
  const missing = new Set<string>();
  for (const reason of reasons) {
    if (reason.code === 'nameMissing') reason.locales.forEach((locale) => missing.add(`name.${locale}`));
    if (reason.code === 'fieldMissing') reason.locales.forEach((locale) => missing.add(`${reason.field}.${locale}`));
    if (reason.code === 'choiceLabelsMissing') reason.locales.forEach((locale) => missing.add(`choices.${locale}`));
  }
  for (const entry of planned.cleared) {
    const label = CHOICE_LABEL_ENTRY.exec(entry);
    const key = label ? `choices.${label[2]}` : entry;
    if (!missing.has(key)) continue;
    const column = planned.row.source?.columns[entry] ?? planned.paths.find(({ column }) => column === entry)?.column;
    const path = label ? ['choices', label[1], 'label', label[2]] : entry.split('.');
    planned.row.issues.push(
      locateIssue({ code: 'clear_required', path, ...(column ? { column } : {}) }, planned, true)
    );
  }
}

/** A question after the import: its category and the fields the readiness checks read, its id being its external id. */
type QuestionAfterImport = { category: string; row: AdminQuestionRow };

/** Every question after the import, stored ones the file does not name included; rows with errors are left out. */
function questionsAfterImport(
  rows: ReadonlyArray<PlanningRow>,
  input: PlanQuestionImportInput
): Array<QuestionAfterImport> {
  const named = new Set(rows.filter(({ collection }) => collection === 'questions').map(({ row }) => row.externalId));
  const items: Array<Item> = [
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
function readinessItem(item: Item): Pick<AdminQuestionRow, 'name' | 'short_name' | 'info' | 'type' | 'choices'> {
  return {
    name: (item.name as AdminQuestionRow['name']) ?? null,
    short_name: (item.short_name as AdminQuestionRow['short_name']) ?? null,
    info: (item.info as AdminQuestionRow['info']) ?? null,
    type: item.type as AdminQuestionRow['type'],
    choices: (item.choices as AdminQuestionRow['choices']) ?? null
  };
}

/**
 * The order keys of new rows (D-04). A given `sort_order` is written as given, and an update without one keeps its key. A new category without one goes after the last category, a new question without one last in its category, several in file order, through `keyBetween` over the keys after the import; with the notice `sortOrderAppendedCategory` or `sortOrderAppended`. Auto-created categories come after the file's. When no key fits after the last one, the row is the error `invalid_number` at `sort_order`.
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
    if (planned.storedItem || planned.row.issues.length > 0 || typeof planned.merged.sort_order === 'number') continue;
    const key = keyBetween(lastCategory);
    if (key === undefined) {
      planned.row.issues.push(locateIssue({ code: 'invalid_number', path: ['sort_order'] }, planned, true));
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
    if (planned.storedItem || planned.row.issues.length > 0 || typeof planned.merged.sort_order === 'number') continue;
    const category = String(planned.merged.category);
    const key = keyBetween(lastInCategory.get(category));
    if (key === undefined) {
      planned.row.issues.push(locateIssue({ code: 'invalid_number', path: ['sort_order'] }, planned, true));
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
 * The notices of a row's cells (D-06): `emptyOverStored` for each empty cell over a non-empty stored value the clear token could remove, with the token, and `digitsId` for a new external id of digits only that a stored one equals apart from leading zeros.
 * @param rows - The planning rows.
 * @param input - The planner's input.
 */
export function rowNotices(rows: ReadonlyArray<PlanningRow>, input: PlanQuestionImportInput): void {
  const storedIds = {
    question_categories: input.stored.categories.map(({ item }) => item.external_id),
    questions: input.stored.questions.map(({ item }) => item.external_id)
  };
  for (const planned of rows) {
    const { source, externalId } = planned.row;
    if (planned.storedItem && source)
      for (const entry of source.empty) {
        const notice = emptyOverStored(entry, planned.storedItem, planned.paths, input.defaultLocale);
        if (notice) planned.row.notices.push(source.row === undefined ? notice : { ...notice, column: entry });
      }
    if (!planned.storedItem && DIGITS.test(externalId)) {
      const stored = storedIds[planned.collection].find(
        (id) => DIGITS.test(id) && id !== externalId && id.replace(/^0+/, '') === externalId.replace(/^0+/, '')
      );
      if (stored !== undefined) planned.row.notices.push({ code: 'digitsId', params: { id: externalId, stored } });
    }
  }
}

/** The `emptyOverStored` notice of one empty cell, or `undefined` when the stored value is empty or the token cannot clear it. */
function emptyOverStored(
  entry: string,
  stored: Item,
  paths: ReadonlyArray<ImportPathValue>,
  defaultLocale: string
): ImportNotice | undefined {
  const token = QUESTION_INTERCHANGE_CLEAR_TOKEN;
  if (paths.some(({ root }) => root === entry)) return undefined;
  const localized = LOCALIZED_ENTRY.exec(entry);
  if (localized) {
    const [, field, locale] = localized;
    return hasText((stored[field] as Item | undefined)?.[locale])
      ? { code: 'emptyOverStored', params: { field, locale, token } }
      : undefined;
  }
  const label = CHOICE_LABEL_ENTRY.exec(entry);
  if (label) {
    const [, id, locale] = label;
    const choices = Array.isArray(stored.choices) ? (stored.choices as Array<Item>) : [];
    const text = choices.find((choice) => String(choice.id) === id)?.label;
    const value = typeof text === 'string' ? (locale === defaultLocale ? text : undefined) : (text as Item)?.[locale];
    return hasText(value)
      ? { code: 'emptyOverStored', params: { field: `choices.${id}.label`, locale, token } }
      : undefined;
  }
  return CLEARABLE_KEYS.includes(entry) && !isEmpty(stored[entry])
    ? { code: 'emptyOverStored', params: { field: entry, token } }
    : undefined;
}

/**
 * The acknowledgement an update of an answered question needs (D-07): the editor's semantic diff between the stored row and the merged question, filled-in translations not counting, and the answer counts. A question whose answers could not be counted asks too. A row with an error never asks.
 * @param rows - The planning rows.
 * @param input - The planner's input, with the counts.
 */
export function semanticAcknowledgement(rows: ReadonlyArray<PlanningRow>, input: PlanQuestionImportInput): void {
  const { stored, locales, defaultLocale } = input;
  const fileCategories = rows
    .filter(({ collection, row }) => collection === 'question_categories' && row.kind === 'category')
    .map(({ merged }) => merged as { external_id: string; category_type?: CategoryType });
  for (const planned of rows) {
    const { storedRow } = planned;
    if (planned.collection !== 'questions' || !storedRow || planned.row.issues.length > 0) continue;
    const merged = planned.merged as InterchangeQuestion;
    const storedCategory = stored.categories.find(({ id }) => id === storedRow.category_id);
    const model = rowToFormModel(toEditorRow(merged, storedRow, stored), { locales, defaultLocale });
    const changes = semanticDiff({
      stored: storedRow,
      storedCategoryType: storedCategory?.item.category_type ?? DEFAULT_CATEGORY_TYPE,
      model,
      targetCategoryType: categoryTypeOf(merged.category, stored, fileCategories) ?? DEFAULT_CATEGORY_TYPE,
      locales,
      defaultLocale
    });
    const counts = Object.hasOwn(input.counts, planned.row.externalId) ? input.counts[planned.row.externalId] : null;
    if (needsConfirmation(changes, counts ? counts.candidates + counts.parties : null))
      planned.row.acknowledge = { changes, counts };
  }
}

/** The table column a value at an item path came from: its localized column, its dotted column or its key's column. */
function columnOf(
  path: ReadonlyArray<string | number>,
  source: ImportSource,
  paths: ReadonlyArray<ImportPathValue>
): string | undefined {
  const text = path.map(String);
  const [key, next] = text;
  if (key === undefined) return undefined;
  if (next !== undefined && Object.hasOwn(source.columns, `${key}.${next}`)) return source.columns[`${key}.${next}`];
  const dotted = paths.find((entry) => {
    const full = [entry.root, ...entry.path];
    const length = Math.min(full.length, text.length);
    return full.slice(0, length).every((segment, index) => segment === text[index]);
  });
  if (dotted) return dotted.column;
  return Object.hasOwn(source.columns, key) ? source.columns[key] : undefined;
}

/** Whether a value is a non-blank text. */
function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}

/** Whether a value says nothing: absent, `null`, an empty text, an empty list or an empty object. */
function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  return typeof value === 'object' && Object.keys(value).length === 0;
}
