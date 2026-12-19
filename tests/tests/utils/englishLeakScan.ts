/**
 * The English-leak scan: fails when a page rendered in a non-English locale shows an English catalogue string that the locale translates differently.
 *
 * Catalogue parity and the source guards see the files; they cannot see `t()` resolving to English at runtime, or English text thrown by code and shown as it is. Only the rendered page shows either.
 *
 * ## What counts as UI text
 *
 * - **Sources on the page:** every visible text node and the `aria-label`, `title`, `placeholder` and `alt` values, each whitespace-normalised, except what lies inside an element whose `data-testid` the caller names as a data region (table data cells, question and category names, field values). Data is not UI text: a seeded English name is not a leak.
 * - **Catalogue values compared:** the messages under the scanned namespaces (by default `adminApp.`, `common.`, `error.` and `components.`) whose value holds no placeholder and no HTML tag, each compared with the page's strings as a whole.
 * - **A leak:** a string equal to the English value at a key whose value in the locale differs, unless the string is itself a value of the locale's catalogue or is listed in {@link SEED_TEXT_ALLOWLIST}; and, in any locale but English, one of the fixed English fallbacks code can show without the catalogue (`Not found`, `Internal server error`, `Unknown error`, `Error: <status>`). A string with fewer than two letters is never a leak.
 */

import { expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { messagesOf } from './messages';
import { TESTS_DIR } from './testsDir';
import { MESSAGES_RELATIVE_PATH } from '../support/preflight';
import type { Page } from '@playwright/test';

/** The message catalogue directory, one folder per locale. */
const MESSAGES_DIR = path.join(TESTS_DIR, '../..', MESSAGES_RELATIVE_PATH);

/** The locale whose values are compared against. */
export const ENGLISH_LOCALE = 'en';

/** The catalogue namespaces the Admin App renders, scanned by default. */
export const DEFAULT_SCANNED_NAMESPACES: ReadonlyArray<string> = ['adminApp.', 'common.', 'error.', 'components.'];

/** English fallbacks code can show without the catalogue; each is a leak in every other locale. */
const FIXED_FALLBACKS: ReadonlyArray<string | RegExp> = [
  'Not found',
  'Internal server error',
  'Unknown error',
  /^Error: \d{3}$/
];

/**
 * Strings that seed data renders and that coincide with a scanned English catalogue value, each with the reason it is data rather than UI text. An entry is added only when a scan of a correct page has shown the collision.
 */
export const SEED_TEXT_ALLOWLIST: ReadonlyArray<string> = [];

/** Two catalogues flattened to dotted keys: the English one and the scanned locale's. */
export interface LeakCatalogue {
  readonly en: Readonly<Record<string, string>>;
  readonly locale: Readonly<Record<string, string>>;
}

/** One English string found on a page, with the catalogue key it is the English value of; a fixed fallback has no key. */
export interface EnglishLeak {
  readonly text: string;
  readonly key?: string;
}

/** Options of {@link findEnglishLeaks}. */
export interface FindEnglishLeaksOptions {
  /** The key prefixes scanned. @default DEFAULT_SCANNED_NAMESPACES */
  readonly namespaces?: ReadonlyArray<string>;
  /** The catalogues to compare, instead of those read from the messages directory. */
  readonly catalogue?: LeakCatalogue;
  /** Strings never reported. @default SEED_TEXT_ALLOWLIST */
  readonly allowlist?: ReadonlyArray<string>;
}

/** Options of {@link expectNoEnglishLeak}. */
export interface ExpectNoEnglishLeakOptions extends FindEnglishLeaksOptions {
  /** The test ids of the page's data regions; nothing inside an element carrying one is scanned. */
  readonly dataRegionTestIds?: ReadonlyArray<string>;
}

/**
 * Fail if the page shows an English catalogue string its locale translates differently, or a fixed English fallback, as visible text or as an `aria-label`, `title`, `placeholder` or `alt` value.
 *
 * @param page - The page, rendered and settled in `locale`.
 * @param locale - The locale the page was opened in.
 * @param label - Names the page in the failure message.
 * @param options - The page's data regions by test id, and the options of {@link findEnglishLeaks}.
 */
export async function expectNoEnglishLeak(
  page: Page,
  locale: string,
  label: string,
  options: ExpectNoEnglishLeakOptions = {}
): Promise<void> {
  const strings = await page.evaluate((dataRegionTestIds) => {
    const found: Array<string> = [];
    const skipTags = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
    const attributes = ['aria-label', 'title', 'placeholder', 'alt'];
    const excluded = new Set(dataRegionTestIds);

    function scanned(element: Element): boolean {
      if (skipTags.has(element.tagName)) return false;
      if (typeof element.checkVisibility === 'function' && !element.checkVisibility()) return false;
      for (let node: Element | null = element; node; node = node.parentElement) {
        const testId = node.getAttribute('data-testid');
        if (testId && excluded.has(testId)) return false;
      }
      return true;
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (parent && scanned(parent) && node.nodeValue) found.push(node.nodeValue);
    }
    for (const element of Array.from(document.body.querySelectorAll('*'))) {
      if (!scanned(element)) continue;
      for (const attribute of attributes) {
        const value = element.getAttribute(attribute);
        if (value) found.push(value);
      }
    }
    return found;
  }, options.dataRegionTestIds ?? []);

  expect(strings.length, `the English-leak scan of "${label}" read no text`).toBeGreaterThan(0);
  const leaks = findEnglishLeaks(strings, locale, options);
  const report = leaks.map(
    ({ text, key }) => `  - "${text}"${key ? ` (the English value of ${key})` : ' (a fixed English fallback)'}`
  );
  expect(
    leaks,
    `"${label}" in ${locale} shows English text the ${locale} catalogue translates differently:\n${report.join('\n')}`
  ).toEqual([]);
}

/**
 * The strings among `strings` that are English catalogue text the locale translates differently, or a fixed English fallback.
 *
 * @param strings - Strings shown on a page, in any order; each is normalised before it is compared.
 * @param locale - The locale the page was rendered in.
 * @param options - The namespaces scanned, injected catalogues and the allowlist.
 * @returns One entry per leaking string, in the order given, each string once.
 */
export function findEnglishLeaks(
  strings: ReadonlyArray<string>,
  locale: string,
  options: FindEnglishLeaksOptions = {}
): Array<EnglishLeak> {
  if (locale === ENGLISH_LOCALE) return [];
  const namespaces = options.namespaces ?? DEFAULT_SCANNED_NAMESPACES;
  const allowlist = new Set((options.allowlist ?? SEED_TEXT_ALLOWLIST).map(normalise));
  const en = options.catalogue?.en ?? readCatalogue(ENGLISH_LOCALE);
  const translated = options.catalogue?.locale ?? readCatalogue(locale);

  const localeValues = new Set(Object.values(translated).map(normalise));
  const englishOnly = new Map<string, string>();
  for (const [key, value] of Object.entries(en)) {
    if (!namespaces.some((namespace) => key.startsWith(namespace))) continue;
    if (value.includes('{') || value.includes('<')) continue;
    const english = normalise(value);
    const local = translated[key];
    if (local === undefined || normalise(local) === english) continue;
    if (!englishOnly.has(english)) englishOnly.set(english, key);
  }

  const leaks: Array<EnglishLeak> = [];
  const seen = new Set<string>();
  for (const raw of strings) {
    const text = normalise(raw);
    if (seen.has(text) || !hasTwoLetters(text) || allowlist.has(text)) continue;
    seen.add(text);
    if (FIXED_FALLBACKS.some((fallback) => (typeof fallback === 'string' ? fallback === text : fallback.test(text)))) {
      leaks.push({ text });
      continue;
    }
    const key = englishOnly.get(text);
    if (key !== undefined && !localeValues.has(text)) leaks.push({ text, key });
  }
  return leaks;
}

/** Collapse runs of whitespace into one space and trim. */
function normalise(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Whether a string has at least two letters. */
function hasTwoLetters(text: string): boolean {
  return (text.match(/\p{L}/gu) ?? []).length >= 2;
}

const readCatalogues = new Map<string, Readonly<Record<string, string>>>();

/** Every string message of a locale's catalogue files, by dotted key. Each file's namespace is its name. */
function readCatalogue(locale: string): Readonly<Record<string, string>> {
  const cached = readCatalogues.get(locale);
  if (cached) return cached;
  const dir = path.join(MESSAGES_DIR, locale);
  const messages: Record<string, string> = {};
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const file = name.slice(0, -'.json'.length);
    flattenMessages(messagesOf(file, locale), file, messages);
  }
  if (Object.keys(messages).length < 400)
    throw new Error(`englishLeakScan: ${dir} holds only ${Object.keys(messages).length} messages`);
  readCatalogues.set(locale, messages);
  return messages;
}

/** Add every string message of a catalogue object to `into`, by dotted key; variant messages (arrays and objects with `match`, `selectors` or `declarations`) are not plain strings and are left out. */
function flattenMessages(node: unknown, prefix: string, into: Record<string, string>): void {
  if (typeof node === 'string') {
    if (prefix) into[prefix] = node;
    return;
  }
  if (node === null || typeof node !== 'object' || Array.isArray(node)) return;
  if ('declarations' in node || 'selectors' in node || 'match' in node) return;
  for (const [segment, value] of Object.entries(node as Record<string, unknown>)) {
    flattenMessages(value, prefix ? `${prefix}.${segment}` : segment, into);
  }
}
