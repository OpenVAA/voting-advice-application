import {
  parseDottedColumn,
  QUESTION_INTERCHANGE_CLEAR_TOKEN,
  QUESTION_TABLE_LOCALIZED_FIELDS
} from '@openvaa/app-shared';
import { readinessReasonList } from '#lib/admin/questions/readinessMessages.ts';
import { localeName } from '#lib/admin/utils/localeNames.ts';
import type { ImportSource, InterchangeErrorCode } from '@openvaa/app-shared';
import type { FieldChange, FieldRef } from '#lib/admin/questions/import/fieldChanges.ts';
import type {
  ImportIssue,
  ImportNotice,
  ImportNoticeCode,
  ImportPlanIssueCode
} from '#lib/admin/questions/import/importPlan.type.ts';
import type { ImportFileRead } from '#lib/admin/questions/import/readImportFile.ts';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The only place the question import's codes become words: each issue, notice and commit refusal is worded by its code alone, its parameters mapped onto its message's placeholders one code at a time, and values from the file reach a message only as parameters, never as a key.
 */

/** What the import's messages are written with. */
export type ImportMessageContext = {
  /** The translation function. */
  t: (key: TranslationKey, params?: Record<string, unknown>) => string;
  /** The UI locale, whose conjunction joins lists. */
  locale: string;
  /** The name of each project locale by its code; a locale with no name here is named in the UI locale. */
  localeNames: Readonly<Record<string, string>>;
  /** The display name of a question by its id, for a readiness reason naming questions; by default the id. */
  questionName?: (id: string) => string;
  /** The kind of item a field belongs to when the message cannot tell it from a path; by default a question. */
  kind?: ItemKind;
};

/** The kind of an item of the file. */
type ItemKind = 'category' | 'question';

/** A code of an import issue. */
type IssueCode = InterchangeErrorCode | ImportPlanIssueCode;

/** The message parameters of one issue or notice. */
type ParamsOf<TValue> = (value: TValue, ctx: ImportMessageContext) => Record<string, unknown>;

/**
 * The sentence of an import issue, with its location: `Column {column}: …` when it has a column, `At {path}: …` for a JSON issue with a path (indices 1-based), else the message alone. A code without a message is worded `issues.unknown`.
 * @param issue - The issue.
 * @param ctx - The translation function, the UI locale and the locale names.
 * @returns The sentence.
 */
export function issueMessage(issue: ImportIssue, ctx: ImportMessageContext): string {
  const code = issue.code as IssueCode;
  if (!Object.hasOwn(ISSUE_PARAMS, code)) return located(ctx.t('adminApp.import.issues.unknown'), issue, ctx);
  const key: TranslationKey = `adminApp.import.issues.${code}`;
  return located(message(ctx, key, ISSUE_PARAMS[code](issue, ctx)), issue, ctx);
}

/**
 * The sentence of an import notice, with `Column {column}: …` when it concerns a column.
 * @param notice - The notice.
 * @param ctx - The translation function, the UI locale and the locale names.
 * @returns The sentence.
 */
export function noticeMessage(notice: ImportNotice, ctx: ImportMessageContext): string {
  const code = notice.code;
  if (!Object.hasOwn(NOTICE_PARAMS, code)) return located(ctx.t('adminApp.import.issues.unknown'), notice, ctx);
  const key: TranslationKey = `adminApp.import.notices.${code}`;
  return located(message(ctx, key, NOTICE_PARAMS[code](notice, ctx)), notice, ctx);
}

/** A refusal of an import's commit, by the reply's type. */
export type ImportCommitRefusal = 'stale' | 'refusedAnswers' | 'refusedInvalid' | 'forbidden' | 'failed';

/**
 * The message key of a commit refusal, chosen by the reply's type alone, so no database text can reach the page.
 * @param type - The reply's type.
 * @returns The key; `commit.stale` takes the `count` of the reply.
 */
