/**
 * What the pages of the applications' texts do on the server: search the texts, read and save one, remove the texts of keys the apps no longer have, and read what an export and import of them works on. Each function takes the admin writer of the request, whose project is the adapter's.
 *
 * The catalogue of every shipped text stays here: a page is given only the texts it shows, and an import only those of its file.
 *
 * - `saveText`: `{ type: 'saved' }`, `fail(422, { type: 'invalid', errors })`, `fail(409, { type: 'changed', version })` when a text of the key was saved by somebody else since the form was loaded, `fail(404, { type: 'error', error })` for a key the apps do not have, or a refusal of `adminRpcFailure`.
 * - `removeUnusedTexts`: `{ type: 'removed', count }`, `fail(409, { type: 'changed' })` when they are not the ones that were shown, or a refusal.
 */

import { TEXT_FORMAT } from '@openvaa/app-shared';
import { error, fail } from '@sveltejs/kit';
import { TEXT_CATALOG } from 'virtual:openvaa/text-catalog';
import { z } from 'zod';
import { pagePermission } from '#lib/admin/features.ts';
import { changedTexts, expectedTexts, storedTextsOf } from '#lib/admin/texts/storedTexts.ts';
import { TEXT_QUERY } from '#lib/admin/texts/textQuery.ts';
import { appOfText, textProblems } from '#lib/admin/texts/textRules.ts';
import { pageCount } from '#lib/admin/utils/urlList.ts';
import { t } from '#lib/i18n/index.ts';
import { projectTextOf } from '#lib/i18n/projectText.ts';
import { adminRpcFailure, badInput, internalError } from './actionFailures';
import { mayRead } from './collectionPages';
import { jsonFieldOf } from './formFields';
import type { CatalogText } from '#lib/admin/texts/catalog.type.ts';
import type { StoredTexts } from '#lib/admin/texts/storedTexts.ts';
import type { TextQuery } from '#lib/admin/texts/textQuery.ts';
import type { TextApp, TextProblem } from '#lib/admin/texts/textRules.ts';
import type { TextImportContext } from '#lib/admin/texts/textTransfer.ts';
import type { AdminWriter, TextOverrides } from '#lib/api/adminWriter.ts';
import type { PageAccess } from './collectionPages';
import type { StoredReader } from './storedRows';
import type { CommitWriter } from './transferPages';

/** The writer's methods over texts. */
export type TextWriter = Pick<AdminWriter, 'getStoredCustomization' | 'saveTextOverrides'>;

/** One text in the list: an excerpt of what the apps show, written in `locale`, and in which of the project's languages the text is the project's own or breaks a rule. */
export type TextRow = {
  key: string;
  /** Null for a key the apps no longer have. */
  app: TextApp | null;
  text: string;
  locale: string;
  changed: Array<string>;
  broken: Array<string>;
};

/** What the list page loads. `page` is null when nothing was read, `error` true when the read failed. */
export type TextListData = {
  query: TextQuery;
  page: { rows: Array<TextRow>; total: number; pageCount: number; broken: number; unused: Array<string> } | null;
  error: boolean;
};

/** What the page of one text loads. */
export type TextData = {
  key: string;
  /** The shipped text; null for a key the apps no longer have. */
  text: CatalogText | null;
  /** The project's own texts the form is filled from, null where it has none, as JSON, which a save carries back. */
  version: string;
};

/** What is wrong with a text in one language. */
export type TextError = { locale: string; problems: Array<TextProblem> };

/** What a save of a text answers. */
export type TextReply =
  | { type: 'saved' }
  | { type: 'removed'; count: number }
  | { type: 'invalid'; errors: Array<TextError> }
  | { type: 'changed'; version?: string }
  | { type: 'error'; error: string };

const LOG_PREFIX = '[Admin App texts]';

/** How many texts one page of the list shows. */
const PAGE_SIZE = 50;

/** How many characters of a text the list shows, and how many of those come before what was searched for. */
const EXCERPT_LENGTH = 200;
const EXCERPT_LEAD = 60;

/** The longest form taken, in characters. */
const MAX_FORM_LENGTH = 200_000;

