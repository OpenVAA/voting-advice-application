import { INTERCHANGE_QUESTION_TYPES } from '@openvaa/app-shared';
import { mergeLocalizedField } from '#lib/admin/contestants/localizedField.ts';
import { MAX_INFO_LENGTH, MAX_NAME_LENGTH } from '#lib/admin/questions/categoryForm.ts';
import { CHOICE_ID_PATTERN, newChoiceId } from '#lib/admin/questions/choiceId.ts';
import { FORM_ENTITY_TYPES, sameIdList, withUnofferedTypes } from '#lib/admin/questions/scopeFields.ts';
import { sameLocalizedName } from '#lib/utils/localizedText.ts';
import type { AdminChoice, AdminQuestionEditorRow, AdminQuestionFields, LocalizedString } from '@openvaa/app-shared';

/**
 * The question editor's form: the posted inputs read into a model, the model validated into field codes, a stored question mapped to the model, and the model turned into the smallest write. The browser and the server use the same functions, so they never disagree about what a form says.
 *
 * Input names: `name.<locale>`, `short_name.<locale>`, `info.<locale>`, `type`, `category_id`, the hidden `choices.order` (a JSON array of `{ key, id }` in display order), `choices.<key>.label.<locale>`, `choices.<key>.value`, `settings.<customDataKey>`, the checkboxes `allowOpen` and `required`, and the checkbox groups `election_ids`, `constituency_ids` and `entity_type`. Choice inputs are named by a form-local key, never by the choice id, which may contain a dot and must keep its JSON type. Errors are codes, never text.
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

/** The `custom_data` keys each type's settings are stored under, each posted as `settings.<key>`. */
export const TYPE_SETTING_KEYS: Readonly<Record<QuestionType, ReadonlyArray<string>>> = {
  text: ['longText', 'maxlength'],
  number: ['min', 'max'],
  boolean: [],
  image: [],
  date: [],
  multipleText: ['minItems', 'maxItems'],
  singleChoiceOrdinal: [],
  singleChoiceCategorical: [],
  multipleChoiceCategorical: ['minSelections', 'maxSelections'],
  preferenceOrder: ['minSelections', 'maxSelections']
};

/** The setting posted as a checkbox and stored as a boolean; every other setting is a number. */
const BOOLEAN_SETTING = 'longText';

/** The `custom_data` key that overrides the `allow_open` column when present. */
const ALLOW_OPEN_KEY = 'allowOpen';

/** The localized fields of the form, each with the longest text it accepts in one locale. */
const LOCALIZED_FIELDS = { name: MAX_NAME_LENGTH, short_name: MAX_NAME_LENGTH, info: MAX_INFO_LENGTH } as const;

/** A localized field of the form. */
type LocalizedFieldKey = keyof typeof LOCALIZED_FIELDS;

/** The most choices a question may have. */
export const MAX_CHOICES = 100;

/** The shape of a form-local choice key. */
const CHOICE_KEY_PATTERN = /^[A-Za-z0-9_-]+$/;

/** A decimal number as a number input posts it. */
const NUMBER_PATTERN = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

/** One choice as the form holds it: its form-local key, its id as stored or generated, its label by locale and the raw text of its ordinal value. */
export type FormChoice = { key: string; id: string | number; label: Record<string, string>; value: string };

/** The form's contents, in the browser while it is edited and on the server once it is posted. */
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

/** The field an error is shown on: a whole field, one choice's label or value, one setting, or the scope. */
export type QuestionFormField =
  | LocalizedFieldKey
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
  | 'choicesTooMany'
  | 'choiceLabelMissing'
  | 'choiceValueMissing'
  | 'wholeNumber'
  | 'notNumber'
  | 'atLeast'
  | 'atMost'
  | 'minAboveMax'
  | 'rangeEmpty'
  | 'rankingIdsNotText'
  | 'scaleFlat'
  | 'unknownScope';

/** One error of the form, with the values its message needs. */
export type QuestionFormError = {
  field: QuestionFormField;
  code: QuestionFormCode;
  params?: Record<string, string | number>;
};

