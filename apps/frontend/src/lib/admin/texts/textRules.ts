import { TYPE } from '@formatjs/icu-messageformat-parser';
import { IntlMessageFormat } from 'intl-messageformat';
import { collectArguments } from '#lib/i18n/overrides.ts';
import type { CatalogText } from './catalog.type';

/**
 * What a project's own text must keep of the text it replaces, for the form, the import and the server alike: a text that breaks one of the rules would show nothing, the wrong thing or the shipped text.
 */

/**
 * What is wrong with a text.
 * - `syntax`: the braces, a choice or a number form cannot be read, at `position` of the text, from 1.
 * - `missingOther`: a choice has no `other` form.
 * - `missingParameters`, `unknownParameters`, `misusedParameters`: the parameters `names`, each in braces, that the text lacks, that the app does not give, and that are given a form their value does not have.
 * - `quoted`: a parameter is lacking because an apostrophe before its brace makes it plain text.
 * - `unknownTags`, `unbalancedTags`: the HTML tags `names` that the shipped text does not use, and those that are not closed.
 * - `tooLong`, `lineBreak`: what a mail does not take.
 */
export type TextProblem =
  | { code: 'syntax'; params: { position: number } }
  | { code: 'missingOther' | 'lineBreak'; params?: undefined }
  | {
      code:
        'missingParameters' | 'unknownParameters' | 'misusedParameters' | 'quoted' | 'unknownTags' | 'unbalancedTags';
      params: { names: string };
    }
  | { code: 'tooLong'; params: { max: number } };

/** The code of a {@link TextProblem}. */
export type TextProblemCode = TextProblem['code'];

/**
 * Check a project's own text against the shipped one.
 * @param text - The project's text.
 * @param locale - Its locale.
 * @param catalogText - The shipped text.
 * @returns What is wrong, in the order to say it; empty for a text that can be used.
 */
export function textProblems(text: string, locale: string, catalogText: CatalogText): Array<TextProblem> {
  const { shipped, plain, maxLength, singleLine } = catalogText;
  const problems: Array<TextProblem> = [];
  if (maxLength !== undefined && text.trim().length > maxLength)
    problems.push({ code: 'tooLong', params: { max: maxLength } });
  if (singleLine && /[\r\n]/.test(text.trim())) problems.push({ code: 'lineBreak' });

  const parsed = usageOf(text, locale, plain);
  if ('code' in parsed) return [...problems, parsed];
  const own = usageIn(catalogText, shipped[locale] === undefined ? Object.keys(shipped)[0] : locale);
  const all = Object.keys(shipped).map((code) => usageIn(catalogText, code));

  const missing = [...own.parameters.keys()].filter((name) => !parsed.parameters.has(name));
  const quoted = plain ? [] : missing.filter((name) => new RegExp(`'\\{\\s*${name}\\b`).test(text));
  const given = [...parsed.parameters];
  const unknown = given.filter(([name]) => !all.some(({ parameters }) => parameters.has(name)));
  const misused = given.filter(([name, type]) => {
    const shippedTypes = all.flatMap(({ parameters }) => parameters.get(name) ?? []);
    if (shippedTypes.length === 0) return false;
    const isDate = shippedTypes.some((used) => DATE_TYPES.has(used));
    if (isDate) return !DATE_TYPES.has(type);
    return DATE_TYPES.has(type) || (NUMBER_TYPES.has(type) && !shippedTypes.some((used) => NUMBER_TYPES.has(used)));
  });
  const knownTags = new Set(all.flatMap(({ tags }) => [...tags]));
  const unknownTags = [...parsed.tags].filter((tag) => !knownTags.has(tag));

  function add(code: Extract<TextProblem, { params: { names: string } }>['code'], names: ReadonlyArray<string>): void {
    if (names.length > 0) problems.push({ code, params: { names: names.join(', ') } });
  }
  add('quoted', inBraces(quoted));
  add('missingParameters', inBraces(missing.filter((name) => !quoted.includes(name))));
  add('unknownParameters', inBraces(unknown.map(([name]) => name)));
  add('misusedParameters', inBraces(misused.map(([name]) => name)));
  add('unknownTags', inTags(unknownTags));
  if (unknownTags.length === 0) add('unbalancedTags', inTags(unbalancedTags(text)));
  return problems;
}

