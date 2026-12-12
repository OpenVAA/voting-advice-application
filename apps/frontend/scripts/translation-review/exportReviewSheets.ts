/**
 * Export the review sheet of one locale: every Finnish or Swedish string in the review's scope, with its English source, where the candidate sees it, its width limit and its notes, as a CSV for the reviewers and a JSON twin that keeps the rows as exported.
 *
 * Run it from `apps/frontend`:
 *
 *   yarn workspace @openvaa/frontend translation-review:export --locale fi --out <dir> [--since <rev>] [--shortened <file.md>] [--widths <file.json>]
 *
 * A relative path is resolved against `apps/frontend`, the directory `yarn workspace` runs the script in; pass absolute paths from elsewhere. `--shortened` is a markdown file holding either the single line `none` or a table with the header `| key | locale | old | new | why |`, its separator row and one row per string shortened to fit a phone width (`|` in a text written `\|`). `--widths` is a JSON file `{ viewportWidth, measuredAt, kinds: { button|tab|radio|h1: { boxPx, avgGlyphPx } } }` of measured label boxes. Any other shape of either exits with 2. `--since` names the git revision the Admin App drafts are read against: the Admin App strings added or changed since it form the sheet's section 3, and a revision git does not know exits with 2. Without it the sheet has no section 3.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ReviewInputError, writeCsv } from './csv.ts';
import { buildKeyUsage, WIDTH_KINDS } from './keyUsage.ts';
import {
  ADMIN_FILE_PREFIX,
  CONTESTANT_FILE_PREFIX,
  FLOW_ORDER,
  MAIL_NAMES,
  READ_FIRST_KEY_PREFIXES,
  READ_FIRST_KEYS,
  READ_FIRST_MAILS,
  REVIEW_LOCALES,
  SECTIONS,
  SHARED_FILES,
  VOTER_SV_KEYS
} from './reviewScope.ts';
import {
  ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
  ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
  ADMIN_RECOVERY_MAIL_TEMPLATES,
  ADMIN_SIGN_IN_MAIL_TEMPLATES,
  RECOVERY_MAIL_TEMPLATES,
  REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES,
  SIGN_IN_MAIL_TEMPLATES
} from '../../../supabase/supabase/functions/_shared/mailTemplates.ts';
import { collectStrings } from '../i18n/messageCatalog.ts';
import type { KeyUsage, WidthKind } from './keyUsage.ts';
import type { ReviewLocale, Section } from './reviewScope.ts';

/** `apps/frontend`. */
const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The mails' sentences by the name of their constant, then by locale and part. */
export type MailTemplates = Readonly<
  Record<string, Readonly<Partial<Record<string, Readonly<Record<string, string>>>>>>
>;

/** The sentences of every mail the account functions send. */
export const MAIL_TEMPLATES: MailTemplates = {
  SIGN_IN_MAIL_TEMPLATES,
  RECOVERY_MAIL_TEMPLATES,
  ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
  ADMIN_SIGN_IN_MAIL_TEMPLATES,
  ADMIN_RECOVERY_MAIL_TEMPLATES,
  ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
  REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES
};

/** The columns of a sheet, in order. */
export const COLUMNS = [
  'section',
  'id',
  'key',
  'en',
  'current',
  'where shown',
  'width limit',
  'note',
  'corrected',
  'reviewer comment'
] as const;

/** One row of a review sheet. */
export interface ReviewRow {
  /** `catalogue:<locale>/<file>#<key>`, a plural variant's suffix included, or `mail:<constant>.<locale>.<part>`. */
  id: string;
  key: string;
  en: string;
  current: string;
  whereShown: string;
  widthLimit: string;
  note: string;
  corrected: string;
  reviewerComment: string;
  section: Section;
}

/** One string shortened to fit a phone width. */
export interface ShortenedEntry {
  key: string;
  locale: 'en' | 'fi' | 'sv';
  old: string;
  new: string;
  why: string;
}

/** Measured label boxes at a phone width. */
export interface Widths {
  viewportWidth: number;
  measuredAt: string;
  kinds: Partial<Record<WidthKind, { boxPx: number; avgGlyphPx: number }>>;
}

/** Options for {@link buildReviewRows}. */
export interface BuildReviewRowsOptions {
  locale: ReviewLocale;
  /** `apps/frontend/messages`. */
  messagesDir: string;
  mailTemplates: MailTemplates;
  keyUsage: KeyUsage;
  /** The Admin App keys, plural variant suffix included, added or changed since the draft base. */
  draftKeys: ReadonlySet<string>;
  shortened?: ReadonlyArray<ShortenedEntry>;
  widths?: Widths;
}