/** What a form is read against. */
export interface QuestionFormOptions {
  /** The project's locales: a localized input in any other locale is ignored. */
  locales: ReadonlyArray<string>;
  /** The locale the name and each choice label are required in. */
  defaultLocale: string;
  /** The ids of the project's question categories. */
  categoryIds: ReadonlyArray<string>;
  /** The ids of the project's elections. */
  electionIds: ReadonlyArray<string>;
  /** The ids of the project's constituencies. */
  constituencyIds: ReadonlyArray<string>;
}

/** A form that may be saved, its errors with its model, or a post no form of the editor could have sent. */
export type QuestionFormResult =
  | { type: 'ok'; model: QuestionFormModel }
  | { type: 'invalid'; errors: Array<QuestionFormError>; model: QuestionFormModel }
  | { type: 'malformed' };

/** The `custom_data` keys a save sets and removes; every other key is kept. */
export type CustomDataPatch = { set: Record<string, unknown>; remove: Array<string> };

/**
 * Read a posted question form into its model.
 *
 * Texts are trimmed; a localized input in a locale outside `locales` is ignored. A checkbox is true when posted. The settings read are those of the posted type. A checkbox group with nothing checked is `null`.
 * @param form - The posted form.
 * @param locales - The project's locales.
 * @returns The model, or `null` when the post is structurally malformed: a `choices.order` that is not a JSON array of `{ key, id }`, a duplicate choice id or key, or a choice input whose key is not in the order.
 */
export function readQuestionForm(form: FormData, locales: ReadonlyArray<string>): QuestionFormModel | null {
  const type = questionTypeOf(textOf(form.get('type')) ?? '');
  const choices = readChoices(form, locales);
  if (!choices) return null;
  const settings: Record<string, string | boolean> = {};
  for (const key of type ? TYPE_SETTING_KEYS[type] : []) {
    settings[key] =
      key === BOOLEAN_SETTING ? form.has(`settings.${key}`) : (textOf(form.get(`settings.${key}`)) ?? '').trim();
  }
  return {
    name: localizedInputs(form, 'name', locales),
    short_name: localizedInputs(form, 'short_name', locales),
    info: localizedInputs(form, 'info', locales),
    type,
    category_id: (textOf(form.get('category_id')) ?? '').trim(),
    choices,
    settings,
    allowOpen: form.has('allowOpen'),
    required: form.has('required'),
    election_ids: listInputs(form, 'election_ids'),
    constituency_ids: listInputs(form, 'constituency_ids'),
    entity_type: listInputs(form, 'entity_type')
  };
}

/**
 * Read and validate a posted question form.
 * @param form - The posted form.
 * @param options - The project's locales, default locale, categories, elections and constituencies.
 * @returns `ok` with the model, `invalid` with the errors of {@link validateQuestionModel} and the model, or `malformed` when {@link readQuestionForm} returns `null`.
 */
export function parseQuestionForm(form: FormData, options: QuestionFormOptions): QuestionFormResult {
  const model = readQuestionForm(form, options.locales);
  if (!model) return { type: 'malformed' };
  const errors = validateQuestionModel(model, options);
  return errors.length > 0 ? { type: 'invalid', errors, model } : { type: 'ok', model };
}

/**
 * Validate a form model.
 *
 * - `nameMissing` (`language`) for a blank default-locale name; `tooLong` (`max`) for a text over its bound.
 * - `typeMissing` for no type; `categoryMissing` for no category or one outside the project; `unknownScope` for an election, constituency or entity type outside what the form offers.
 * - For a choice type: `choicesTooFew` under two choices and `choicesTooMany` (`max`) over {@link MAX_CHOICES}; `choiceLabelMissing` (`position`, `language`) for a blank default-locale label and `tooLong` (`max`) for a label over the name's bound in any locale; for an ordinal question `choiceValueMissing` (`position`) for a value that is not a number, and `scaleFlat` when every value is the same; for a ranking question `rankingIdsNotText` (`positions`) when a choice's id is a number, which the database refuses for that type and the form cannot change.
 * - For the settings: `notNumber`, `wholeNumber`, `atLeast` (`min`), `atMost` (`max`), `minAboveMax`, and for a number question `rangeEmpty` when the lowest equals the highest value. A bound pair's error is shown on its lower bound.
 * @param model - The model.
 * @param options - The project's locales, default locale, categories, elections and constituencies.
 * @returns The errors, at most one per field; empty when the model may be saved.
 */
