import {
  INTERCHANGE_FORBIDDEN_KEYS,
  InterchangeCategorySchema,
  InterchangeQuestionSchema,
  isClearToken,
  issuesFromZod,
  QUESTION_INTERCHANGE_FORMAT,
  QUESTION_INTERCHANGE_VERSION,
  toBulkImportItems
} from '@openvaa/app-shared';
import { fieldChanges, isUnchanged } from '#lib/admin/questions/import/fieldChanges.ts';
import { mergeCategory, mergeQuestion } from '#lib/admin/questions/import/mergeItem.ts';
import { questionSafetyIssues } from '#lib/admin/questions/questionSafety.ts';
import type {
  CategoryPatch,
  ImportPathValue,
  ImportSource,
  InterchangeCategory,
  InterchangeIssue,
  InterchangeQuestion,
  LocalizedString,
  QuestionPatch
} from '@openvaa/app-shared';
import type {
  ImportCommit,
  ImportCommitCategoryItem,
  ImportCommitQuestionItem,
  ImportEvidence,
  ImportIssue,
  ImportNotice,
  ImportPlan,
  ImportPlanRow,
  PlanQuestionImportInput
} from '#lib/admin/questions/import/importPlan.type.ts';
import type { QuestionSafetyCode } from '#lib/admin/questions/questionSafety.ts';

/**
 * The question import's planner: from a patch, a snapshot of the stored rows, the answer counts and the server's verdicts, the outcome of every row, its changes, errors and notices, the questions needing acknowledgement and the commit with its staleness evidence.
 *
 * The browser runs it for the preview and the server runs it again, on rows it has just read, as the authority for the check and the commit, so the two never disagree. It answers codes and data, never text.
 */

/** A document collection, as an issue path names it. */
type Collection = 'question_categories' | 'questions';

/** An item of either kind, read key by key. */
type Item = Record<string, unknown>;

/** A row while it is planned. */
type PlanningRow = {
  row: ImportPlanRow;
  collection: Collection;
  patchItem: Item;
  paths: ReadonlyArray<ImportPathValue>;
  storedItem?: Item;
  merged: Item;
};

/** The voter-safety codes as plan issue codes; a choice without a value is the interchange code for it. */
const SAFETY_CODES: Record<QuestionSafetyCode, ImportIssue['code']> = {
  rangeEmpty: 'range_empty',
  scaleFlat: 'scale_flat',
  minAboveMax: 'min_above_max',
  rankingIdsNotText: 'ranking_ids_not_text',
  choiceValueMissing: 'missing_normalizable_value'
};

/** The scope lists whose external ids must name a row of the project. */
const SCOPE_KEYS = ['elections', 'constituencies'] as const;

/**
 * Plan an import.
 *
 * Each item of the patch is matched by kind and external id to its stored row and merged with it; the merged item is validated whole with the document schemas, then a created or updated question with the voter-safety rule, and its scope references are checked against the project. A row with any issue is an error; a row with no stored match is a create; one whose merge changes nothing is unchanged; any other is an update. The commit carries whole items for creates and, for updates, the external id with only the changed values (a cleared value as `null`), and the stored version of every touched row, `null` for each created external id. The commit is `null` when any row has an error or no row would change.
 * @param input - The patch, the stored rows, the answer counts, the server's verdicts and the project's locales.
 * @returns The plan.
 */