export function commitRefusalKey(type: ImportCommitRefusal): TranslationKey {
  switch (type) {
    case 'stale':
      return 'adminApp.import.commit.stale';
    case 'refusedAnswers':
      return 'adminApp.import.commit.refusedAnswers';
    case 'refusedInvalid':
      return 'adminApp.import.commit.refusedInvalid';
    case 'forbidden':
      return 'adminApp.import.commit.refusedForbidden';
    case 'failed':
      return 'adminApp.import.commit.failed';
    default: {
      const unknownType: never = type;
      throw new Error(`Not a commit refusal: ${typeof unknownType}`);
    }
  }
}

/**
 * The label of one changed value in the change table: a localized value as `{field} ({language})`, a choice's label or value by the choice's id, a dotted key path as `{field}: {path}`, and any other field by its form label.
 * @param change - The change.
 * @param ctx - The translation function, the locale names and the kind of the item, which names its `name` field.
 * @returns The label.
 */
export function changeLabel(change: FieldChange, ctx: ImportMessageContext): string {
  return fieldLabel(change.ref, ctx.kind ?? 'question', ctx);
}

/**
 * The file line of a parsed file: its name with its format and JSON version, its CSV separator and number of rows, or the number of rows of an XLSX workbook.
 * @param read - The facts of the parsed file.
 * @param ctx - The translation function.
 * @returns The sentence.
 */
export function fileLine(
  read: Pick<Extract<ImportFileRead, { type: 'parsed' }>, 'fileName' | 'format' | 'version' | 'separator' | 'rows'>,
  ctx: ImportMessageContext
): string {
  const { t } = ctx;
  if (read.format === 'json')
    return t('adminApp.import.file.readJson', { fileName: read.fileName, version: read.version });
  if (read.format === 'xlsx') return t('adminApp.import.file.readXlsx', { fileName: read.fileName, rows: read.rows });
  const separator: TranslationKey =
    read.separator === 'semicolon'
      ? 'adminApp.import.file.separatorSemicolon'
      : read.separator === 'tab'
        ? 'adminApp.import.file.separatorTab'
        : 'adminApp.import.file.separatorComma';
  return t('adminApp.import.file.readCsv', { fileName: read.fileName, separator: t(separator), rows: read.rows });
}

/**
 * Locale codes named and joined by the UI locale's conjunction. A project locale is named by `ctx.localeNames`, any other by its name in the UI locale, and a code with no name by the code.
 * @param codes - The locale codes; a value that is not a list names nothing.
 * @param ctx - The UI locale and the project's locale names.
 * @returns The joined names.
 */
export function languageList(codes: unknown, ctx: Pick<ImportMessageContext, 'locale' | 'localeNames'>): string {
  const list = Array.isArray(codes) ? codes.map((code) => languageName(String(code), ctx)) : [];
  return new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(list);
}

/**
 * Where an item is in the file: its row in a table file, else its 1-based item number and collection in a JSON file.
 * @param source - The item's table row, if any, and its position in its collection.
 * @param kind - The kind of item, which names the collection.
 * @param ctx - The translation function.
 * @returns The location, such as "row 4" or "item 3 of questions".
 */
export function sourceLocation(
  source: Pick<ImportSource, 'row' | 'position'>,
  kind: 'category' | 'question',
  { t }: ImportMessageContext
): string {
  if (source.row !== undefined) return t('adminApp.import.row.locationTable', { row: source.row });
  return t('adminApp.import.row.locationJson', {
    position: source.position + 1,
    collection: t(
      kind === 'category' ? 'adminApp.import.row.collectionCategories' : 'adminApp.import.row.collectionQuestions'
    )
  });
}

/**
 * The refusal of an export or an import check whose stored rows the interchange format cannot carry: how many categories and questions, and why.
 * @param items - The refused rows' kinds and issue codes.
 * @param ctx - The translation function, the UI locale and the locale names.
 * @returns The sentence.
 */