const ValuesSchema = z.record(z.string(), z.string());
const VersionSchema = z.record(z.string(), z.string().nullable());
const KeysSchema = z.array(z.string());

/**
 * Load one page of the list.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param params - The search parameters of the address.
 * @param locales - The project's locales, the default first.
 * @param uiLocale - The locale a text is shown in, unless the search finds it in another only.
 * @throws A 403 without the permission.
 */
export async function loadTexts(
  writer: TextWriter,
  access: PageAccess,
  params: URLSearchParams,
  locales: ReadonlyArray<string>,
  uiLocale: string
): Promise<TextListData> {
  const query = TEXT_QUERY.parse(params);
  if (!mayRead(access, pagePermission('AdminAppTexts'))) return { query, page: null, error: false };
  const stored = await readTexts(writer);
  if (!stored) return { query, page: null, error: true };

  const unused = unusedKeys(stored);
  const broken = new Map(
    Object.entries(stored).map(([key, own]) => [key, locales.filter((locale) => isBroken(key, own, locale))])
  );
  const keys = query.state === 'unused' ? unused : Object.keys(TEXT_CATALOG);
  const order = [uiLocale, ...locales.filter((locale) => locale !== uiLocale)];
  const sought = query.q && searchable(query.q);
  const found = keys.flatMap((key): Array<TextRow> => {
    const own = stored[key];
    const app = Object.hasOwn(TEXT_CATALOG, key) ? appOfText(key) : null;
    if (query.app && app !== query.app) return [];
    if (query.state === 'changed' && !locales.some((locale) => own?.[locale])) return [];
    if (query.state === 'broken' && !broken.get(key)?.length) return [];
    const texts = app ? order.map((locale) => visibleText(key, own, locale, locales)) : Object.entries(own);
    const shown =
      !sought || searchable(key).includes(sought) ? texts[0] : texts.find(([, text]) => matches(text, sought));
    if (!shown) return [];
    return [
      {
        key,
        app,
        locale: shown[0],
        text: excerptOf(shown[1], sought),
        changed: locales.filter((locale) => own?.[locale]),
        broken: broken.get(key) ?? []
      }
    ];
  });
  return {
    query,
    page: {
      rows: found.slice((query.page - 1) * PAGE_SIZE, query.page * PAGE_SIZE),
      total: found.length,
      pageCount: pageCount(found.length, PAGE_SIZE),
      broken: [...broken.values()].filter((each) => each.length > 0).length,
      unused
    },
    error: false
  };
}

/**
 * Load one text.
 * @param writer - The admin's writer.
 * @param access - See {@link PageAccess}.
 * @param key - The key the address names.
 * @param locales - The project's locales, the default first.
 * @returns The text, or null when nothing was read.
 * @throws A 403 without the permission, a 404 for a key that neither the apps nor the project have, a 500 for a failed read.
 */
export async function loadText(
  writer: TextWriter,
  access: PageAccess,
  key: string,
  locales: ReadonlyArray<string>
): Promise<TextData | null> {
  if (!mayRead(access, pagePermission('AdminAppTexts'))) return null;
  const stored = await readTexts(writer);
  if (!stored) error(500, t('error.500'));
  const text = shippedOf(key);
  const own = Object.hasOwn(stored, key) ? stored[key] : undefined;
  if (!text && !own) error(404, t('error.404'));
  return { key, text, version: versionOfText(own, text ? locales : Object.keys(own ?? {})) };
}

/**
 * Save one text: only the languages the form changes, against the texts it was loaded with. A text that breaks a rule is refused unless it is stored so already.
 * @param writer - The admin's writer.
 * @param key - The key the address names.
 * @param form - `values`, the edited texts by locale, and `expectedVersion`, the project's own texts the form was loaded with, both as JSON.
 * @param locales - The project's locales, the default first.
 */