export function planQuestionImport(input: PlanQuestionImportInput): ImportPlan {
  const { patch, stored } = input;
  const options = { locales: input.locales, defaultLocale: input.defaultLocale };
  const storedCategories = new Map(stored.categories.map((entry) => [entry.item.external_id, entry]));
  const storedQuestions = new Map(stored.questions.map((entry) => [entry.item.external_id, entry]));
  const duplicateCategories = duplicateIds(patch.categories);
  const duplicateQuestions = duplicateIds(patch.questions);

  function planEntry(
    kind: 'category' | 'question',
    entry: { item: Item; source: ImportSource; paths: Array<ImportPathValue> }
  ): PlanningRow {
    const { item, source, paths } = entry;
    const externalId = String(item.external_id);
    const collection: Collection = kind === 'category' ? 'question_categories' : 'questions';
    const storedItem =
      kind === 'category' ? storedCategories.get(externalId)?.item : storedQuestions.get(externalId)?.item;
    const merge =
      kind === 'category'
        ? mergeCategory(
            storedItem as InterchangeCategory | undefined,
            item as CategoryPatch,
            paths,
            source.columns,
            options
          )
        : mergeQuestion(
            storedItem as InterchangeQuestion | undefined,
            item as QuestionPatch,
            paths,
            source.columns,
            options
          );
    const merged: Item = merge.merged;
    if (typeof item.sort_order === 'number') merged.sort_order = item.sort_order;
    if (!storedItem && typeof item.draft === 'boolean') merged.draft = item.draft;

    const where: Location = { collection, source, patchItem: item, paths, isCreate: !storedItem };
    const issues: Array<ImportIssue> = merge.issues.map((issue) => locate(issue, { ...where, isCreate: true }));
    if ((kind === 'category' ? duplicateCategories : duplicateQuestions).has(externalId))
      issues.push(
        locate(
          { code: 'duplicate_external_id', path: ['external_id'], params: { external_id: externalId } },
          { ...where, isCreate: true }
        )
      );
    const schema = kind === 'category' ? InterchangeCategorySchema : InterchangeQuestionSchema;
    const parsed = schema.safeParse(merged, { reportInput: true });
    if (!parsed.success)
      issues.push(
        ...issuesFromZod(parsed.error.issues, INTERCHANGE_FORBIDDEN_KEYS).map((issue) =>
          locate(missingAsType(issue, merged), where)
        )
      );
    else if (kind === 'question' && !isUnchanged(storedItem, merged, options))
      issues.push(...safetyIssues(merged as InterchangeQuestion).map((issue) => locate(issue, where)));
    issues.push(...scopeIssues(merged, stored.scope).map((issue) => locate(issue, where)));

    const notices: Array<ImportNotice> = merge.noticeCandidates.map(({ code, field, column }) => ({
      code,
      params: { field },
      ...(column ? { column } : {})
    }));
    const storedName = storedItem?.name as LocalizedString | undefined;
    const fileName = fileTexts(item.name);
    return {
      collection,
      patchItem: item,
      paths,
      storedItem,
      merged,
      row: {
        kind,
        externalId,
        source,
        outcome: 'unchanged',
        changes: [],
        issues,
        notices,
        names: { ...(fileName ? { file: fileName } : {}), ...(storedName ? { stored: storedName } : {}) },
        ...(kind === 'question' && typeof merged.category === 'string' ? { categoryExternalId: merged.category } : {})
      }
    };
  }

  const planning: Array<PlanningRow> = [
    ...patch.categories.map((entry) => planEntry('category', entry)),
    ...patch.questions.map((entry) => planEntry('question', entry))
  ];

  const fileNotices = attachParseNotices(planning, patch.notices);

  for (const planned of planning) {
    const { row, storedItem, merged } = planned;
    row.changes = fieldChanges(storedItem, merged, options);
    row.outcome =
      row.issues.length > 0 ? 'error' : !storedItem ? 'create' : row.changes.length === 0 ? 'unchanged' : 'update';
  }

  const rows = planning.map(({ row }) => row);
  const named = {
    categories: new Set(patch.categories.map(({ item }) => item.external_id)),
    questions: new Set(patch.questions.map(({ item }) => item.external_id))
  };
  const absentCount =
    stored.categories.filter(({ item }) => !named.categories.has(item.external_id)).length +
    stored.questions.filter(({ item }) => !named.questions.has(item.external_id)).length;
  const acknowledgeSet = rows.filter(({ acknowledge }) => acknowledge).map(({ externalId }) => externalId);

  return {
    rows,
    fileNotices,
    absentCount,
    summary: {
      create: count(rows, 'create'),
      update: count(rows, 'update'),
      acknowledge: acknowledgeSet.length,
      unchanged: count(rows, 'unchanged'),
      errors: count(rows, 'error'),
      draftCategories: rows.filter(({ kind }) => kind === 'autoCategory').length,
      notices: fileNotices.length + rows.reduce((sum, { notices }) => sum + notices.length, 0)
    },
    acknowledgeSet,
    commit: buildCommit(planning, acknowledgeSet, stored)
  };
}