export function refusedRowsMessage(
  items: ReadonlyArray<{ kind: string; code: string }>,
  ctx: ImportMessageContext
): string {
  const { t } = ctx;
  const groups = (['category', 'question'] as const)
    .map((kind) => ({ kind, count: items.filter((item) => item.kind === kind).length }))
    .filter(({ count }) => count > 0)
    .map(({ kind, count }) =>
      t(kind === 'category' ? 'adminApp.import.export.refusedCategories' : 'adminApp.import.export.refusedQuestions', {
        count
      })
    );
  const reasons = [...new Set(items.map(({ code }) => code))].map((code) =>
    code === 'missing_external_id'
      ? t('adminApp.import.issues.empty_external_id')
      : code === 'unresolved_reference'
        ? t('adminApp.import.issues.unknown')
        : issueMessage({ code: code as InterchangeErrorCode, path: [] }, ctx)
  );
  return t('adminApp.import.export.refusedRows', {
    items: new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(groups),
    reason: reasons.join(' ')
  });
}

/**
 * The parameters of each issue's message, from the parameters the codec and the planner give it. Every code is listed, so a new code fails to compile until it is mapped.
 */
const ISSUE_PARAMS: Readonly<Record<IssueCode, ParamsOf<ImportIssue>>> = {
  not_an_object: NONE,
  unsupported_format: NONE,
  unsupported_version: (issue) => ({ version: param(issue, 'version') }),
  invalid_type: NONE,
  invalid_value: NONE,
  out_of_range: NONE,
  invalid_format: NONE,
  unknown_key: (issue) => ({ key: param(issue, 'key') ?? lastKey(issue.path) }),
  forbidden_key: (issue) => ({ key: param(issue, 'key') ?? lastKey(issue.path) }),
  null_value: NONE,
  invalid_locale: (issue) => ({ locale: param(issue, 'locale') }),
  empty_external_id: NONE,
  uuid_reference: NONE,
  duplicate_external_id: (issue) => ({ id: param(issue, 'external_id') }),
  duplicate_reference: (issue) => ({ id: param(issue, 'external_id') }),
  choices_required: NONE,
  choices_not_allowed: NONE,
  too_few_choices: NONE,
  duplicate_choice_id: (issue) => ({ id: param(issue, 'id') }),
  blank_choice_id: NONE,
  invalid_selection_bounds: NONE,
  missing_normalizable_value: NONE,
  zero_value_range: NONE,
  missing_external_id: (issue, ctx) => ({ item: itemName(issue.path, ctx) }),
  unresolved_reference: (issue) => ({ id: param(issue, 'id') }),
  image_omitted: NONE,
  missing_column: (issue) => ({ column: param(issue, 'column') ?? issue.column }),
  unknown_column: (issue) => ({ column: param(issue, 'column') ?? issue.column }),
  duplicate_column: (issue) => ({ column: param(issue, 'column') ?? issue.column }),
  ragged_row: (issue) => ({ count: param(issue, 'actual'), expected: param(issue, 'expected') }),
  unknown_kind: NONE,
  cell_not_allowed_for_kind: (issue) => ({ kind: itemKindOf(param(issue, 'kind')) }),
  invalid_json_cell: NONE,
  invalid_boolean: NONE,
  invalid_integer: NONE,
  invalid_number: NONE,
  missing_version: NONE,
  mixed_versions: NONE,
  not_utf8: NONE,
  unclosed_quote: NONE,
  conflicting_value: (issue) => ({
    column: param(issue, 'column') ?? issue.column,
    cell: param(issue, 'cell'),
    path: param(issue, 'path')
  }),
  unknown_choice_id: (issue) => ({ id: param(issue, 'id') }),
  clear_required: (issue, ctx) => ({ field: issueFieldLabel(issue, ctx) }),
  clear_not_allowed: (issue, ctx) => ({ field: issueFieldLabel(issue, ctx) }),
  near_clear_token: () => ({ token: QUESTION_INTERCHANGE_CLEAR_TOKEN }),
  not_ready: (issue, ctx) => ({ reasons: reasonList(param(issue, 'reasons'), ctx) }),
  refused_answers: NONE,
  min_above_max: NONE,
  ranking_ids_not_text: NONE
};