export async function saveText(writer: TextWriter, key: string, form: FormData, locales: ReadonlyArray<string>) {
  const values = jsonFieldOf(form.get('values'), ValuesSchema, MAX_FORM_LENGTH);
  const expected = jsonFieldOf(form.get('expectedVersion'), VersionSchema, MAX_FORM_LENGTH);
  if (!values || !expected || !Object.keys(expected).every((locale) => locales.includes(locale))) return badInput();
  const text = shippedOf(key);
  if (!text) return fail(404, { type: 'error' as const, error: t('error.404') });

  const changes = changedTexts(text, expected, values);
  const errors = Object.entries(changes).flatMap(([locale, value]): Array<TextError> => {
    const problems = value === null ? [] : textProblems(value, locale, text);
    return problems.length > 0 ? [{ locale, problems }] : [];
  });
  if (errors.length > 0) return fail(422, { type: 'invalid' as const, errors });
  if (Object.keys(changes).length === 0) return { type: 'saved' as const };

  const outcome = await writer.saveTextOverrides({ [key]: expected }, { [key]: changes });
  switch (outcome.type) {
    case 'saved':
      return { type: 'saved' as const };
    case 'changed': {
      const stored = await readTexts(writer);
      if (!stored) return internalError(LOG_PREFIX, 'readTexts');
      return fail(409, { type: 'changed' as const, version: versionOfText(stored[key], Object.keys(expected)) });
    }
    default:
      return adminRpcFailure(outcome, LOG_PREFIX, 'saveText');
  }
}

/**
 * Remove the project's texts of keys the apps no longer have.
 * @param writer - The admin's writer.
 * @param form - `keys`, the keys that were shown, as JSON.
 */
export async function removeUnusedTexts(writer: TextWriter, form: FormData) {
  const keys = jsonFieldOf(form.get('keys'), KeysSchema);
  if (!keys || keys.length === 0) return badInput();
  const stored = await readTexts(writer);
  if (!stored) return internalError(LOG_PREFIX, 'readTexts');
  const unused = new Set(unusedKeys(stored));
  if (!keys.every((key) => unused.has(key))) return fail(409, { type: 'changed' as const });

  const outcome = await writer.saveTextOverrides(
    Object.fromEntries(keys.map((key) => [key, stored[key]])),
    Object.fromEntries(keys.map((key) => [key, expectedTexts(undefined, Object.keys(stored[key]))]))
  );
  switch (outcome.type) {
    case 'saved':
      return { type: 'removed' as const, count: keys.length };
    case 'changed':
      return fail(409, { type: 'changed' as const });
    default:
      return adminRpcFailure(outcome, LOG_PREFIX, 'removeUnusedTexts');
  }
}

/**
 * What reads the texts of an export, those of the apps the admin chose, or of an import, those its file names. Each is the project's own text, else the shipped one, in every language on its own; its version is the project's own texts of the key.
 * @param writer - The admin's writer.
 * @param locales - The project's locales, the default first.
 */
export function textReader(writer: TextWriter, locales: ReadonlyArray<string>): StoredReader {
  return async (request) => {
    const stored = await readTexts(writer);
    if (!stored) return { type: 'failure' };
    const keys =
      'options' in request
        ? Object.keys(TEXT_CATALOG).filter((key) => request.options.includes(appOfText(key)))
        : textKeysOf(request.patch).filter((key) => Object.hasOwn(TEXT_CATALOG, key));
    const items = keys.map((key) => ({
      item: {
        external_id: key,
        text: Object.fromEntries(locales.map((locale) => [locale, shownText(key, stored[key], locale)]))
      },
      updated_at: versionOfText(stored[key], locales)
    }));
    const context: TextImportContext = {
      texts: Object.fromEntries('patch' in request ? keys.map((key) => [key, TEXT_CATALOG[key]]) : []),
      total: Object.keys(TEXT_CATALOG).length
    };
    return {
      type: 'success',
      document: { format: TEXT_FORMAT.format, version: TEXT_FORMAT.version, texts: items.map(({ item }) => item) },
      stored: { items: { texts: items }, references: {}, context },
      unservedText: {},
      imageCount: 0
    };
  };
}

/**
 * Write an import's texts: those that differ from the shipped ones, against the project's own texts that the import was planned on.
 * @param writer - The admin's writer.
 * @param commit - The plan's commit.
 */