/** Where an item's issues are located. */
type Location = {
  collection: Collection;
  source: ImportSource;
  patchItem: Item;
  paths: ReadonlyArray<ImportPathValue>;
  /** Every value of a create came from the file. */
  isCreate: boolean;
};

/** An issue with its path relative to the item. */
type ItemIssue = { code: ImportIssue['code']; path: ReadonlyArray<string | number>; column?: string; params?: object };

/**
 * An issue located in the file. A value the file gave carries its JSON path and, in a table, its row and column; a value that comes from the stored row carries the item's path and row alone, or the `type` column when the file changed the type, which is then what made the stored value invalid.
 */
function locate(issue: ItemIssue, where: Location): ImportIssue {
  const { collection, source, patchItem, paths } = where;
  const base: Array<string | number> = [collection, source.position];
  const row = source.row === undefined ? {} : { row: source.row };
  const params = issue.params ? { params: issue.params } : {};
  const column = issue.column ?? columnOf(issue.path, source, paths);
  const key = issue.path[0];
  const fromFile =
    where.isCreate ||
    column !== undefined ||
    (typeof key === 'string' && (Object.hasOwn(patchItem, key) || paths.some(({ root }) => root === key)));
  if (fromFile)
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
      ...(source.columns.type === undefined ? {} : { column: source.columns.type }),
      ...params
    } as ImportIssue;
  return { code: issue.code, path: base, ...row, ...params } as ImportIssue;
}

/** The table column a value at an item path came from: its localized column, its dotted column or its key's column. */
function columnOf(
  path: ReadonlyArray<string | number>,
  source: ImportSource,
  paths: ReadonlyArray<ImportPathValue>
): string | undefined {
  const [key, next] = path.map(String);
  if (key === undefined) return undefined;
  if (next !== undefined && Object.hasOwn(source.columns, `${key}.${next}`)) return source.columns[`${key}.${next}`];
  const text = path.map(String);
  const dotted = paths.find((entry) => {
    const full = [entry.root, ...entry.path];
    const length = Math.min(full.length, text.length);
    return full.slice(0, length).every((segment, index) => segment === text[index]);
  });
  if (dotted) return dotted.column;
  return Object.hasOwn(source.columns, key) ? source.columns[key] : undefined;
}

/** A required key the merge left absent as `invalid_type`, the code a missing value answers, whatever its schema (an enum answers `invalid_value`). */
function missingAsType(issue: InterchangeIssue, merged: Item): InterchangeIssue {
  const [key] = issue.path;
  if (issue.path.length !== 1 || typeof key !== 'string' || merged[key] !== undefined || issue.code !== 'invalid_value')
    return issue;
  return { code: 'invalid_type', path: issue.path };
}

/** The voter-safety issues of a valid question, at the value each concerns. */
function safetyIssues(question: InterchangeQuestion): Array<ItemIssue> {
  return questionSafetyIssues({
    type: question.type,
    choices: question.choices,
    settings: question.custom_data ?? {}
  }).map(({ code, key, params }) => {
    const mapped = SAFETY_CODES[code];
    if (code === 'choiceValueMissing')
      return { code: mapped, path: ['choices', Number(params?.position) - 1, 'normalizableValue'] };
    if (key !== undefined) return { code: mapped, path: ['custom_data', key] };
    return { code: mapped, path: ['choices'], ...(params ? { params } : {}) };
  });
}

/** The scope references of an item that name no election or constituency of the project. */
function scopeIssues(merged: Item, scope: PlanQuestionImportInput['stored']['scope']): Array<ItemIssue> {
  return SCOPE_KEYS.flatMap((key) => {
    const list = merged[key];
    if (!Array.isArray(list)) return [];
    return list.flatMap((id, index) =>
      typeof id === 'string' && !Object.hasOwn(scope[key], id)
        ? [{ code: 'unresolved_reference' as const, path: [key, index], params: { id } }]
        : []
    );
  });
}