export function validateQuestionModel(
  model: QuestionFormModel,
  options: QuestionFormOptions
): Array<QuestionFormError> {
  const errors: Array<QuestionFormError> = [];
  const { defaultLocale } = options;

  if (!model.name[defaultLocale]?.trim())
    errors.push({ field: 'name', code: 'nameMissing', params: { language: defaultLocale } });
  for (const [field, max] of Object.entries(LOCALIZED_FIELDS) as Array<[LocalizedFieldKey, number]>) {
    if (errors.some((error) => error.field === field)) continue;
    if (Object.values(model[field]).some((text) => text.length > max))
      errors.push({ field, code: 'tooLong', params: { max } });
  }

  if (!model.type) errors.push({ field: 'type', code: 'typeMissing' });
  if (!model.category_id || !options.categoryIds.includes(model.category_id))
    errors.push({ field: 'category_id', code: 'categoryMissing' });
  if (
    !allWithin(model.election_ids, options.electionIds) ||
    !allWithin(model.constituency_ids, options.constituencyIds) ||
    !allWithin(model.entity_type, FORM_ENTITY_TYPES)
  )
    errors.push({ field: 'scope', code: 'unknownScope' });

  if (model.type && CHOICE_TYPES.includes(model.type)) errors.push(...choiceErrors(model, defaultLocale));
  if (model.type) errors.push(...settingErrors(model, model.type));
  return errors;
}

/**
 * The form model of a stored question, or of a new one.
 *
 * A new question has empty texts, no type, the preselected category, no choices, both checkboxes on and every scope all. A stored one shows its texts in every locale, its choices keyed `c0…` in stored order with each id exactly as stored, the settings of its type from `custom_data`, and the effective open-answer flag: the stored `custom_data.allowOpen` override, else the column, else on.
 * @param row - The stored question, or `null` for a new one.
 * @param options - The project's locales, the default locale a plain-text choice label is shown in, and a new question's category.
 * @returns The model.
 */
export function rowToFormModel(
  row: AdminQuestionEditorRow | null,
  options: { locales: ReadonlyArray<string>; defaultLocale: string; category_id?: string }
): QuestionFormModel {
  const { locales, defaultLocale } = options;
  function texts(value: LocalizedString | null | undefined): Record<string, string> {
    return Object.fromEntries(locales.map((locale) => [locale, value?.[locale] ?? '']));
  }
  if (!row)
    return {
      name: texts(null),
      short_name: texts(null),
      info: texts(null),
      type: '',
      category_id: options.category_id ?? '',
      choices: [],
      settings: {},
      allowOpen: true,
      required: true,
      election_ids: null,
      constituency_ids: null,
      entity_type: null
    };

  const customData = row.custom_data ?? {};
  const settings: Record<string, string | boolean> = {};
  for (const key of TYPE_SETTING_KEYS[row.type]) {
    const value = customData[key];
    settings[key] =
      key === BOOLEAN_SETTING
        ? value === true
        : typeof value === 'number' || typeof value === 'string'
          ? String(value)
          : '';
  }
  return {
    name: texts(row.name),
    short_name: texts(row.short_name),
    info: texts(row.info),
    type: row.type,
    category_id: row.category_id,
    choices: (row.choices ?? []).map((choice, index) => ({
      key: `c${index}`,
      id: choice.id,
      label: texts(labelMap(choice.label, defaultLocale)),
      value: choice.normalizableValue === undefined ? '' : String(choice.normalizableValue)
    })),
    settings,
    allowOpen: effectiveAllowOpen(row),
    required: row.required ?? true,
    election_ids: row.election_ids ? [...row.election_ids] : null,
    constituency_ids: row.constituency_ids ? [...row.constituency_ids] : null,
    entity_type: row.entity_type ? [...row.entity_type] : null
  };
}

/**
 * Every column a new question is created with, from a validated model. `custom_data` is named only when a setting is set.
 * @param model - A model {@link validateQuestionModel} accepted.
 * @param locales - The project's locales.
 * @returns The columns of the insert.
 */
