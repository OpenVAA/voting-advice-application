import {
  CHOICE_QUESTION_TYPE,
  ENTITY_TYPE,
  numberRangeIssues,
  ordinalScaleIssues,
  QUESTION_CATEGORY_TYPE,
  QUESTION_TYPE,
  selectionBoundsIssues,
  selectionBoundsRulesFor
} from '@openvaa/data';
import * as fields from './core/fields';
import { defineInterchangeCollection, defineInterchangeFormat } from './core/format';
import { getCustomDataBounds } from '../customDataBounds';
import type { OrdinalScaleIssue } from '@openvaa/data';
import type { InterchangeErrorCode } from './core/errors';
import type { InterchangeChoice } from './core/fields';
import type { InterchangeDocument, InterchangeItem, InterchangeItemIssue } from './core/format';

/**
 * The question interchange format, version 1: one document of question categories and questions that the import, the export and dev-seed share.
 *
 * An item's keys are the column names `bulk_import` reads, minus every column the database owns or that carries a uuid. Every reference — a question's `category`, an item's `elections` and `constituencies` — is a plain external-id string, never a uuid, so a document is portable between projects. Every object is strict at its own level, because strictness does not descend: a key the format does not know is refused rather than dropped. Custom issues carry their interchange code in `params.code` and no message; `issuesFromZod` turns a parse's issues into interchange issues. Locale keys are checked, and empty translations dropped, by the parse, not here.
 *
 * Every top-level construction is marked pure and written without object spreads, so a bundle that imports the package root without using the format leaves it out.
 */

/** The value of a document's `format` key. */
export const QUESTION_INTERCHANGE_FORMAT = 'openvaa-questions';

/** The version this module writes. */
export const QUESTION_INTERCHANGE_VERSION = 1;

/** The paths, within a question's `custom_data`, of the values that are records keyed by locale. */
export const LOCALIZED_CUSTOM_DATA_PATHS = [
  ['infoSections'],
  ['terms'],
  ['arguments'],
  ['fillingInfo'],
  ['rangeLabels', 'top'],
  ['rangeLabels', 'bottom']
] as const;

/** The question categories of a document. */
export const QUESTION_CATEGORY_COLLECTION = /* @__PURE__ */ (() =>
  defineInterchangeCollection({
    kind: 'category',
    fields: {
      external_id: fields.externalId(),
      name: fields.kept(fields.localized()),
      short_name: fields.localized(),
      info: fields.localized(),
      color: fields.color(),
      sort_order: fields.kept(fields.number()),
      subtype: fields.text(),
      custom_data: fields.object(),
      category_type: fields.kept(fields.choice(QUESTION_CATEGORY_TYPE)),
      draft: fields.kept(fields.boolean()),
      elections: fields.referenceList('elections', 'election_ids'),
      constituencies: fields.referenceList('constituencies', 'constituency_ids'),
      election_rounds: fields.integerList(),
      entity_type: fields.choiceList(ENTITY_TYPE)
    }
  }))();

/** The questions of a document. The per-type preflight refuses what the database's `validate_question_choices` trigger or `@openvaa/data`'s question constructors refuse. */
export const QUESTION_COLLECTION = /* @__PURE__ */ (() =>
  defineInterchangeCollection({
    kind: 'question',
    fields: {
      external_id: fields.externalId(),
      type: fields.required(fields.choice(QUESTION_TYPE)),
      category: fields.required(fields.reference('question_categories', 'category_id')),
      name: fields.kept(fields.localized()),
      short_name: fields.localized(),
      info: fields.localized(),
      color: fields.color(),
      sort_order: fields.kept(fields.number()),
      subtype: fields.text(),
      custom_data: fields.customData({ localizedPaths: LOCALIZED_CUSTOM_DATA_PATHS }),
      choices: fields.choices(),
      settings: fields.object(),
      allow_open: fields.boolean(),
      required: fields.boolean(),
      draft: fields.kept(fields.boolean()),
      elections: fields.referenceList('elections', 'election_ids'),
      constituencies: fields.referenceList('constituencies', 'constituency_ids'),
      election_rounds: fields.integerList(),
      entity_type: fields.choiceList(ENTITY_TYPE)
    },
    issues: choiceIssues
  }))();

/** The question interchange format. */
export const QUESTION_FORMAT = /* @__PURE__ */ (() =>
  defineInterchangeFormat({
    format: QUESTION_INTERCHANGE_FORMAT,
    version: QUESTION_INTERCHANGE_VERSION,
    collections: { question_categories: QUESTION_CATEGORY_COLLECTION, questions: QUESTION_COLLECTION },
    columns: {
      leading: ['format_version', 'kind', 'external_id', 'category', 'type', 'category_type', 'draft', 'sort_order'],
      trailing: [
        'choices',
        'custom_data',
        'settings',
        'color',
        'elections',
        'constituencies',
        'election_rounds',
        'entity_type',
        'allow_open',
        'required',
        'subtype'
      ]
    }
  }))();

