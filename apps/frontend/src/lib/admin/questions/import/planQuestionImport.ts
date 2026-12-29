import { QUESTION_FORMAT } from '@openvaa/app-shared';
import { planImport } from '#lib/admin/collections/import/planImport.ts';
import {
  applyStatus,
  assignOrderKeys,
  autoCategories,
  semanticConfirmation,
  serverVerdicts
} from '#lib/admin/questions/import/planPolicy.ts';
import { questionSafetyIssues } from '#lib/admin/questions/questionSafety.ts';
import type { InterchangeQuestion } from '@openvaa/app-shared';
import type { ImportIssue, ImportPlan, ImportStoredRows } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportRules } from '#lib/admin/collections/import/planImport.ts';
import type { ItemIssue } from '#lib/admin/collections/import/planRows.ts';
import type { ImportStoredSnapshot, PlanQuestionImportInput } from '#lib/admin/questions/import/importPlan.type.ts';
import type { QuestionSafetyCode } from '#lib/admin/questions/questionSafety.ts';

/**
 * The question import's planner: the shared planner over the question format, with the rules of categories and questions.
 */

/** The voter-safety codes as plan issue codes; a choice without a value, an empty range, a flat scale and one in no order are the interchange codes for them. */
const SAFETY_CODES: Record<QuestionSafetyCode, ImportIssue['code']> = {
  rangeEmpty: 'zero_value_range',
  scaleFlat: 'zero_value_range',
  scaleNotMonotonic: 'scale_not_monotonic',
  minAboveMax: 'min_above_max',
  rankingIdsNotText: 'ranking_ids_not_text',
  choiceValueMissing: 'missing_normalizable_value'
};

/** The item keys the question import decides, which a merge leaves as stored. */
export const QUESTION_PLANNER_KEYS: ReadonlyArray<string> = ['draft', 'sort_order'];

/** The item keys in the order their changes are listed. */
export const QUESTION_CHANGE_ORDER: ReadonlyArray<string> = [
  'type',
  'category',
  'category_type',
  'name',
  'short_name',
  'info',
  'color',
  'subtype',
  'custom_data',
  'choices',
  'settings',
  'allow_open',
  'required',
  'draft',
  'sort_order',
  'elections',
  'constituencies',
  'election_rounds',
  'entity_type'
];

/**
 * Plan an import of categories and questions.
 *
 * A created or updated question also passes the voter-safety rule. The question import's own steps follow in this order: the server's verdicts, the categories the import creates, the status and the order keys; the semantic confirmation is decided last, for the updates.
 * @param input - The patch, the stored rows, the answer counts, the server's verdicts and the project's locales.
 * @returns The plan. Its summary also counts the categories the import creates because a question names them (`autoCategories`) and the questions it creates as drafts (`drafts`).
 */
export function planQuestionImport(input: PlanQuestionImportInput): ImportPlan {
  const plan = planImport({
    format: QUESTION_FORMAT,
    patch: input.patch,
    stored: storedRowsOf(input.stored),
    locales: input.locales,
    defaultLocale: input.defaultLocale,
    rules: questionRules(input)
  });
  return { ...plan, summary: { ...plan.summary, ...questionCounts(plan) } };
}

/**
 * What the summary of a plan with categories and questions counts besides its rows' outcomes.
 * @param plan - The plan.
 */
export function questionCounts({ rows, commit }: Pick<ImportPlan, 'rows' | 'commit'>) {
  const created = new Set(
    rows.filter(({ kind, outcome }) => kind === 'question' && outcome === 'create').map(({ externalId }) => externalId)
  );
  return {
    autoCategories: rows.filter(({ kind }) => kind === 'autoCategory').length,
    drafts: (commit?.items.questions ?? []).filter(
      ({ external_id, draft }) => draft === true && created.has(external_id)
    ).length
  };
}

/**
 * The rules of categories and questions, over the planner's input. They take rows of these two collections alone.
 * @param input - See {@link planQuestionImport}.
 */
export function questionRules(input: PlanQuestionImportInput) {
  return {
    plannerKeys: QUESTION_PLANNER_KEYS,
    changeOrder: QUESTION_CHANGE_ORDER,
    decidingKey: 'type',
    resolves: ['question_categories'],
    adjust: ({ patchItem, merged }) => {
      if (typeof patchItem.sort_order === 'number') merged.sort_order = patchItem.sort_order;
    },
    itemIssues: ({ collection, merged }) =>
      collection === 'questions' ? safetyIssues(merged as InterchangeQuestion) : [],
    complete: (fileRows) => {
      serverVerdicts(fileRows, input);
      const rows = [...autoCategories(fileRows, input), ...fileRows];
      applyStatus(rows, input);
      assignOrderKeys(rows, input);
      return rows;
    },
    confirm: (rows) => {
      for (const { row, merged } of rows)
        if (row.kind === 'question' && typeof merged.category === 'string') row.reference = merged.category;
      semanticConfirmation(rows, input);
    }
  } satisfies ImportRules;
}

/** The snapshot as the shared planner reads it. */
function storedRowsOf({ categories, questions, scope, unservedLocales }: ImportStoredSnapshot): ImportStoredRows {
  return {
    items: {
      question_categories: categories,
      questions: questions.map(({ item, editorRow }) => ({ item, updated_at: editorRow.updated_at }))
    },
    references: scope,
    unservedLocales
  };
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
