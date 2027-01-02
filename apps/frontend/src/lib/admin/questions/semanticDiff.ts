import { CHOICE_TYPES, TYPE_SETTING_KEYS } from '#lib/admin/questions/questionForm.ts';
import { sameIdList, withUnofferedTypes } from '#lib/admin/questions/scopeFields.ts';
import type { AdminChoice, AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionFormModel, QuestionType } from '#lib/admin/questions/questionForm.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

/**
 * The changes to a question that alter what its stored answers mean, found by comparing the stored question with the editor's form. The browser runs the diff to decide whether a save asks first, and the server runs it again against the question it re-reads, so an answer that arrived after the page loaded still asks.
 */

/** A category type. */
export type CategoryType = AdminQuestionCategoryRow['category_type'];

/** What kind of change to a question alters what its stored answers mean. */
export type SemanticChangeCode =
  'type' | 'categoryType' | 'choiceLabel' | 'choiceValue' | 'choiceRemoved' | 'choiceAdded' | 'bounds' | 'scope';

/** The order the changes are listed in. */
export const SEMANTIC_CHANGE_ORDER: ReadonlyArray<SemanticChangeCode> = [
  'type',
  'categoryType',
  'choiceLabel',
  'choiceValue',
  'choiceRemoved',
  'choiceAdded',
  'bounds',
  'scope'
];

/** A part of a question's scope. */
export type ScopePart = 'elections' | 'constituencies' | 'entityTypes';

/**
 * One change that alters what stored answers mean, as raw data for the caller to word. A `position` is 1-based in the form's current order; a removed choice has none. A label is the form's label of a kept choice and the stored label of a removed one. `bounds` names the question type its keys belong to, which decides their labels.
 */
export type SemanticChange =
  | { code: 'type'; from: QuestionType; to: QuestionType }
  | { code: 'categoryType'; from: CategoryType; to: CategoryType }
  | { code: 'choiceLabel'; position: number; id: string | number; label: Record<string, string> | string }
  | { code: 'choiceValue'; position: number; id: string | number; from: number | null; to: number | null }
  | { code: 'choiceRemoved'; id: string | number; label: Record<string, string> | string }
  | { code: 'choiceAdded'; count: number }
  | { code: 'bounds'; type: QuestionType; keys: Array<string> }
  | { code: 'scope'; parts: Array<ScopePart> };

/** A text of a question that its answers were given to: the question itself or its background. */
export type WordingField = 'name' | 'info';

/** The texts a new wording is looked for in, in the order the changes are listed. */
const WORDING_FIELDS: ReadonlyArray<WordingField> = ['name', 'info'];

/** What a diff compares. */
export interface SemanticDiffInput {
  /** The question as stored. */
  stored: AdminQuestionEditorRow;
  /** The category type of the stored question's category. */
  storedCategoryType: CategoryType;
  /** The form's contents. */
  model: QuestionFormModel;
  /** The category type of the category chosen in the form. */
  targetCategoryType: CategoryType;
  /** The project's locales, the default first, which a plain-text stored label is read in. */
  locales: ReadonlyArray<string>;
}

/** The settings that limit answers; the other settings change only how an answer is entered. */
const LIMIT_KEYS: ReadonlyArray<string> = ['min', 'max', 'minItems', 'maxItems', 'minSelections', 'maxSelections'];

/**
 * The changes a save of the form would make that alter what the stored answers mean, in {@link SEMANTIC_CHANGE_ORDER}.
 *
 * - `type` when the type differs; `categoryType` when the chosen category's type differs from the stored category's.
 * - When both the stored and the form's type are choice types, choices are matched by id, never by position, the number 1 and the text "1" being different ids: `choiceLabel` for a kept choice whose stored non-empty label text differs, or is cleared, in a project locale the form carries (a plain-text stored label being the default-locale text); filling in a locale that had no text is not a change; `choiceValue` between two ordinal types for a kept choice whose value differs, `choiceRemoved` for each stored choice the form lacks, and one `choiceAdded` with the count of new ids. A move alone is never a change. A type change into or out of a choice type is reported as `type` alone.
 * - `bounds` with every answer limit whose number differs, empty and absent being the same; on a type change only the limits both types have are compared.
 * - `scope` with each part whose set differs, empty being the same as all.
 *
 * A new wording is no semantic change and is listed by {@link wordingChanges}. Short names, the open-answer and required flags, the long-answer box and the maximum length are never semantic.
 * @param input - The stored question, the form and the category types of both.
 * @returns The changes; empty when the save changes nothing stored answers depend on.
 */
