import { INTERCHANGE_CLEAR_TOKEN, namedColumn } from '@openvaa/app-shared';
import { localeName } from '#lib/admin/utils/localeNames.ts';
import type { ImportSource, InterchangeCollection, InterchangeErrorCode } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';
import type { FieldChange, FieldRef } from './fieldChanges';
import type { OwnMessage, TransferDescription, TransferSentences } from './importDescription.type';
import type { ImportIssue, ImportNotice, SharedNoticeCode } from './importPlan.type';
import type { ImportFileRead } from './readImportFile';

/**
 * The only place an import's codes become words: each issue, notice and commit refusal is worded by its code alone, its parameters mapped onto its message's placeholders one code at a time, and values from the file reach a message only as parameters, never as a key. The description of the import gives the words that name its collections and the messages of its own codes.
 */

/** What the import's messages are written with. */
export type ImportMessageContext = {
  /** The translation function. */
  t: (key: TranslationKey, params?: Record<string, unknown>) => string;
  /** The UI locale, whose conjunction joins lists. */
  locale: string;
  /** The name of each project locale by its code; a locale with no name here is named in the UI locale. */
  localeNames: Readonly<Record<string, string>>;
  /** The import whose rows are worded. */
  description: Pick<TransferDescription, 'format' | 'texts'>;
  /** The kind of row a field belongs to when the message cannot tell it from a path; by default the format's last. */
  kind?: string;
};

/** The message parameters of one issue or notice. */
type ParamsOf<TValue> = (value: TValue, ctx: ImportMessageContext) => Record<string, unknown>;

/**
 * The sentence of an import issue, with its location: `Column {column}: …` when it has a column, `At {path}: …` for a JSON issue with a path (indices 1-based), else the message alone. A code without a message is worded `issues.unknown`.
 * @param issue - The issue.
 * @param ctx - The translation function, the UI locale and the locale names.
 * @returns The sentence.
 */
export function issueMessage(issue: ImportIssue, ctx: ImportMessageContext): string {
  const { issues, sentences } = ctx.description.texts;
  const own = ownMessage(issues, issue.code, issue, ctx);
  if (own !== undefined) return located(own, issue, ctx);
  if (!Object.hasOwn(ISSUE_PARAMS, issue.code)) return located(ctx.t('adminApp.import.issues.unknown'), issue, ctx);
  const code = issue.code as InterchangeErrorCode;
  const key: TranslationKey = isSentence(sentences, code) ? sentences[code] : `adminApp.import.issues.${code}`;
  return located(message(ctx, key, ISSUE_PARAMS[code](issue, ctx)), issue, ctx);
}

/**
 * The sentence of an import notice, with `Column {column}: …` when it concerns a column.
 * @param notice - The notice.
 * @param ctx - The translation function, the UI locale and the locale names.
 * @returns The sentence.
 */
export function noticeMessage(notice: ImportNotice, ctx: ImportMessageContext): string {
  const { notices, sentences } = ctx.description.texts;
  const own = ownMessage(notices, notice.code, notice, ctx);
  if (own !== undefined) return located(own, notice, ctx);
  if (!Object.hasOwn(NOTICE_PARAMS, notice.code)) return located(ctx.t('adminApp.import.issues.unknown'), notice, ctx);
  const code = notice.code as SharedNoticeCode;
  const key: TranslationKey = isSentence(sentences, code) ? sentences[code] : `adminApp.import.notices.${code}`;
  return located(message(ctx, key, NOTICE_PARAMS[code](notice, ctx)), notice, ctx);
}

/**
 * The message key of a commit refusal, chosen by the reply's type alone, so no database text can reach the page.
 * @param type - The refusal: `stale`, `refusedInvalid`, `forbidden`, `failed` or one of the description's own.
 * @param texts - The words of the import.
 * @returns The key; the one of `stale` takes the `count` of the reply.
 */
export function commitRefusalKey(
  type: string,
  { sentences, refusals = {} }: Pick<TransferDescription['texts'], 'sentences' | 'refusals'>
): TranslationKey {
  if (Object.hasOwn(refusals, type)) return refusals[type];
  switch (type) {
    case 'stale':
      return sentences.stale;
    case 'refusedInvalid':
      return sentences.refusedInvalid;
    case 'forbidden':
      return sentences.refusedForbidden;
    case 'failed':
      return 'adminApp.import.commit.failed';
    default:
      throw new Error(`Unknown commit refusal: ${type}`);
  }
}

/**
 * The label of one changed value in the change table: a localized value as `{field} ({language})`, a choice's label or value by the choice's id, a dotted key path as `{field}: {path}`, and any other field by its form label.
 * @param change - The change.
 * @param ctx - The translation function, the locale names and the kind of the item, which names its `name` field.
 * @returns The label.
 */
export function changeLabel(change: FieldChange, ctx: ImportMessageContext): string {
  return fieldLabel(change.ref, kindOf(ctx), ctx);
}

/**
 * The file line of a parsed file: its name with its file format and JSON version, its CSV separator and number of rows, or the number of rows of an XLSX workbook.
 * @param read - The facts of the parsed file.
 * @param ctx - The translation function.
 * @returns The sentence.
 */