/** The external ids that more than one item of a collection names. */
function duplicateIds(entries: ReadonlyArray<{ item: { external_id: string } }>): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { item } of entries) {
    if (seen.has(item.external_id)) duplicates.add(item.external_id);
    seen.add(item.external_id);
  }
  return duplicates;
}

/**
 * Put each notice of the parse on its row: a notice with a table row on the item from that row, a `scientificId` notice from a JSON file on the item with its external id. The rest are the file's notices.
 * @returns The file's notices.
 */
function attachParseNotices(
  planning: ReadonlyArray<PlanningRow>,
  notices: PlanQuestionImportInput['patch']['notices']
): Array<ImportNotice> {
  const fileNotices: Array<ImportNotice> = [];
  for (const { code, row, column, params } of notices) {
    const notice: ImportNotice = { code, params: { ...params }, ...(column === undefined ? {} : { column }) };
    const target =
      row !== undefined
        ? planning.find(({ row: planned }) => planned.source?.row === row)
        : code === 'scientificId'
          ? planning.find(({ row: planned }) => planned.externalId === params.external_id)
          : undefined;
    if (target) target.row.notices.push(notice);
    else fileNotices.push(notice);
  }
  return fileNotices;
}

/** The file's texts of a localized value, without clear tokens and empty texts; `undefined` when none is left. */
function fileTexts(value: unknown): LocalizedString | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '' && !isClearToken(entry[1])
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** The number of rows with an outcome. */
function count(rows: ReadonlyArray<ImportPlanRow>, outcome: ImportPlanRow['outcome']): number {
  return rows.filter((row) => row.outcome === outcome).length;
}

/**
 * The commit of a plan, or `null` when a row has an error or no row changes. Categories come before questions, as `bulk_import` writes them.
 */
function buildCommit(
  planning: ReadonlyArray<PlanningRow>,
  acknowledged: Array<string>,
  stored: PlanQuestionImportInput['stored']
): ImportCommit | null {
  if (planning.some(({ row }) => row.outcome === 'error')) return null;
  const touched = planning.filter(({ row }) => row.outcome === 'create' || row.outcome === 'update');
  if (touched.length === 0) return null;
  const versions = new Map<string, string>([
    ...stored.categories.map(({ item, updated_at }) => [`category:${item.external_id}`, updated_at] as const),
    ...stored.questions.map(({ item, updated_at }) => [`question:${item.external_id}`, updated_at] as const)
  ]);

  const question_categories: Array<ImportCommitCategoryItem> = [];
  const questions: Array<ImportCommitQuestionItem> = [];
  const evidence: Array<ImportEvidence> = [];
  for (const { row, merged, collection } of touched) {
    const kind = collection === 'questions' ? 'question' : 'category';
    const bulk = toBulkImportItems({
      format: QUESTION_INTERCHANGE_FORMAT,
      version: QUESTION_INTERCHANGE_VERSION,
      question_categories: kind === 'category' ? [merged as InterchangeCategory] : [],
      questions: kind === 'question' ? [merged as InterchangeQuestion] : []
    });
    const whole: Item = kind === 'category' ? bulk.question_categories[0] : bulk.questions[0];
    const item = row.outcome === 'create' ? whole : changedValues(whole, row);
    if (kind === 'category') question_categories.push(item as ImportCommitCategoryItem);
    else questions.push(item as ImportCommitQuestionItem);
    evidence.push({
      kind,
      external_id: row.externalId,
      updated_at: row.outcome === 'create' ? null : (versions.get(`${kind}:${row.externalId}`) ?? null)
    });
  }
  return { items: { question_categories, questions }, versions: evidence, acknowledged: [...acknowledged] };
}

/** An update's item: the external id and each changed value whole, a removed one as `null`. */
function changedValues(whole: Item, row: ImportPlanRow): Item {
  const item: Item = { external_id: row.externalId };
  for (const { field } of row.changes) item[field] = Object.hasOwn(whole, field) ? whole[field] : null;
  return item;
}