/** What a text uses: its parameters, each with one type, a type that needs a value of its own kind before a plain one, and its HTML tags. */
type Usage = { parameters: ReadonlyMap<string, TYPE>; tags: ReadonlySet<string> };

/** HTML tags without an end. */
const VOID_TAGS: ReadonlySet<string> = new Set(['br', 'hr', 'img', 'wbr']);

/** The types that need a value of their own kind. */
const DATE_TYPES: ReadonlySet<TYPE> = new Set([TYPE.date, TYPE.time]);
const NUMBER_TYPES: ReadonlySet<TYPE> = new Set([TYPE.number, TYPE.plural]);

/**
 * The parameters that the shipped text uses in any language.
 * @param catalogText - The shipped text.
 */
export function parametersOf(catalogText: CatalogText): Array<string> {
  return [
    ...new Set(Object.keys(catalogText.shipped).flatMap((code) => [...usageIn(catalogText, code).parameters.keys()]))
  ];
}

/** What each shipped text uses, which a check of a whole sheet asks for again and again. */
const shippedUsage = new WeakMap<CatalogText, Record<string, Usage>>();

function usageIn(catalogText: CatalogText, locale: string): Usage {
  const known = shippedUsage.get(catalogText) ?? {};
  shippedUsage.set(catalogText, known);
  return (known[locale] ??= asUsage(usageOf(catalogText.shipped[locale] ?? '', locale, catalogText.plain)));
}

/** A shipped text always parses; one that does not is taken to use nothing. */
function asUsage(usage: Usage | TextProblem): Usage {
  return 'code' in usage ? { parameters: new Map(), tags: new Set() } : usage;
}

/** What a text uses, or why it cannot be read. */
function usageOf(text: string, locale: string, plain?: boolean): Usage | TextProblem {
  const tags = new Set([...text.matchAll(/<\/?([a-zA-Z][\w-]*)/g)].map(([, tag]) => tag.toLowerCase()));
  if (plain)
    return { parameters: new Map([...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => [name, TYPE.argument])), tags };
  try {
    const format = new IntlMessageFormat(text, locale, undefined, { ignoreTag: true });
    const parameters = collectArguments(format.getAst());
    format.format(Object.fromEntries([...parameters].map(([name, type]) => [name, sampleOf(type)])));
    return { parameters, tags };
  } catch (error) {
    if (error instanceof Error && error.message.includes('MISSING_OTHER_CLAUSE')) return { code: 'missingOther' };
    const position = (error as { location?: { start?: { offset?: number } } }).location?.start?.offset ?? 0;
    return { code: 'syntax', params: { position: position + 1 } };
  }
}

/** A value of the kind a parameter takes. */
function sampleOf(type: TYPE): unknown {
  if (DATE_TYPES.has(type)) return new Date(0);
  return NUMBER_TYPES.has(type) ? 1 : 'x';
}

/** The tags that are opened and not closed in order, or closed and not opened. */
function unbalancedTags(text: string): Array<string> {
  const open: Array<string> = [];
  const wrong = new Set<string>();
  for (const [, slash, name] of text.matchAll(/<(\/?)([a-zA-Z][\w-]*)[^<>]*>/g)) {
    const tag = name.toLowerCase();
    if (VOID_TAGS.has(tag)) continue;
    if (!slash) open.push(tag);
    else if (open.at(-1) === tag) open.pop();
    else wrong.add(tag);
  }
  return [...new Set([...open, ...wrong])];
}

function inBraces(names: ReadonlyArray<string>): Array<string> {
  return names.map((name) => `{${name}}`);
}

function inTags(names: ReadonlyArray<string>): Array<string> {
  return names.map((name) => `<${name}>`);
}

/** The apps a text belongs to, in the order they are listed. `mail`: the account mails. `extension`: a deployment's own additions. */
export const TEXT_APPS = ['voter', 'contestant', 'admin', 'mail', 'extension'] as const;

/** One of {@link TEXT_APPS}. */
export type TextApp = (typeof TEXT_APPS)[number];

/**
 * Which app a text belongs to, by its key. A text that several apps share counts as the Voter App's.
 * @param key - The text's key.
 */
export function appOfText(key: string): TextApp {
  const [prefix] = key.split('.');
  switch (prefix) {
    case 'adminApp':
      return 'admin';
    case 'contestantApp':
      return 'contestant';
    case 'accountAccess':
      return 'mail';
    case 'ext':
      return 'extension';
    default:
      return 'voter';
  }
}