export function fileLine(
  read: Pick<Extract<ImportFileRead, { type: 'parsed' }>, 'fileName' | 'fileFormat' | 'version' | 'separator' | 'rows'>,
  ctx: ImportMessageContext
): string {
  const { t } = ctx;
  if (read.fileFormat === 'json')
    return t('adminApp.import.file.readJson', { fileName: read.fileName, version: read.version });
  if (read.fileFormat === 'xlsx')
    return t('adminApp.import.file.readXlsx', { fileName: read.fileName, rows: read.rows });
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
 * Where an item is in the file: its sheet and row in a workbook of several sheets, its row in another table file, else its 1-based item number and collection in a JSON file.
 * @param source - The item's table row, if any, and its position in its collection.
 * @param kind - The kind of item, which names the collection.
 * @param ctx - The translation function.
 * @returns The location, such as "row 4" or "item 3 of questions".
 */
export function sourceLocation(
  source: Pick<ImportSource, 'row' | 'position' | 'place'>,
  kind: string,
  { t, description }: ImportMessageContext
): string {
  if (source.place) return t('adminApp.import.row.locationSheet', source.place);
  if (source.row !== undefined) return t('adminApp.import.row.locationTable', { row: source.row });
  return t('adminApp.import.row.locationJson', {
    position: source.position + 1,
    collection: t(description.texts.kinds[kind].collection)
  });
}

/**
 * The refusal of an export or an import check whose stored rows the interchange format cannot carry: how many rows of each kind, and why.
 * @param items - The refused rows' kinds and issue codes.
 * @param ctx - The translation function, the UI locale and the locale names.
 * @returns The sentence.
 */
export function refusedRowsMessage(
  items: ReadonlyArray<{ kind: string; code: string }>,
  ctx: ImportMessageContext
): string {
  const { t } = ctx;
  const { kinds } = ctx.description.texts;
  const groups = Object.entries(kinds)
    .map(([kind, { refused }]) => ({ refused, count: items.filter((item) => item.kind === kind).length }))
    .filter(({ count }) => count > 0)
    .map(({ refused, count }) => t(refused, { count }));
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
 * The parameters of each issue's message, from the parameters the format's reading and the planner give it. Every code is listed, so a new code fails to compile until it is mapped.
 */
const ISSUE_PARAMS: Readonly<Record<InterchangeErrorCode, ParamsOf<ImportIssue>>> = {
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
  cell_not_allowed_for_kind: (issue) => ({ kind: param(issue, 'kind') }),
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
  near_clear_token: () => ({ token: INTERCHANGE_CLEAR_TOKEN })
};

/** The parameters of each notice's message. Every code is listed, so a new code fails to compile until it is mapped. */
const NOTICE_PARAMS: Readonly<Record<SharedNoticeCode, ParamsOf<ImportNotice>>> = {
  emptyOverStored: (notice, ctx) => ({
    field: noticeFieldLabel(notice, ctx),
    token: INTERCHANGE_CLEAR_TOKEN
  }),
  unservedLocales: (notice, ctx) => ({ languages: languageList(notice.params.languages, ctx) }),
  storedUnservedLocales: (notice, ctx) => ({ languages: languageList(notice.params.languages, ctx) }),
  digitsId: (notice) => ({ id: notice.params.id, stored: notice.params.stored }),
  decimalComma: (notice) => ({ value: notice.params.value, number: notice.params.number }),
  scientificId: (notice) => ({ id: notice.params.external_id }),
  skippedSheets: (notice, ctx) => ({
    sheets: new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(notice.params.sheets as Array<string>)
  }),
  clearOnEmptyStored: (notice, ctx) => ({
    field: noticeFieldLabel(notice, ctx),
    token: INTERCHANGE_CLEAR_TOKEN
  }),
  linksKept: linksParams,
  linksRemoved: linksParams
};

/** The parameters of a notice about links: their field, and the external ids of the rows they lead to. */
function linksParams(notice: ImportNotice, ctx: ImportMessageContext): Record<string, unknown> {
  return {
    field: noticeFieldLabel(notice, ctx),
    ids: new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(notice.params.ids as Array<string>)
  };
}

/** The parameters of a message that has none. */
function NONE(): Record<string, unknown> {
  return {};
}

/** A message, with its parameters when it has any. */
function message(ctx: ImportMessageContext, key: TranslationKey, params: Record<string, unknown>): string {
  return Object.keys(params).length ? ctx.t(key, params) : ctx.t(key);
}

/** The words of a code of the description's own, or `undefined` when it is not one. */
function ownMessage<TValue>(
  own: Readonly<Record<string, OwnMessage<TValue>>> | undefined,
  code: string,
  value: TValue,
  ctx: ImportMessageContext
): string | undefined {
  if (!own || !Object.hasOwn(own, code)) return undefined;
  const { key, params } = own[code];
  return message(ctx, key, params?.(value, ctx) ?? {});
}

/** Whether a code is worded by a sentence that names the collections. */
function isSentence(sentences: TransferSentences, code: string): code is keyof TransferSentences {
  return Object.hasOwn(sentences, code);
}

/** A message with the location prefix of its column, with its sheet when it names one, or of its JSON path when it has no row. */
function located(
  text: string,
  {
    column,
    row,
    path,
    params
  }: {
    column?: string;
    row?: number;
    path?: ReadonlyArray<string | number>;
    params?: Readonly<Record<string, unknown>>;
  },
  { t }: ImportMessageContext
): string {
  if (typeof params?.sheet === 'string' && column !== undefined)
    return t('adminApp.import.issue.atSheetColumn', { sheet: params.sheet, column, message: text });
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

/** The collection a path names. */
function collectionOf(
  path: ReadonlyArray<string | number>,
  ctx: ImportMessageContext
): InterchangeCollection | undefined {
  const { collections } = ctx.description.format;
  const [name] = path;
  return typeof name === 'string' && Object.hasOwn(collections, name) ? collections[name] : undefined;
}

/** The kind of row the context is about, by default the format's last. */
function kindOf({ kind, description }: ImportMessageContext): string {
  return kind ?? Object.values(description.format.collections).at(-1)!.kind;
}

/** An item named by its place in a JSON file, such as "item 3 of questions"; empty for a path without a position. */
function itemName(path: ReadonlyArray<string | number>, ctx: ImportMessageContext): string {
  const position = path[1];
  if (typeof position !== 'number') return '';
  return sourceLocation({ position }, collectionOf(path, ctx)?.kind ?? kindOf(ctx), ctx);
}

/** A language's name: the caller's name for it, else its name in the UI locale as `localeName` gives it. */
function languageName(code: string, ctx: Pick<ImportMessageContext, 'locale' | 'localeNames'>): string {
  return ctx.localeNames[code] || localeName(code, ctx.locale);
}

/**
 * The label of a table column, as the change table labels what it holds.
 * @param text - The column's header text.
 * @param ctx - The translation function, the locale names and the kind of the item.
 */
export function columnLabel(text: string, ctx: ImportMessageContext): string {
  return fieldLabel(columnRef(text, ctx), kindOf(ctx), ctx);
}

/** The label of a field reference. */
function fieldLabel(ref: FieldRef, kind: string, ctx: ImportMessageContext): string {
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
    case 'record':
      return t('adminApp.import.changes.record', {
        field: keyLabel(ref.field, kind, ctx),
        number: ref.index + 1,
        member: keyLabel(`${ref.field}.${ref.member}`, kind, ctx)
      });
    case 'answer':
      return ref.locale === undefined
        ? t('adminApp.import.changes.answer', { question: ref.question })
        : t('adminApp.import.changes.answerInfo', {
            question: ref.question,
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

/** The label of an item key, else the key. */
function keyLabel(field: string, kind: string, { t, description }: ImportMessageContext): string {
  const key = description.texts.fieldLabel(field, kind);
  return key ? t(key) : field;
}

/** The field reference of a table column's header text: a dotted column, `<field>.<locale>` or an item key. */
function columnRef(text: string, { description }: ImportMessageContext): FieldRef {
  const column = namedColumn(description.format.table, text);
  if (column?.kind === 'localized') return { at: 'locale', field: column.field, locale: column.locale };
  if (column?.kind === 'record')
    return { at: 'record', field: column.field, index: column.index, member: column.member };
  if (column?.kind === 'answer')
    return { at: 'answer', field: column.field, question: column.question, locale: column.locale };
  if (column?.kind !== 'path') return { at: 'field', field: text };
  const { dotted } = column;
  if (dotted.choiceId === undefined) return { at: 'path', field: dotted.root, path: dotted.path };
  return dotted.key === 'label'
    ? { at: 'choiceLabel', choiceId: dotted.choiceId, locale: dotted.locale }
    : { at: 'choiceValue', choiceId: dotted.choiceId };
}

/** The labelled field of a clear refusal: from its column, else its JSON path. */
function issueFieldLabel(issue: ImportIssue, ctx: ImportMessageContext): string {
  const collection = collectionOf(issue.path, ctx);
  const kind = collection?.kind ?? kindOf(ctx);
  if (issue.column !== undefined) return fieldLabel(columnRef(issue.column, ctx), kind, ctx);
  const [field, next, member] = collection ? issue.path.slice(2) : issue.path;
  if (typeof field !== 'string') return '';
  if (typeof next === 'number' && typeof member === 'string' && collection?.recordKeys.includes(field))
    return fieldLabel({ at: 'record', field, index: next, member }, kind, ctx);
  const isLocalized = ctx.description.format.table.localized.includes(field);
  return fieldLabel(
    isLocalized && typeof next === 'string' ? { at: 'locale', field, locale: next } : { at: 'field', field },
    kind,
    ctx
  );
}

/** The labelled field of a notice from its `ref` parameter. */
function noticeFieldLabel(notice: ImportNotice, ctx: ImportMessageContext): string {
  const ref = notice.params.ref as FieldRef | undefined;
  return ref ? fieldLabel(ref, kindOf(ctx), ctx) : '';
}