export function newQuestionFields(model: QuestionFormModel, locales: ReadonlyArray<string>): AdminQuestionFields {
  const type = model.type as QuestionType;
  const customData = applyCustomDataPatch(null, customDataPatch(null, model));
  return {
    name: mergeLocalizedField(null, model.name, locales),
    short_name: mergeLocalizedField(null, model.short_name, locales),
    info: mergeLocalizedField(null, model.info, locales),
    type,
    category_id: model.category_id,
    choices: buildChoices(null, model, locales),
    election_ids: model.election_ids,
    constituency_ids: model.constituency_ids,
    entity_type: model.entity_type as AdminQuestionFields['entity_type'],
    allow_open: model.allowOpen,
    required: model.required,
    ...(customData ? { custom_data: customData } : {})
  };
}

/**
 * The columns a save changes, each merged over the stored question so that nothing the form does not carry is lost.
 *
 * - A localized field keeps every stored locale the form did not carry; a locale cleared in the form is removed.
 * - `choices` is named only when the built list differs from the stored one, order included. A stored choice keeps its id with its JSON type and every key it carries; its label is merged by locale and written back as stored when unchanged; its `normalizableValue` is the posted value on an ordinal question and the stored one otherwise. A non-choice type writes `null`.
 * - `custom_data` is merged by {@link customDataPatch}; `allow_open` is written only when the model's flag differs from the effective one (the stored `custom_data.allowOpen` override, else the column, else on), and then the column and a stored override end equal.
 * - A scope is compared as a set, empty the same as `null`; stored entity types the form does not offer are kept.
 * @param stored - The question as stored.
 * @param model - A model {@link validateQuestionModel} accepted.
 * @param locales - The project's locales.
 * @returns The changed columns; empty when the save changes nothing.
 */
export function changedQuestionFields(
  stored: AdminQuestionEditorRow,
  model: QuestionFormModel,
  locales: ReadonlyArray<string>
): AdminQuestionFields {
  const changes: AdminQuestionFields = {};
  for (const field of Object.keys(LOCALIZED_FIELDS) as Array<LocalizedFieldKey>) {
    const merged = mergeLocalizedField(stored[field], model[field], locales);
    if (!sameLocalizedName(merged, stored[field])) changes[field] = merged;
  }
  const type = model.type as QuestionType;
  if (type !== stored.type) changes.type = type;
  if (model.category_id !== stored.category_id) changes.category_id = model.category_id;

  const choices = buildChoices(stored.choices, model, locales);
  if (JSON.stringify(choices) !== JSON.stringify(stored.choices ?? null)) changes.choices = choices;

  if (model.allowOpen !== effectiveAllowOpen(stored)) changes.allow_open = model.allowOpen;
  if (model.required !== (stored.required ?? true)) changes.required = model.required;

  const customData = applyCustomDataPatch(stored.custom_data, customDataPatch(stored, model));
  if (!sameJson(customData, stored.custom_data)) changes.custom_data = customData;

  if (!sameIdList(model.election_ids, stored.election_ids)) changes.election_ids = model.election_ids;
  if (!sameIdList(model.constituency_ids, stored.constituency_ids)) changes.constituency_ids = model.constituency_ids;
  const entityTypes = withUnofferedTypes<string>(model.entity_type, stored.entity_type);
  if (!sameIdList(entityTypes, stored.entity_type))
    changes.entity_type = entityTypes as AdminQuestionFields['entity_type'];
  return changes;
}

/**
 * The `custom_data` keys a save owns, each set or removed; every other key is kept.
 *
 * Owned are the setting keys of the model's type, on a type change those of the stored type, and `allowOpen` when the stored `custom_data` has it. A filled setting is set (a number, or `true` for the long-answer checkbox) and an empty or unchecked one removed; a key only the former type has is removed; `allowOpen` is set to the model's flag.
 * @param stored - The question as stored, or `null` for a new one.
 * @param model - The model.
 * @returns The keys to set and to remove.
 */