/** A row with what orders it. */
interface Ranked {
  row: ReviewRow;
  rank: number;
  order: number;
}

/**
 * Build the rows of a locale's sheet, ordered by section, then by the candidate's flow, then by key.
 * @param options - See {@link BuildReviewRowsOptions}.
 * @returns The rows.
 */
export function buildReviewRows({
  locale,
  messagesDir,
  mailTemplates,
  keyUsage,
  draftKeys,
  shortened = [],
  widths
}: BuildReviewRowsOptions): Array<ReviewRow> {
  assertReviewLocale(locale);
  const ranked: Array<Ranked> = [];
  const localeDir = path.join(messagesDir, locale);
  for (const file of fs
    .readdirSync(localeDir)
    .filter((name) => name.endsWith('.json'))
    .sort()) {
    const en = new Map(readStrings(path.join(messagesDir, 'en', file)));
    for (const [key, current] of readStrings(path.join(localeDir, file))) {
      const base = key.split('#')[0];
      const use = keyUsage.usageOf(base);
      const section = sectionOf(file, key, use.contestantApp, locale, draftKeys);
      if (!section) continue;
      const kind = use.widthKind && widths?.kinds[use.widthKind];
      const shortenedEntry = shortened.find((entry) => entry.key === base && entry.locale === locale);
      const notes = [
        isReadFirst(base) ? 'read first' : '',
        shortenedEntry ? `shortened to fit 320 px; was: ${shortenedEntry.old}` : '',
        en.has(key) ? '' : 'no en source: the key is missing from the en catalogue'
      ];
      ranked.push({
        row: {
          id: `catalogue:${locale}/${file}#${key}`,
          key: base,
          en: en.get(key) ?? '',
          current,
          whereShown: use.whereShown,
          widthLimit:
            kind && widths
              ? `${use.widthKind} at ${widths.viewportWidth} px: wraps between words; one word must fit about ${Math.floor(kind.boxPx / kind.avgGlyphPx)} characters`
              : '',
          note: notes.filter(Boolean).join('; '),
          corrected: '',
          reviewerComment: '',
          section
        },
        rank: section === 1 ? flowRank(use.contestantScreens) : 0,
        order: 0
      });
    }
  }
  for (const [constant, templates] of Object.entries(mailTemplates)) {
    for (const [part, current] of Object.entries(templates[locale] ?? {})) {
      ranked.push({
        row: {
          id: `mail:${constant}.${locale}.${part}`,
          key: `${constant}.${part}`,
          en: templates.en?.[part] ?? '',
          current,
          whereShown: `mail: ${MAIL_NAMES[constant] ?? constant}`,
          widthLimit: '',
          note: part === 'subject' || READ_FIRST_MAILS.has(constant) ? 'read first' : '',
          corrected: '',
          reviewerComment: '',
          section: 2
        },
        rank: 0,
        order: ranked.length
      });
    }
  }
  return ranked
    .sort(
      (a, b) =>
        a.row.section - b.row.section ||
        a.rank - b.rank ||
        a.order - b.order ||
        a.row.key.localeCompare(b.row.key) ||
        a.row.id.localeCompare(b.row.id)
    )
    .map(({ row }) => row);
}

/**
 * The section of a catalogue string, or `undefined` when it is not in the review's scope.
 */
function sectionOf(
  file: string,
  key: string,
  contestantApp: boolean,
  locale: ReviewLocale,
  draftKeys: ReadonlySet<string>
): Section | undefined {
  const base = key.split('#')[0];
  if (file.startsWith(CONTESTANT_FILE_PREFIX) || contestantApp) return 1;
  if (file.startsWith(ADMIN_FILE_PREFIX) && draftKeys.has(key)) return 3;
  if (locale === 'sv' && (VOTER_SV_KEYS as ReadonlyArray<string>).includes(base)) return 4;
  if ((SHARED_FILES as ReadonlyArray<string>).includes(file)) return 5;
  return undefined;
}