export async function importTexts(
  writer: TextWriter,
  { items, versions }: Parameters<CommitWriter>[0]
): ReturnType<CommitWriter> {
  const expected: TextOverrides = Object.fromEntries(
    versions.flatMap((version) =>
      'external_id' in version
        ? [[version.external_id, VersionSchema.parse(JSON.parse(version.updated_at ?? '{}'))]]
        : []
    )
  );
  const changes: TextOverrides = Object.fromEntries(
    items.texts.map(({ external_id: key, text }) => {
      const texts = (text ?? {}) as Record<string, string | undefined>;
      // A cell that was cleared returns the text to the shipped one, as an equal one does.
      const values = Object.fromEntries(Object.keys(expected[key]).map((locale) => [locale, texts[locale] ?? '']));
      return [key, changedTexts(TEXT_CATALOG[key], expected[key], values)];
    })
  );
  const outcome = await writer.saveTextOverrides(expected, changes);
  return outcome.type === 'saved' ? { type: 'imported', created: 0, updated: items.texts.length } : outcome;
}

/** The project's own texts, or null when they could not be read. */
async function readTexts(writer: TextWriter): Promise<StoredTexts | null> {
  const read = await writer.getStoredCustomization();
  return read.type === 'success' ? storedTextsOf(read.customization) : null;
}

function shippedOf(key: string): CatalogText | null {
  return Object.hasOwn(TEXT_CATALOG, key) ? TEXT_CATALOG[key] : null;
}

/** What people see in a locale, and the locale it is written in: the project's own text, for some keys also one in another language, else the shipped one. */
function visibleText(
  key: string,
  own: Readonly<Record<string, string>> | undefined,
  locale: string,
  locales: ReadonlyArray<string>
): [string, string] {
  const shown = projectTextOf(key, own, { locale, defaultLocale: locales[0], locales });
  return shown ? [shown.locale, shown.text] : [locale, shownText(key, own, locale)];
}

/** The text that is a locale's own: the project's, else the shipped one. */
function shownText(key: string, own: Readonly<Record<string, string>> | undefined, locale: string): string {
  return own?.[locale] ?? TEXT_CATALOG[key].shipped[locale] ?? '';
}

function isBroken(key: string, own: Readonly<Record<string, string>>, locale: string): boolean {
  const text = shippedOf(key);
  return !!text && !!own[locale] && textProblems(own[locale], locale, text).length > 0;
}

function unusedKeys(stored: StoredTexts): Array<string> {
  return Object.keys(stored).filter((key) => !Object.hasOwn(TEXT_CATALOG, key));
}

function versionOfText(own: Readonly<Record<string, string>> | undefined, locales: ReadonlyArray<string>): string {
  return JSON.stringify(expectedTexts(own, locales));
}

function textKeysOf(patch: object): Array<string> {
  const { texts } = patch as { texts: Array<{ item: { external_id: string } }> };
  return [...new Set(texts.map(({ item }) => item.external_id))];
}

/** Whether a text holds the search text, with its HTML tags or without them. */
function matches(text: string, sought: string): boolean {
  return [text, withoutTags(text)].some((each) => searchable(each).includes(sought));
}

/** The part of a text that the list shows: its words without HTML tags, from the start or from around what was searched for. */
function excerptOf(text: string, sought: string | undefined): string {
  const words = withoutTags(text).replace(/\s+/g, ' ').trim();
  const start = Math.max(0, (sought ? words.toLowerCase().indexOf(sought) : 0) - EXCERPT_LEAD);
  const end = start + EXCERPT_LENGTH;
  return `${start > 0 ? '…' : ''}${words.slice(start, end)}${end < words.length ? '…' : ''}`;
}

/** A text without its HTML tags, a space in place of each that ends a block. */
function withoutTags(text: string): string {
  return text.replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '');
}

/** A text as it is searched: in lower case, every apostrophe and white space alike, as they are typed or copied from a page. */
function searchable(text: string): string {
  return text.toLowerCase().replace(/''|’/g, "'").replace(/\s+/g, ' ').trim();
}
