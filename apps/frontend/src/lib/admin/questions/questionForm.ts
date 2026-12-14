import type { AdminQuestionEditorRow, AdminQuestionFields } from '@openvaa/app-shared';

/**
 * The question editor's form, read the same way in the browser and on the server.
 */

/** A question type. */
export type QuestionType = AdminQuestionEditorRow['type'];

/** The question types whose answers pick from choices. */
export const CHOICE_TYPES: ReadonlyArray<QuestionType> = [
  'singleChoiceOrdinal',
  'singleChoiceCategorical',
  'multipleChoiceCategorical',
  'preferenceOrder'
];

/** The `custom_data` keys each type's settings are stored under. */
export const TYPE_SETTING_KEYS: Readonly<Record<QuestionType, ReadonlyArray<string>>> = {
  text: [],
  number: [],
  boolean: [],
  image: [],
  date: [],
  multipleText: [],
  singleChoiceOrdinal: [],
  singleChoiceCategorical: [],
  multipleChoiceCategorical: [],
  preferenceOrder: []
};

/** One choice as the form holds it. */
export type FormChoice = { key: string; id: string | number; label: Record<string, string>; value: string };

/** The form's contents. */
export type QuestionFormModel = {
  name: Record<string, string>;
  short_name: Record<string, string>;
  info: Record<string, string>;
  type: QuestionType | '';
  category_id: string;
  choices: Array<FormChoice>;
  settings: Record<string, string | boolean>;
  allowOpen: boolean;
  required: boolean;
  election_ids: Array<string> | null;
  constituency_ids: Array<string> | null;
  entity_type: Array<string> | null;
};

/** The field an error is shown on. */
export type QuestionFormField =
  | 'name'
  | 'short_name'
  | 'info'
  | 'type'
  | 'category_id'
  | 'choices'
  | `choice:${string}:label`
  | `choice:${string}:value`
  | `settings:${string}`
  | 'scope';

/** What is wrong with a field. */
export type QuestionFormCode =
  | 'nameMissing'
  | 'tooLong'
  | 'typeMissing'
  | 'categoryMissing'
  | 'choicesTooFew'
  | 'choiceLabelMissing'
  | 'choiceValueMissing'
  | 'wholeNumber'
  | 'notNumber'
  | 'atLeast'
  | 'atMost'
  | 'minAboveMax'
  | 'rangeEmpty'
  | 'scaleFlat'
  | 'unknownScope';

/** One error of the form. */
export type QuestionFormError = {
  field: QuestionFormField;
  code: QuestionFormCode;
  params?: Record<string, string | number>;
};

/** What a form is read against. */
export interface QuestionFormOptions {
  locales: ReadonlyArray<string>;
  defaultLocale: string;
  categoryIds: ReadonlyArray<string>;
  electionIds: ReadonlyArray<string>;
  constituencyIds: ReadonlyArray<string>;
}

/** The result of parsing a form. */
export type QuestionFormResult =
  | { type: 'ok'; model: QuestionFormModel }
  | { type: 'invalid'; errors: Array<QuestionFormError>; model: QuestionFormModel }
  | { type: 'malformed' };

/** The `custom_data` keys a save sets and removes. */
export type CustomDataPatch = { set: Record<string, unknown>; remove: Array<string> };

/** Stub. */
export function readQuestionForm(form: FormData, locales: ReadonlyArray<string>): QuestionFormModel | null {
  throw new Error(`${form}${locales}`);
}

/** Stub. */
export function parseQuestionForm(form: FormData, options: QuestionFormOptions): QuestionFormResult {
  throw new Error(`${form}${options}`);
}

/** Stub. */
export function validateQuestionModel(
  model: QuestionFormModel,
  options: QuestionFormOptions
): Array<QuestionFormError> {
  throw new Error(`${model}${options}`);
}

/** Stub. */
export function rowToFormModel(
  row: AdminQuestionEditorRow | null,
  options: { locales: ReadonlyArray<string>; defaultLocale: string; category_id?: string }
): QuestionFormModel {
  throw new Error(`${row}${options}`);
}

/** Stub. */
export function newQuestionFields(model: QuestionFormModel, locales: ReadonlyArray<string>): AdminQuestionFields {
  throw new Error(`${model}${locales}`);
}

/** Stub. */
export function changedQuestionFields(
  stored: AdminQuestionEditorRow,
  model: QuestionFormModel,
  locales: ReadonlyArray<string>
): AdminQuestionFields {
  throw new Error(`${stored}${model}${locales}`);
}

/** Stub. */
export function customDataPatch(stored: AdminQuestionEditorRow | null, model: QuestionFormModel): CustomDataPatch {
  throw new Error(`${stored}${model}`);
}

/** Stub. */
export function applyCustomDataPatch(
  stored: Record<string, unknown> | null,
  patch: CustomDataPatch
): Record<string, unknown> | null {
  throw new Error(`${stored}${patch}`);
}