export function semanticDiff(input: SemanticDiffInput): Array<SemanticChange> {
  const { stored, model } = input;
  const changes: Array<SemanticChange> = [];
  const type = model.type || stored.type;

  if (type !== stored.type) changes.push({ code: 'type', from: stored.type, to: type });
  if (input.targetCategoryType !== input.storedCategoryType)
    changes.push({ code: 'categoryType', from: input.storedCategoryType, to: input.targetCategoryType });

  if (CHOICE_TYPES.includes(stored.type) && CHOICE_TYPES.includes(type))
    changes.push(...choiceChanges(input, stored.type === 'singleChoiceOrdinal' && type === 'singleChoiceOrdinal'));

  const limits = TYPE_SETTING_KEYS[type].filter(
    (key) => LIMIT_KEYS.includes(key) && TYPE_SETTING_KEYS[stored.type].includes(key)
  );
  const changedLimits = limits.filter(
    (key) => !Object.is(storedNumber(stored.custom_data?.[key]), formNumber(model.settings[key]))
  );
  if (changedLimits.length > 0) changes.push({ code: 'bounds', type, keys: changedLimits });

  const parts: Array<ScopePart> = [];
  if (!sameIdList(model.election_ids, stored.election_ids)) parts.push('elections');
  if (!sameIdList(model.constituency_ids, stored.constituency_ids)) parts.push('constituencies');
  if (!sameIdList(withUnofferedTypes<string>(model.entity_type, stored.entity_type), stored.entity_type))
    parts.push('entityTypes');
  if (parts.length > 0) changes.push({ code: 'scope', parts });

  return changes
    .map((change, index) => ({ change, index }))
    .sort(
      (a, b) =>
        SEMANTIC_CHANGE_ORDER.indexOf(a.change.code) - SEMANTIC_CHANGE_ORDER.indexOf(b.change.code) || a.index - b.index
    )
    .map(({ change }) => change);
}

/**
 * The texts a save rewords: those whose stored non-empty text differs, or is cleared, in a project locale the form carries. The database asks a person to confirm a new wording of an answered question, and lets a program make it after a preview.
 * @param before - The question as stored.
 * @param after - The form's contents.
 * @param locales - The project's locales, the default first.
 */
export function wordingChanges(
  before: Pick<AdminQuestionEditorRow, WordingField>,
  after: Pick<QuestionFormModel, WordingField>,
  locales: ReadonlyArray<string>
): Array<WordingField> {
  return WORDING_FIELDS.filter((field) => textChanged(before[field], after[field], locales));
}

/**
 * Whether a save must ask first: it makes a semantic change or a new wording, and the question has answers or its answers could not be counted.
 * @param found - The changes of {@link semanticDiff} and of {@link wordingChanges}.
 * @param answerTotal - The candidates' and parties' answers together, or `null` when they could not be counted.
 * @returns `true` when the confirmation must open.
 */
export function needsConfirmation(
  { changes, wording }: { changes: ReadonlyArray<SemanticChange>; wording: ReadonlyArray<WordingField> },
  answerTotal: number | null
): boolean {
  return changes.length + wording.length > 0 && hasOrMayHaveAnswers(answerTotal);
}

/**
 * Whether a question has answers, or could not be counted and so may have.
 * @param answerTotal - The candidates' and parties' answers together, or `null` when they could not be counted.
 */
export function hasOrMayHaveAnswers(answerTotal: number | null): boolean {
  return answerTotal === null || answerTotal > 0;
}

/**
 * The answers to several questions together.
 * @param all - The answer counts of each question, `null` where they are not known.
 * @returns The sums, or `null` when the counts of one question are not known.
 */
export function answersTogether(all: ReadonlyArray<AnswerTotal | null>): AnswerTotal | null {
  return all.reduce(
    (sum, own) =>
      sum &&
      own && {
        candidates: sum.candidates + own.candidates,
        organizations: sum.organizations + own.organizations
      },
    { candidates: 0, organizations: 0 }
  );
}

/** The label, value, removal and addition changes of a choice question, labels and values in the form's order. */
function choiceChanges(input: SemanticDiffInput, ordinal: boolean): Array<SemanticChange> {
  const { model, locales } = input;
  const stored = input.stored.choices ?? [];
  const changes: Array<SemanticChange> = [];
  let added = 0;
  model.choices.forEach((choice, index) => {
    const previous = stored.find((candidate) => sameId(candidate.id, choice.id));
    if (!previous) {
      added++;
      return;
    }
    const position = index + 1;
    if (textChanged(previous.label, choice.label, locales))
      changes.push({ code: 'choiceLabel', position, id: previous.id, label: choice.label });
    if (ordinal) {
      const from = storedNumber(previous.normalizableValue);
      const to = formNumber(choice.value);
      if (!Object.is(from, to)) changes.push({ code: 'choiceValue', position, id: previous.id, from, to });
    }
  });
  for (const choice of stored)
    if (!model.choices.some((candidate) => sameId(candidate.id, choice.id)))
      changes.push({ code: 'choiceRemoved', id: choice.id, label: choice.label });
  if (added > 0) changes.push({ code: 'choiceAdded', count: added });
  return changes;
}

/** Whether a stored non-empty text differs, or is cleared, in a project locale the form carries. */
function textChanged(
  stored: AdminChoice['label'] | AdminQuestionEditorRow['info'],
  text: Record<string, string>,
  locales: ReadonlyArray<string>
): boolean {
  const before = (typeof stored === 'string' ? { [locales[0]]: stored } : (stored ?? {})) as Record<string, string>;
  return locales.some((locale) => {
    if (!Object.hasOwn(text, locale)) return false;
    const was = (before[locale] ?? '').trim();
    return was !== '' && was !== (text[locale] ?? '').trim();
  });
}

/** Whether two choice ids are the same JSON value. */
function sameId(a: string | number, b: string | number): boolean {
  return typeof a === typeof b && Object.is(a, b);
}

/** A stored number, or `null` when absent or not a finite number. */
function storedNumber(value: unknown): number | null {
  const number =
    typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(number) ? number : null;
}

/** A form setting or value as a number, or `null` when empty. */
function formNumber(value: string | boolean | undefined): number | null {
  return typeof value === 'string' ? storedNumber(value) : null;
}
