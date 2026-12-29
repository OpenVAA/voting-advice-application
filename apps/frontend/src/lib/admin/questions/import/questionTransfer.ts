import { QUESTION_FORMAT } from '@openvaa/app-shared';
import { TRANSFER_SENTENCES } from '#lib/admin/collections/collectionTransfer.ts';
import { planQuestionImport } from '#lib/admin/questions/import/planQuestionImport.ts';
import { questionPlanInput } from '#lib/admin/questions/import/questionContext.ts';
import { readinessReasonList } from '#lib/admin/questions/readinessMessages.ts';
import QuestionImportRowDetails from './components/QuestionImportRowDetails.svelte';
import type { LocalizedString } from '@openvaa/app-shared';
import type { CollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type { TransferTexts } from '#lib/admin/collections/import/importDescription.type.ts';
import type { ImportMessageContext } from '#lib/admin/collections/import/importMessages.ts';
import type { ImportIssue } from '#lib/admin/collections/import/importPlan.type.ts';
import type {
  ImportPlanIssueCode,
  QUESTION_NOTICE_CODES,
  QuestionImportContext
} from '#lib/admin/questions/import/importPlan.type.ts';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The description of the question export and import: the format, the planner and the words that name categories and questions.
 */

/** The label of each item key, apart from `name`, whose label depends on the kind of item. */
const FIELD_KEYS: Readonly<Record<string, TranslationKey>> = {
  external_id: 'adminApp.questions.fields.externalId',
  short_name: 'adminApp.questions.fields.shortName',
  info: 'adminApp.questions.fields.info',
  type: 'adminApp.questions.editor.fields.type',
  category: 'adminApp.questions.editor.fields.category',
  category_type: 'adminApp.questions.fields.categoryType',
  elections: 'adminApp.questions.fields.elections',
  constituencies: 'adminApp.questions.fields.constituencies',
  entity_type: 'adminApp.questions.fields.entityTypes',
  allow_open: 'adminApp.questions.editor.fields.allowOpen',
  required: 'adminApp.questions.editor.fields.required',
  choices: 'adminApp.questions.editor.choices.legend',
  sort_order: 'adminApp.import.changes.fields.sortOrder',
  color: 'adminApp.import.changes.fields.color',
  subtype: 'adminApp.import.changes.fields.subtype',
  election_rounds: 'adminApp.import.changes.fields.electionRounds',
  custom_data: 'adminApp.import.changes.fields.customData',
  settings: 'adminApp.import.changes.fields.settings',
  draft: 'adminApp.import.changes.fields.draft'
};

type IssueText = NonNullable<TransferTexts['issues']>[string];

/** The `reasons` of an issue that names what a row lacks, as one list. */
function reasonsParam({ params }: ImportIssue, { t, locale, localeNames }: ImportMessageContext) {
  const reasons = (params as Record<string, unknown> | undefined)?.reasons;
  return {
    reasons: readinessReasonList(Array.isArray(reasons) ? (reasons as Array<ReadinessReason>) : [], {
      t,
      locale,
      localeNames,
      questionName: (id) => id
    })
  };
}

/** The messages of the question planner's own issues. Every code is listed, so a new code fails to compile until it is mapped. */
const ISSUES = {
  not_ready: { key: 'adminApp.import.issues.not_ready', params: reasonsParam },
  published_incomplete: { key: 'adminApp.import.issues.published_incomplete', params: reasonsParam },
  refused_answers: { key: 'adminApp.import.issues.refused_answers' },
  min_above_max: { key: 'adminApp.import.issues.min_above_max' },
  ranking_ids_not_text: { key: 'adminApp.import.issues.ranking_ids_not_text' }
} satisfies Record<ImportPlanIssueCode, IssueText>;

/** The messages of the question planner's own notices. Every code is listed, so a new code fails to compile until it is mapped. */
const NOTICES = {
  draftIgnored: {
    key: 'adminApp.import.notices.draftIgnored',
    params: ({ params }) => ({
      kind: params.kind === 'category' ? 'category' : 'question',
      status: params.status === 'draft' ? 'draft' : 'visible'
    })
  },
  newDraftDefault: { key: 'adminApp.import.notices.newDraftDefault' },
  newPublished: {
    key: 'adminApp.import.notices.newPublished',
    params: ({ params }) =>
      params.whenClause === 'category' ? { when: 'category', category: params.category } : { when: 'now', category: '' }
  },
  categoryPublishes: {
    key: 'adminApp.import.notices.categoryPublishes',
    params: ({ params }) => ({ count: params.count })
  },
  autoCategory: {
    key: 'adminApp.import.notices.autoCategory',
    params: ({ params }) => ({ category: params.category, closest: params.closest })
  },
  autoCategoryNoMatch: {
    key: 'adminApp.import.notices.autoCategoryNoMatch',
    params: ({ params }) => ({ category: params.category })
  },
  sortOrderAppended: {
    key: 'adminApp.import.notices.sortOrderAppended',
    params: ({ params }) => ({ category: params.category })
  },
  sortOrderAppendedCategory: { key: 'adminApp.import.notices.sortOrderAppendedCategory' }
} satisfies Record<(typeof QUESTION_NOTICE_CODES)[number], NonNullable<TransferTexts['notices']>[string]>;

/** The words of the question export and import. */
export const QUESTION_TRANSFER_TEXTS: TransferTexts = {
  sentences: {
    ...TRANSFER_SENTENCES,
    exportTitle: 'adminApp.import.export.title',
    exportScope: 'adminApp.import.export.scope',
    importTitle: 'adminApp.import.import.title',
    importIntro: 'adminApp.import.import.intro',
    absent: 'adminApp.import.summary.absent',
    refusedInvalid: 'adminApp.import.commit.refusedInvalid',
    not_an_object: 'adminApp.import.issues.not_an_object',
    unsupported_format: 'adminApp.import.issues.unsupported_format',
    unknown_kind: 'adminApp.import.issues.unknown_kind',
    cell_not_allowed_for_kind: 'adminApp.import.issues.cell_not_allowed_for_kind'
  },
  kinds: {
    category: {
      name: 'adminApp.import.row.kindCategory',
      collection: 'adminApp.import.row.collectionCategories',
      refused: 'adminApp.import.export.refusedCategories'
    },
    question: {
      name: 'adminApp.import.row.kindQuestion',
      collection: 'adminApp.import.row.collectionQuestions',
      refused: 'adminApp.import.export.refusedQuestions'
    },
    autoCategory: {
      name: 'adminApp.import.row.kindAutoCategory',
      collection: 'adminApp.import.row.collectionCategories',
      refused: 'adminApp.import.export.refusedCategories'
    }
  },
  fieldLabel: (field, kind) => {
    if (field === 'name')
      return kind === 'question' ? 'adminApp.questions.editor.fields.name' : 'adminApp.questions.fields.name';
    return Object.hasOwn(FIELD_KEYS, field) ? FIELD_KEYS[field] : undefined;
  },
  valueLabel: (ref, value) =>
    ref.at === 'field' && ref.field === 'draft' && typeof value === 'boolean'
      ? value
        ? 'adminApp.questions.status.draft'
        : 'adminApp.questions.status.visible'
      : undefined,
  issues: ISSUES,
  notices: NOTICES,
  refusals: {
    refusedAnswers: 'adminApp.import.commit.refusedAnswers',
    refusedIncomplete: 'adminApp.import.commit.refusedIncomplete'
  },
  summary: { autoCategories: 'adminApp.import.summary.autoCategories' },
  result: { autoCategories: 'adminApp.import.result.autoCategories', drafts: 'adminApp.import.result.drafts' },
  confirm: {
    intro: 'adminApp.import.sections.confirmIntro',
    label: 'adminApp.import.confirm.label',
    hint: 'adminApp.import.confirm.hint',
    reason: 'adminApp.import.commit.reasonConfirm'
  }
};

/** The question export and import. */
export const QUESTION_TRANSFER: CollectionTransfer = {
  format: QUESTION_FORMAT,
  fileSlug: 'questions',
  plan: (input) => planQuestionImport(questionPlanInput(input, input.checked.stored.context as QuestionImportContext)),
  rowReference: {
    names: (checked, plan, text) => {
      const names: Record<string, string> = {};
      for (const { item } of checked?.stored.items.question_categories ?? []) {
        const id = String(item.external_id);
        names[id] = text(item.name as LocalizedString | undefined) || id;
      }
      for (const { kind, names: own, externalId } of plan.rows) {
        const name = kind === 'question' ? '' : text(own.file);
        if (name) names[externalId] = name;
      }
      return names;
    },
    text: (category) => ({ key: 'adminApp.import.row.inCategory', params: { category } })
  },
  RowDetails: QuestionImportRowDetails,
  texts: QUESTION_TRANSFER_TEXTS
};