/** The parameters of each notice's message. Every code is listed, so a new code fails to compile until it is mapped. */
const NOTICE_PARAMS: Readonly<Record<ImportNoticeCode, ParamsOf<ImportNotice>>> = {
  emptyOverStored: (notice, ctx) => ({
    field: noticeFieldLabel(notice, ctx),
    token: QUESTION_INTERCHANGE_CLEAR_TOKEN
  }),
  draftIgnored: (notice) => ({
    kind: itemKindOf(notice.params.kind),
    status: notice.params.status === 'draft' ? 'draft' : 'visible'
  }),
  newDraftDefault: NONE,
  newPublished: (notice) =>
    notice.params.whenClause === 'category'
      ? { when: 'category', category: notice.params.category }
      : { when: 'now', category: '' },
  categoryPublishes: (notice) => ({ count: notice.params.count }),
  autoCategory: (notice) => ({ category: notice.params.category, closest: notice.params.closest }),
  autoCategoryNoMatch: (notice) => ({ category: notice.params.category }),
  unservedLocales: (notice, ctx) => ({ languages: languageList(notice.params.languages, ctx) }),
  storedUnservedLocales: (notice, ctx) => ({ languages: languageList(notice.params.languages, ctx) }),
  sortOrderAppended: (notice) => ({ category: notice.params.category }),
  sortOrderAppendedCategory: NONE,
  digitsId: (notice) => ({ id: notice.params.id, stored: notice.params.stored }),
  decimalComma: (notice) => ({ value: notice.params.value, number: notice.params.number }),
  scientificId: (notice) => ({ id: notice.params.external_id }),
  clearOnEmptyStored: (notice, ctx) => ({
    field: noticeFieldLabel(notice, ctx),
    token: QUESTION_INTERCHANGE_CLEAR_TOKEN
  })
};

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

/** The label of `name` by the kind of item. */
const NAME_KEYS: Readonly<Record<ItemKind, TranslationKey>> = {
  question: 'adminApp.questions.editor.fields.name',
  category: 'adminApp.questions.fields.name'
};

/** The parameters of a message that has none. */
function NONE(): Record<string, unknown> {
  return {};
}

/** A message, with its parameters when it has any. */
function message(ctx: ImportMessageContext, key: TranslationKey, params: Record<string, unknown>): string {
  return Object.keys(params).length ? ctx.t(key, params) : ctx.t(key);
}

/** A message with the location prefix of its column, or of its JSON path when it has no row. */
function located(
  text: string,
  { column, row, path }: { column?: string; row?: number; path?: ReadonlyArray<string | number> },
  { t }: ImportMessageContext
): string {
  if (column !== undefined) return t('adminApp.import.issue.atColumn', { column, message: text });
  if (row === undefined && path?.length)
    return t('adminApp.import.issue.atPath', { path: displayPath(path), message: text });
  return text;
}

/** A JSON path joined with `.`, its indices 1-based. */
function displayPath(path: ReadonlyArray<string | number>): string {
  return path.map((segment) => (typeof segment === 'number' ? segment + 1 : segment)).join('.');
}

/** One parameter of an issue. */
function param(issue: ImportIssue, name: string): unknown {
  return (issue.params as Record<string, unknown> | undefined)?.[name];
}

/** The last key of a path. */
function lastKey(path: ReadonlyArray<string | number>): string | undefined {
  return [...path].reverse().find((segment): segment is string => typeof segment === 'string');
}

/** The kind of item a path's collection names, else the context's. */
function kindOfPath(path: ReadonlyArray<string | number>, ctx: ImportMessageContext): ItemKind {
  if (path[0] === 'question_categories') return 'category';
  if (path[0] === 'questions') return 'question';
  return ctx.kind ?? 'question';
}

/** The kind of item a code's parameter names: a category, else a question. */
function itemKindOf(kind: unknown): ItemKind {
  return kind === 'category' ? 'category' : 'question';
}

/** An item named by its place in a JSON file, such as "item 3 of questions"; empty for a path without a position. */
function itemName(path: ReadonlyArray<string | number>, ctx: ImportMessageContext): string {
  const [collection, position] = path;
  if (typeof position !== 'number') return '';
  return sourceLocation({ position }, collection === 'question_categories' ? 'category' : 'question', ctx);
}