export function customDataPatch(stored: AdminQuestionEditorRow | null, model: QuestionFormModel): CustomDataPatch {
  const patch: CustomDataPatch = { set: {}, remove: [] };
  const current = model.type ? TYPE_SETTING_KEYS[model.type] : [];
  for (const key of current) {
    const value = model.settings[key];
    if (key === BOOLEAN_SETTING) {
      if (value === true) patch.set[key] = true;
      else patch.remove.push(key);
    } else if (typeof value === 'string' && value !== '') patch.set[key] = Number(value);
    else patch.remove.push(key);
  }
  if (stored && stored.type !== model.type)
    for (const key of TYPE_SETTING_KEYS[stored.type]) if (!current.includes(key)) patch.remove.push(key);
  if (stored?.custom_data && Object.hasOwn(stored.custom_data, ALLOW_OPEN_KEY))
    patch.set[ALLOW_OPEN_KEY] = model.allowOpen;
  return patch;
}

/**
 * Apply a patch over a stored `custom_data`, keeping every key it does not name.
 * @param stored - The stored object, or `null`.
 * @param patch - The keys to set and remove.
 * @returns A fresh object, or `null` when the stored value was `null` and nothing is left.
 */
export function applyCustomDataPatch(
  stored: Record<string, unknown> | null,
  patch: CustomDataPatch
): Record<string, unknown> | null {
  const result: Record<string, unknown> = { ...stored };
  for (const key of patch.remove) delete result[key];
  Object.assign(result, patch.set);
  return stored === null && Object.keys(result).length === 0 ? null : result;
}

/**
 * The choices a save writes: `null` for a non-choice type, else each choice built over its stored self, if any. A choice that is not stored keeps its posted id only when it has the shape {@link newChoiceId} generates; any other id is replaced by a newly generated one, because a choice's id cannot be changed once it is stored.
 */
function buildChoices(
  stored: Array<AdminChoice> | null,
  model: QuestionFormModel,
  locales: ReadonlyArray<string>
): Array<AdminChoice> | null {
  if (!model.type || !CHOICE_TYPES.includes(model.type)) return null;
  const ordinal = model.type === 'singleChoiceOrdinal';
  const byId = new Map((stored ?? []).map((choice) => [idKey(choice.id), choice]));
  const usedIds: Array<string | number> = [...byId.values()]
    .map(({ id }) => id)
    .concat(model.choices.map(({ id }) => id));
  return model.choices.map((choice) => {
    const previous = byId.get(idKey(choice.id));
    const value = ordinal ? { normalizableValue: Number(choice.value) } : {};
    if (!previous) {
      const id = typeof choice.id === 'string' && CHOICE_ID_PATTERN.test(choice.id) ? choice.id : newChoiceId(usedIds);
      usedIds.push(id);
      return { id, label: mergeLocalizedField(null, choice.label, locales) ?? {}, ...value };
    }
    return { ...previous, id: previous.id, label: mergedLabel(previous.label, choice.label, locales), ...value };
  });
}

/**
 * A stored choice label with the posted texts merged in, or the stored label itself when they say the same. A plain-text label is the same when the posted texts hold exactly that one text.
 */
function mergedLabel(
  stored: AdminChoice['label'],
  posted: Record<string, string>,
  locales: ReadonlyArray<string>
): AdminChoice['label'] {
  if (typeof stored === 'string') {
    const texts = Object.values(posted)
      .map((text) => text.trim())
      .filter((text) => text !== '');
    if (texts.length === 1 && texts[0] === stored.trim()) return stored;
    return mergeLocalizedField(null, posted, locales) ?? {};
  }
  const merged = mergeLocalizedField(stored, posted, locales);
  return sameLocalizedName(merged, stored) ? stored : (merged ?? {});
}