function isReadFirst(key: string): boolean {
  return READ_FIRST_KEYS.has(key) || READ_FIRST_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/**
 * The position in the candidate's flow of the first of `screens` it reaches, or the flow's length for none.
 */
function flowRank(screens: ReadonlyArray<string>): number {
  const index = FLOW_ORDER.findIndex(([, pattern]) => screens.some((screen) => pattern.test(screen)));
  return index === -1 ? FLOW_ORDER.length : index;
}

/**
 * Every string of a catalogue file keyed as `collectStrings` keys it, or none when the file does not exist.
 */
function readStrings(file: string): Array<[string, string]> {
  const strings: Array<[string, string]> = [];
  if (fs.existsSync(file)) collectStrings(JSON.parse(fs.readFileSync(file, 'utf8')), '', strings);
  return strings;
}

function assertReviewLocale(locale: string): asserts locale is ReviewLocale {
  if (!(REVIEW_LOCALES as ReadonlyArray<string>).includes(locale))
    throw new ReviewInputError(
      `The locale "${locale}" is not reviewed here: a sheet is made for ${REVIEW_LOCALES.join(' or ')} only.`
    );
}

/**
 * The Admin App strings of a locale added or changed since a git revision, read with `git show`.
 * @param locale - The locale.
 * @param messagesDir - `apps/frontend/messages` of a git working tree.
 * @param since - The revision to compare with.
 * @returns The keys, plural variant suffix included.
 * @throws A {@link ReviewInputError} when git does not know the revision.
 */
export function readDraftKeys(locale: ReviewLocale, messagesDir: string, since: string): Set<string> {
  const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: messagesDir, encoding: 'utf8' }).trim();
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${since}^{commit}`], {
      cwd: repoRoot,
      stdio: 'ignore'
    });
  } catch {
    throw new ReviewInputError(`The revision "${since}" given with --since is not a commit of this repository.`);
  }
  const localeDir = path.join(messagesDir, locale);
  const keys = new Set<string>();
  for (const file of fs.readdirSync(localeDir).filter((name) => name.startsWith(ADMIN_FILE_PREFIX))) {
    const full = path.join(localeDir, file);
    const relative = path.relative(repoRoot, fs.realpathSync(full)).split(path.sep).join('/');
    let before = new Map<string, string>();
    try {
      const old: Array<[string, string]> = [];
      const content = execFileSync('git', ['show', `${since}:${relative}`], {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe']
      });
      collectStrings(JSON.parse(content), '', old);
      before = new Map(old);
    } catch (error) {
      if (!isMissingAtRevision(error)) throw error;
    }
    for (const [key, text] of readStrings(full)) if (before.get(key) !== text) keys.add(key);
  }
  return keys;
}

/**
 * Whether a failed `git show <rev>:<path>` failed because the file did not exist at the revision, so every string of it is a draft.
 */
function isMissingAtRevision(error: unknown): boolean {
  const stderr = String((error as { stderr?: unknown }).stderr ?? '');
  return stderr.includes('does not exist in') || stderr.includes('exists on disk, but not in');
}

/** The header row of a `--shortened` table. */
const SHORTENED_HEADER = '| key | locale | old | new | why |';

/**
 * Read a `--shortened` file.
 * @param text - The file's text.
 * @returns The shortened strings; none for the single line `none`.
 * @throws A {@link ReviewInputError} for any other shape.
 */
export function parseShortened(text: string): Array<ShortenedEntry> {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 1 && lines[0] === 'none') return [];
  if (lines[0] !== SHORTENED_HEADER || !/^\|(\s*:?-+:?\s*\|){5}$/.test(lines[1] ?? ''))
    throw new ReviewInputError(
      `The shortened-strings file must be the single line "none" or a table headed "${SHORTENED_HEADER}" and its separator row.`
    );
  return lines.slice(2).map((line, index) => {
    const cells = line.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
    if (cells.length !== 7 || cells[0] !== '' || cells[6] !== '')
      throw new ReviewInputError(`Row ${index + 1} of the shortened-strings table does not have five cells.`);
    const [key, locale, old, now, why] = cells.slice(1, 6);
    if (locale !== 'en' && locale !== 'fi' && locale !== 'sv')
      throw new ReviewInputError(`Row ${index + 1} of the shortened-strings table names the locale "${locale}".`);
    return { key, locale, old, new: now, why };
  });
}

/**
 * Read a `--widths` file.
 * @param text - The file's text.
 * @returns The measured widths.
 * @throws A {@link ReviewInputError} for any other shape.
 */
export function parseWidths(text: string): Widths {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ReviewInputError('The widths file is not JSON.');
  }
  const record = value as Partial<Widths> | null;
  if (
    typeof record !== 'object' ||
    record === null ||
    typeof record.viewportWidth !== 'number' ||
    typeof record.measuredAt !== 'string' ||
    typeof record.kinds !== 'object' ||
    record.kinds === null
  )
    throw new ReviewInputError(
      'The widths file must hold a number viewportWidth, a string measuredAt and an object kinds.'
    );
  for (const [kind, box] of Object.entries(record.kinds as Record<string, unknown>)) {
    if (!(WIDTH_KINDS as ReadonlyArray<string>).includes(kind))
      throw new ReviewInputError(`The widths file names the kind "${kind}"; the kinds are ${WIDTH_KINDS.join(', ')}.`);
    const { boxPx, avgGlyphPx } = (box ?? {}) as { boxPx?: unknown; avgGlyphPx?: unknown };
    if (typeof boxPx !== 'number' || typeof avgGlyphPx !== 'number' || boxPx <= 0 || avgGlyphPx <= 0)
      throw new ReviewInputError(`The widths of "${kind}" must be positive numbers boxPx and avgGlyphPx.`);
  }
  return record as Widths;
}

/** Options for {@link exportReviewSheets}. */
export interface ExportReviewSheetsOptions {
  locale: ReviewLocale;
  /** The directory `<locale>.csv` and `<locale>.json` are written to. */
  outDir: string;
  messagesDir?: string;
  srcDir?: string;
  mailTemplates?: MailTemplates;
  /** The git revision the Admin App drafts are read against with {@link readDraftKeys}; without it and without `draftKeys` there are none. */
  since?: string;
  /** The Admin App drafts, given instead of `since`. */
  draftKeys?: ReadonlySet<string>;
  shortened?: ReadonlyArray<ShortenedEntry>;
  widths?: Widths;
}

/**
 * Write a locale's sheet and its JSON twin.
 * @param options - See {@link ExportReviewSheetsOptions}.
 * @returns The number of rows in each section.
 */
export async function exportReviewSheets({
  locale,
  outDir,
  messagesDir = path.join(FRONTEND_DIR, 'messages'),
  srcDir = path.join(FRONTEND_DIR, 'src'),
  mailTemplates = MAIL_TEMPLATES,
  since,
  draftKeys,
  shortened,
  widths
}: ExportReviewSheetsOptions): Promise<Record<Section, number>> {
  assertReviewLocale(locale);
  const rows = buildReviewRows({
    locale,
    messagesDir,
    mailTemplates,
    keyUsage: buildKeyUsage({ srcDir, messagesDir }),
    draftKeys: draftKeys ?? (since ? readDraftKeys(locale, messagesDir, since) : new Set()),
    shortened,
    widths
  });
  await fs.promises.mkdir(outDir, { recursive: true });
  const cells = rows.map((row) => [
    `${row.section} ${SECTIONS[row.section]}`,
    row.id,
    row.key,
    row.en,
    row.current,
    row.whereShown,
    row.widthLimit,
    row.note,
    row.corrected,
    row.reviewerComment
  ]);
  await fs.promises.writeFile(path.join(outDir, `${locale}.csv`), writeCsv([[...COLUMNS], ...cells]));
  await fs.promises.writeFile(path.join(outDir, `${locale}.json`), JSON.stringify({ locale, rows }, null, 2) + '\n');
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<Section, number>;
  for (const row of rows) counts[row.section]++;
  return counts;
}

/**
 * Whether this module is the program `node` or `tsx` was started with.
 */
function isMainModule(): boolean {
  const entry = process.argv[1];
  return !!entry && fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url));
}

/**
 * The value of each `--name value` pair of the command line.
 */
function readFlags(argv: ReadonlyArray<string>): Map<string, string> {
  const flags = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined)
      throw new ReviewInputError(`Unexpected argument "${argv[i]}": every flag takes a value.`);
    flags.set(argv[i].slice(2), argv[i + 1]);
  }
  return flags;
}

async function main(): Promise<void> {
  const flags = readFlags(process.argv.slice(2));
  const locale = flags.get('locale') ?? '';
  const out = flags.get('out');
  if (!out)
    throw new ReviewInputError(
      'Usage: --locale fi|sv --out <dir> [--since <rev>] [--shortened <file.md>] [--widths <file.json>]'
    );
  assertReviewLocale(locale);
  const shortenedFile = flags.get('shortened');
  const widthsFile = flags.get('widths');
  const counts = await exportReviewSheets({
    locale,
    outDir: path.resolve(out),
    since: flags.get('since'),
    shortened: shortenedFile ? parseShortened(fs.readFileSync(path.resolve(shortenedFile), 'utf8')) : [],
    widths: widthsFile ? parseWidths(fs.readFileSync(path.resolve(widthsFile), 'utf8')) : undefined
  });
  for (const [section, count] of Object.entries(counts))
    console.info(`${String(count).padStart(5)}  ${section} ${SECTIONS[Number(section) as Section]}`);
  console.info(
    `${String(Object.values(counts).reduce((sum, count) => sum + count, 0)).padStart(5)}  total (${locale})`
  );
}

if (isMainModule()) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(error instanceof ReviewInputError ? 2 : 1);
  });
}