/** A language's name: the caller's name for it, else its name in the UI locale as `localeName` gives it. */
function languageName(code: string, ctx: Pick<ImportMessageContext, 'locale' | 'localeNames'>): string {
  return ctx.localeNames[code] || localeName(code, ctx.locale);
}

/** The readiness reasons of `not_ready` as one list. */
function reasonList(reasons: unknown, ctx: ImportMessageContext): string {
  return readinessReasonList(Array.isArray(reasons) ? (reasons as Array<ReadinessReason>) : [], {
    t: ctx.t,
    locale: ctx.locale,
    localeNames: ctx.localeNames,
    questionName: ctx.questionName ?? ((id) => id)
  });
}

/** The label of a field reference. */
function fieldLabel(ref: FieldRef, kind: ItemKind, ctx: ImportMessageContext): string {
  const { t } = ctx;
  switch (ref.at) {
    case 'choiceLabel':
      return t('adminApp.import.changes.choiceLabel', {
        choiceId: ref.choiceId,
        language: languageName(ref.locale, ctx)
      });
    case 'choiceValue':
      return t('adminApp.import.changes.choiceValue', { choiceId: ref.choiceId });
    case 'choiceOrder':
      return keyLabel('choices', kind, ctx);
    case 'locale':
      return t('adminApp.import.changes.fieldLocale', {
        field: keyLabel(ref.field, kind, ctx),
        language: languageName(ref.locale, ctx)
      });
    case 'path':
      return ref.path.length
        ? t('adminApp.import.changes.path', { field: keyLabel(ref.field, kind, ctx), path: ref.path.join('.') })
        : keyLabel(ref.field, kind, ctx);
    case 'field':
      return keyLabel(ref.field, kind, ctx);
  }
}

/** The label of an item key: its form label, else the key. */
function keyLabel(field: string, kind: ItemKind, { t }: ImportMessageContext): string {
  const key = field === 'name' ? NAME_KEYS[kind] : FIELD_KEYS[field];
  return key ? t(key) : field;
}

/** Whether an item key is a localized field. */
function isLocalized(field: string): boolean {
  return (QUESTION_TABLE_LOCALIZED_FIELDS as ReadonlyArray<string>).includes(field);
}

/** The field reference of a table column's header text: a dotted column, `<field>.<locale>` or an item key. */
function columnRef(column: string): FieldRef {
  const dotted = parseDottedColumn(column);
  if (dotted?.root === 'choices')
    return dotted.key === 'label'
      ? { at: 'choiceLabel', choiceId: dotted.choiceId, locale: dotted.locale }
      : { at: 'choiceValue', choiceId: dotted.choiceId };
  if (dotted) return { at: 'path', field: dotted.root, path: dotted.path };
  const [field, ...rest] = column.split('.');
  return isLocalized(field) && rest.length
    ? { at: 'locale', field, locale: rest.join('.') }
    : { at: 'field', field: column };
}

/** The labelled field of a clear refusal: from its column, else its JSON path. */
function issueFieldLabel(issue: ImportIssue, ctx: ImportMessageContext): string {
  const kind = kindOfPath(issue.path, ctx);
  if (issue.column !== undefined) return fieldLabel(columnRef(issue.column), kind, ctx);
  const keys =
    issue.path[0] === 'question_categories' || issue.path[0] === 'questions' ? issue.path.slice(2) : issue.path;
  const [field, next] = keys;
  if (typeof field !== 'string') return '';
  return fieldLabel(
    isLocalized(field) && typeof next === 'string' ? { at: 'locale', field, locale: next } : { at: 'field', field },
    kind,
    ctx
  );
}

/** The labelled field of a notice from its `ref` parameter. */
function noticeFieldLabel(notice: ImportNotice, ctx: ImportMessageContext): string {
  const ref = notice.params.ref as FieldRef | undefined;
  return ref ? fieldLabel(ref, ctx.kind ?? 'question', ctx) : '';
}