/** The errors of a choice question's choices. */
function choiceErrors(model: QuestionFormModel, defaultLocale: string): Array<QuestionFormError> {
  const errors: Array<QuestionFormError> = [];
  if (model.choices.length < 2) errors.push({ field: 'choices', code: 'choicesTooFew' });
  else if (model.choices.length > MAX_CHOICES)
    errors.push({ field: 'choices', code: 'choicesTooMany', params: { max: MAX_CHOICES } });
  const ordinal = model.type === 'singleChoiceOrdinal';
  const values: Array<number> = [];
  model.choices.forEach((choice, index) => {
    const position = index + 1;
    if (!choice.label[defaultLocale]?.trim())
      errors.push({
        field: `choice:${choice.key}:label`,
        code: 'choiceLabelMissing',
        params: { position, language: defaultLocale }
      });
    else if (Object.values(choice.label).some((text) => text.length > MAX_NAME_LENGTH))
      errors.push({ field: `choice:${choice.key}:label`, code: 'tooLong', params: { max: MAX_NAME_LENGTH } });
    if (!ordinal) return;
    const value = numberOf(choice.value);
    if (value === undefined)
      errors.push({ field: `choice:${choice.key}:value`, code: 'choiceValueMissing', params: { position } });
    else values.push(value);
  });
  if (ordinal && values.length >= 2 && values.length === model.choices.length && values.every((v) => v === values[0]))
    errors.push({ field: 'choices', code: 'scaleFlat' });
  if (model.type === 'preferenceOrder' && !errors.some(({ field }) => field === 'choices')) {
    const positions = model.choices.flatMap((choice, index) => (typeof choice.id === 'string' ? [] : [index + 1]));
    if (positions.length > 0)
      errors.push({ field: 'choices', code: 'rankingIdsNotText', params: { positions: positions.join(', ') } });
  }
  return errors;
}

/** What one numeric setting accepts: whether it is whole, and its lowest and highest value. */
type SettingRule = { whole: boolean; min?: number; max?: number };

/** The bound pair a type's settings form: the lower and upper key and the rule of each. */
type BoundRule = { lower: string; upper: string; lowerRule: SettingRule; upperRule: SettingRule };

/** The errors of a type's settings. */
function settingErrors(model: QuestionFormModel, type: QuestionType): Array<QuestionFormError> {
  const errors: Array<QuestionFormError> = [];
  if (type === 'text') checkedSetting(model, 'maxlength', { whole: true, min: 1 }, errors);
  const rule = boundRule(type, model.choices.length);
  if (!rule) return errors;
  const lower = checkedSetting(model, rule.lower, rule.lowerRule, errors);
  const upper = checkedSetting(model, rule.upper, rule.upperRule, errors);
  if (lower !== undefined && upper !== undefined) {
    if (lower > upper) errors.push({ field: `settings:${rule.lower}`, code: 'minAboveMax' });
    else if (lower === upper && type === 'number') errors.push({ field: `settings:${rule.lower}`, code: 'rangeEmpty' });
  }
  return errors;
}

/**
 * The value of one numeric setting when it is filled and valid; an invalid one adds its error.
 * @returns The value, or undefined when empty or invalid.
 */
function checkedSetting(
  model: QuestionFormModel,
  key: string,
  rule: SettingRule,
  errors: Array<QuestionFormError>
): number | undefined {
  const text = model.settings[key];
  if (typeof text !== 'string' || text === '') return undefined;
  const value = numberOf(text);
  const field: QuestionFormField = `settings:${key}`;
  if (value === undefined) errors.push({ field, code: rule.whole ? 'wholeNumber' : 'notNumber' });
  else if (rule.whole && !Number.isInteger(value)) errors.push({ field, code: 'wholeNumber' });
  else if (rule.min !== undefined && value < rule.min)
    errors.push({ field, code: 'atLeast', params: { min: rule.min } });
  else if (rule.max !== undefined && value > rule.max)
    errors.push({ field, code: 'atMost', params: { max: rule.max } });
  else return value;
  return undefined;
}

/** The bound pair of a type, or undefined when it has none. */
function boundRule(type: QuestionType, choiceCount: number): BoundRule | undefined {
  switch (type) {
    case 'number':
      return { lower: 'min', upper: 'max', lowerRule: { whole: false }, upperRule: { whole: false } };
    case 'multipleText':
      return {
        lower: 'minItems',
        upper: 'maxItems',
        lowerRule: { whole: true, min: 1 },
        upperRule: { whole: true, min: 1 }
      };
    case 'multipleChoiceCategorical':
      return {
        lower: 'minSelections',
        upper: 'maxSelections',
        lowerRule: { whole: true, min: 0 },
        upperRule: { whole: true, min: 1 }
      };
    case 'preferenceOrder':
      return {
        lower: 'minSelections',
        upper: 'maxSelections',
        lowerRule: { whole: true, min: 1, max: choiceCount },
        upperRule: { whole: true, min: 1, max: choiceCount }
      };
    default:
      return undefined;
  }
}

/**
 * The choices of a post in display order, or `null` when the post is malformed.
 */