/** A question interchange document. */
export type QuestionInterchange = InterchangeDocument<typeof QUESTION_FORMAT>;

/** A question category of a document. */
export type InterchangeCategory = InterchangeItem<typeof QUESTION_CATEGORY_COLLECTION>;

/** A question of a document. */
export type InterchangeQuestion = InterchangeItem<typeof QUESTION_COLLECTION>;

/** The interchange code each scale issue of `@openvaa/data` is reported by. */
const ORDINAL_SCALE_CODES: Record<OrdinalScaleIssue['code'], InterchangeErrorCode> = {
  zeroRange: 'zero_value_range',
  notMonotonic: 'scale_not_monotonic'
};

/**
 * The per-type preflight of one question. Choices are required on the choice types and refused on the others; there are at least two, their ids are unique and non-blank, and an ordinal choice has a `normalizableValue`, as `validate_question_choices` requires. The value rules of `@openvaa/data` follow: an ordinal question's values, and a number question's `min` and `max` in `custom_data`, must not form an empty range (`zero_value_range`), and the `minSelections` / `maxSelections` bounds in `custom_data` of a multiple-choice or ranking question must pass `selectionBoundsIssues`.
 */
function choiceIssues(question: {
  type: string;
  choices?: Array<InterchangeChoice>;
  custom_data?: Record<string, unknown>;
}): Array<InterchangeItemIssue> {
  const { type, choices } = question;
  const isChoiceType = (Object.values(CHOICE_QUESTION_TYPE) as Array<string>).includes(type);
  if (!isChoiceType) {
    const issues: Array<InterchangeItemIssue> = [];
    if (choices !== undefined) issues.push({ code: 'choices_not_allowed', path: ['choices'] });
    if (type === QUESTION_TYPE.Number) {
      const { min, max } = getCustomDataBounds(question.custom_data);
      if (numberRangeIssues(min, max).some(({ code }) => code === 'zeroRange'))
        issues.push({ code: 'zero_value_range', path: ['custom_data', 'max'] });
    }
    return issues;
  }
  if (choices === undefined) return [{ code: 'choices_required', path: ['choices'] }];

  const issues: Array<InterchangeItemIssue> = [];
  if (choices.length < 2)
    issues.push({ code: 'too_few_choices', path: ['choices'], params: { count: choices.length } });

  const seen = new Set<string>();
  const values: Array<number> = [];
  choices.forEach(({ id, normalizableValue }, index) => {
    if (seen.has(id)) issues.push({ code: 'duplicate_choice_id', path: ['choices', index, 'id'], params: { id } });
    seen.add(id);
    if (/^\s*$/.test(id)) issues.push({ code: 'blank_choice_id', path: ['choices', index, 'id'] });
    if (type !== QUESTION_TYPE.SingleChoiceOrdinal) return;
    if (normalizableValue === undefined)
      issues.push({ code: 'missing_normalizable_value', path: ['choices', index, 'normalizableValue'] });
    else values.push(normalizableValue);
  });
  if (choices.length >= 2 && values.length === choices.length)
    for (const { code } of ordinalScaleIssues(values))
      issues.push({ code: ORDINAL_SCALE_CODES[code], path: ['choices'] });

  if (type === QUESTION_TYPE.PreferenceOrder || type === QUESTION_TYPE.MultipleChoiceCategorical)
    issues.push(...selectionBoundIssues(type, question.custom_data, choices.length));
  return issues;
}

/**
 * The selection-bound findings, each `invalid_selection_bounds` at its key: a set bound that is not a number, and the issues of `selectionBoundsIssues` under the type's `selectionBoundsRulesFor`. An absent or null bound is not checked.
 */
function selectionBoundIssues(
  type: typeof QUESTION_TYPE.PreferenceOrder | typeof QUESTION_TYPE.MultipleChoiceCategorical,
  customData: Record<string, unknown> | undefined,
  choiceCount: number
): Array<InterchangeItemIssue> {
  const keys = { min: 'minSelections', max: 'maxSelections' } as const;
  const bounds = getCustomDataBounds(customData, keys);
  const invalid = new Set(
    selectionBoundsIssues(bounds.min, bounds.max, selectionBoundsRulesFor(type, choiceCount)).map(({ key }) => key)
  );
  if (customData?.[keys.min] != null && bounds.min === undefined) invalid.add(keys.min);
  if (customData?.[keys.max] != null && bounds.max === undefined) invalid.add(keys.max);
  return [keys.min, keys.max].flatMap((key) =>
    invalid.has(key) ? [{ code: 'invalid_selection_bounds', path: ['custom_data', key] }] : []
  );
}