function readChoices(form: FormData, locales: ReadonlyArray<string>): Array<FormChoice> | null {
  const orderText = form.get('choices.order');
  let order: unknown = [];
  if (orderText !== null) {
    if (typeof orderText !== 'string') return null;
    try {
      order = JSON.parse(orderText);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(order)) return null;

  const choices: Array<FormChoice> = [];
  const keys = new Set<string>();
  const ids = new Set<string>();
  for (const entry of order) {
    if (typeof entry !== 'object' || entry === null) return null;
    const { key, id } = entry as Record<string, unknown>;
    if (typeof key !== 'string' || !CHOICE_KEY_PATTERN.test(key) || keys.has(key)) return null;
    if (!((typeof id === 'string' && id.trim() !== '') || (typeof id === 'number' && Number.isFinite(id)))) return null;
    if (ids.has(idKey(id))) return null;
    keys.add(key);
    ids.add(idKey(id));
    const label: Record<string, string> = {};
    for (const locale of locales) {
      const text = form.get(`choices.${key}.label.${locale}`);
      if (text !== null) label[locale] = typeof text === 'string' ? text.trim() : '';
    }
    choices.push({ key, id, label, value: (textOf(form.get(`choices.${key}.value`)) ?? '').trim() });
  }

  for (const name of form.keys()) {
    if (!name.startsWith('choices.') || name === 'choices.order') continue;
    const key = name.slice('choices.'.length).split('.')[0];
    if (!keys.has(key)) return null;
  }
  return choices;
}

/** Whether a stored question takes open answers: its `custom_data.allowOpen` override, else the column, else on. */
function effectiveAllowOpen(row: AdminQuestionEditorRow): boolean {
  const override = row.custom_data?.[ALLOW_OPEN_KEY];
  return typeof override === 'boolean' ? override : (row.allow_open ?? true);
}

/** A choice id as compared for uniqueness: its JSON form, so the number 1 and the text "1" differ. */
function idKey(id: string | number): string {
  return JSON.stringify(id);
}

/** Whether two JSON values are the same, ignoring the order of object keys. */
function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(sortedKeys(a)) === JSON.stringify(sortedKeys(b));
}

/** A JSON value with every object's keys sorted. */
function sortedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedKeys);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortedKeys((value as Record<string, unknown>)[key])])
  );
}

/** The number a text holds in decimal notation, or undefined. */
function numberOf(text: string): number | undefined {
  const trimmed = text.trim();
  if (!NUMBER_PATTERN.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : undefined;
}

/** A plain-text label as a label by locale, shown in the default locale. */
function labelMap(label: AdminChoice['label'], defaultLocale: string): LocalizedString {
  return typeof label === 'string' ? { [defaultLocale]: label } : label;
}

/** Whether every id of a list is allowed; `null` means all and is allowed. */
function allWithin(ids: ReadonlyArray<string> | null, allowed: ReadonlyArray<string>): boolean {
  return ids === null || ids.every((id) => allowed.includes(id));
}

/** The question type a text names exactly, or empty. */
function questionTypeOf(value: string): QuestionType | '' {
  return (INTERCHANGE_QUESTION_TYPES as ReadonlyArray<string>).includes(value) ? (value as QuestionType) : '';
}

/** The posted texts of one localized field in the project's locales, trimmed; a non-text input counts as an empty text. */
function localizedInputs(
  form: FormData,
  field: LocalizedFieldKey,
  locales: ReadonlyArray<string>
): Record<string, string> {
  const texts: Record<string, string> = {};
  for (const locale of locales) {
    const value = form.get(`${field}.${locale}`);
    if (value === null) continue;
    texts[locale] = typeof value === 'string' ? value.trim() : '';
  }
  return texts;
}

/** The distinct texts posted under one name in posted order, or `null` when none was; non-text entries are kept as empty texts so they are refused. */
function listInputs(form: FormData, name: string): Array<string> | null {
  const values = form.getAll(name).map((value) => (typeof value === 'string' ? value : ''));
  return values.length === 0 ? null : [...new Set(values)];
}

/** A posted text, or null when absent or not a text. */
function textOf(value: FormDataEntryValue | null): string | null {
  return typeof value === 'string' ? value : null;
}
