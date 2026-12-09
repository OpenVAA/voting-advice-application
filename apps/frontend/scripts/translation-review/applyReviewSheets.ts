/**
 * Apply a returned review sheet: write each row's `corrected` text over the string it was exported from, in a catalogue file or in the mail templates, and change nothing else. A key is never added, renamed or removed.
 *
 * A row is refused, naming its id, when its id is unknown, when the tree or the JSON twin no longer holds the row's `current` text (a stale sheet, or a reviewer who edited `current`), when its placeholders or HTML tags differ from the English source's, when it equals English and its id is not confirmed, or when its mail sentence does not occur exactly once. One refusal cancels the whole write. A correction of `dynamic.appName` is also written into the mails' `DEFAULT_APP_NAMES`.
 *
 * Run it from `apps/frontend`; a relative path is resolved against that directory:
 *
 *   yarn workspace @openvaa/frontend translation-review:apply --sheet <fi.csv> [--twin <fi.json>] [--same-as-en <id,…>] [--approved-dir <dir>]
 *
 * It exits 0 when every correction was written, 1 when a row was refused and 2 when it cannot decide (a sheet that is not UTF-8, lacks the `id`, `current` or `corrected` column, or a twin that does not parse). With `--approved-dir`, it lists the written rows that an approved-strings JSON of that directory also holds, so that JSON can be updated with them.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CannotDecideError, readCsv } from './csv.ts';
import { getHtmlTags, getPlaceholders, isVariantMessage } from '../../src/lib/i18n/utils/messageCatalog.ts';
import type { ReviewRow } from './exportReviewSheets.ts';

/** `apps/frontend`. */
const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The mail templates the Edge Functions send. */
const MAIL_TEMPLATES_PATH = path.resolve(FRONTEND_DIR, '../supabase/supabase/functions/_shared/mailTemplates.ts');

/** The catalogue key whose correction is mirrored into the mails' default app names. */
const APP_NAME_KEY = 'dynamic.appName';

/** Options for {@link applyReviewSheets}. */
export interface ApplyReviewSheetsOptions {
  /** The returned CSV. */
  sheetPath: string;
  /** The JSON twin written beside the sheet at export. */
  twinPath: string;
  /** `apps/frontend/messages`. */
  messagesDir: string;
  /** `_shared/mailTemplates.ts`. */
  mailTemplatesPath: string;
  /** The ids of rows whose correction may equal English. */
  sameAsEnConfirmed?: ReadonlyArray<string>;
  /** A directory of `179.1-<n>-approved-strings.json` files to compare the written rows with. */
  approvedDir?: string;
}

/** A row that was not applied, and why. */
export interface Refusal {
  id: string;
  reason: string;
}

/** What {@link applyReviewSheets} did. */
export interface ApplyResult {
  /** The ids of the rows written; none when a row was refused. */
  applied: Array<string>;
  /** The files written. */
  touchedFiles: Array<string>;
  refusals: Array<Refusal>;
  /** The written rows an approved-strings JSON also holds, each with that file's name. */
  approved: Array<string>;
}

/** A catalogue file read for staging, with the key paths it had when read. */
interface StagedCatalogue {
  tree: Record<string, unknown>;
  keysBefore: string;
}

/** Where a catalogue string lives in its file. */
interface Leaf {
  container: Record<string, unknown> | Array<unknown>;
  property: string | number;
  jsonPath: Array<string | number>;
}

/**
 * Apply a returned sheet.
 * @param options - See {@link ApplyReviewSheetsOptions}.
 * @returns The rows written and the files touched, or the refusals with nothing written.
 * @throws A {@link CannotDecideError} when the sheet or the twin cannot be read as a sheet of this tool.
 */
export async function applyReviewSheets({
  sheetPath,
  twinPath,
  messagesDir,
  mailTemplatesPath,
  sameAsEnConfirmed = [],
  approvedDir
}: ApplyReviewSheetsOptions): Promise<ApplyResult> {
  const [header = [], ...records] = readCsv(new Uint8Array(fs.readFileSync(sheetPath)));
  const [idColumn, currentColumn, correctedColumn] = ['id', 'current', 'corrected'].map((name) =>
    columnIndex(header, name)
  );
  const twin = readTwin(twinPath);
  const confirmed = new Set(sameAsEnConfirmed);

  const catalogues = new Map<string, StagedCatalogue>();
  let mailSource: string | undefined;
  const refusals: Array<Refusal> = [];
  const applied: Array<{ id: string; file: string; jsonPath?: Array<string | number>; locale: string }> = [];
  const seen = new Set<string>();

  for (const record of records) {
    const id = (record[idColumn] ?? '').trim();
    const current = record[currentColumn] ?? '';
    const corrected = record[correctedColumn] ?? '';
    if (corrected === '') continue;
    if (seen.has(id)) {
      refusals.push(refusalOf(id, 'the id appears twice in the sheet'));
      continue;
    }
    seen.add(id);
    const row = twin.get(id);
    if (!row) {
      refusals.push(refusalOf(id, 'unknown id: the exported sheet has no such row'));
      continue;
    }
    if (current !== row.current) {
      refusals.push(
        refusalOf(id, 'the current text differs from the exported one: only the corrected column may be edited')
      );
      continue;
    }
    if (corrected === current) continue;
    const source = row.en || row.current;
    if (getPlaceholders(corrected).join() !== getPlaceholders(source).join()) {
      refusals.push(
        refusalOf(
          id,
          `the placeholders {${getPlaceholders(corrected).join('}, {')}} differ from the source's {${getPlaceholders(source).join('}, {')}}`
        )
      );
      continue;
    }
    if (getHtmlTags(corrected).join() !== getHtmlTags(source).join()) {
      refusals.push(
        refusalOf(
          id,
          `the HTML tags <${getHtmlTags(corrected).join('>, <')}> differ from the source's <${getHtmlTags(source).join('>, <')}>`
        )
      );
      continue;
    }
    if (corrected === row.en && !confirmed.has(id)) {
      refusals.push(
        refusalOf(id, 'the correction equals English; confirm it with --same-as-en if the text is meant to be English')
      );
      continue;
    }

    const catalogue = /^catalogue:([^/]+)\/([^#/]+\.json)#(.+)$/.exec(id);
    const mail = /^mail:([A-Z_]+)\.([a-z]+)\.(\w+)$/.exec(id);
    if (catalogue) {
      const [, locale, fileName, key] = catalogue;
      const file = path.join(messagesDir, locale, fileName);
      if (!fs.existsSync(file)) {
        refusals.push(refusalOf(id, `unknown id: ${fileName} does not exist`));
        continue;
      }
      const staged = stageCatalogue(catalogues, file);
      const leaf = findLeaf(staged.tree, key);
      if (!leaf) {
        refusals.push(refusalOf(id, 'unknown id: the catalogue has no such string'));
        continue;
      }
      if (leaf.container[leaf.property as never] !== current) {
        refusals.push(refusalOf(id, 'stale: the catalogue no longer holds the current text of the row'));
        continue;
      }
      (leaf.container as Record<string | number, unknown>)[leaf.property] = corrected;
      if (key === APP_NAME_KEY) {
        const mirrored = replaceDefaultAppName(
          (mailSource ??= fs.readFileSync(mailTemplatesPath, 'utf8')),
          locale,
          current,
          corrected
        );
        if (typeof mirrored !== 'string') {
          refusals.push(refusalOf(id, mirrored.reason));
          continue;
        }
        mailSource = mirrored;
      }
      applied.push({ id, file, jsonPath: leaf.jsonPath, locale });
    } else if (mail) {
      const [, constant, locale] = mail;
      const replaced = replaceMailSentence(
        (mailSource ??= fs.readFileSync(mailTemplatesPath, 'utf8')),
        constant,
        locale,
        current,
        corrected
      );
      if (typeof replaced !== 'string') {
        refusals.push(refusalOf(id, replaced.reason));
        continue;
      }
      mailSource = replaced;
      applied.push({ id, file: mailTemplatesPath, locale });
    } else {
      refusals.push(refusalOf(id, 'unknown id: neither a catalogue nor a mail row'));
    }
  }

  const contents = new Map<string, string>();
  for (const [file, staged] of catalogues) {
    if (keyPaths(staged.tree) !== staged.keysBefore)
      refusals.push({ id: file, reason: 'the key set of the file changed' });
    contents.set(file, JSON.stringify(staged.tree, null, 2) + '\n');
  }
  if (refusals.length) return { applied: [], touchedFiles: [], refusals, approved: [] };

  const touched = [...new Set(applied.map((entry) => entry.file))];
  if (
    mailSource !== undefined &&
    applied.some((entry) => entry.id.startsWith('mail:') || entry.id.endsWith(`#${APP_NAME_KEY}`))
  )
    contents.set(mailTemplatesPath, mailSource);
  const touchedFiles = [...new Set([...touched, ...(contents.has(mailTemplatesPath) ? [mailTemplatesPath] : [])])];
  for (const file of touchedFiles) fs.writeFileSync(file, contents.get(file)!);
  return {
    applied: applied.map((entry) => entry.id),
    touchedFiles,
    refusals: [],
    approved: approvedDir ? findApproved(approvedDir, applied) : []
  };
}

/**
 * The index of a column of the header row.
 * @throws A {@link CannotDecideError} when the sheet has no such column.
 */
function columnIndex(header: ReadonlyArray<string>, name: string): number {
  const index = header.indexOf(name);
  if (index === -1)
    throw new CannotDecideError(`The sheet has no "${name}" column; return it with the exported header row.`);
  return index;
}

function refusalOf(id: string, reason: string): Refusal {
  return { id: id || '(no id)', reason };
}

/**
 * Read the JSON twin into its rows by id.
 */
function readTwin(twinPath: string): Map<string, ReviewRow> {
  try {
    const { rows } = JSON.parse(fs.readFileSync(twinPath, 'utf8')) as { rows: Array<ReviewRow> };
    return new Map(rows.map((row) => [row.id, row]));
  } catch (error) {
    throw new CannotDecideError(
      `The JSON twin ${twinPath} cannot be read: ${error instanceof Error ? error.message : error}`
    );
  }
}

/**
 * The staged tree of a catalogue file, read on first use.
 */
function stageCatalogue(catalogues: Map<string, StagedCatalogue>, file: string): StagedCatalogue {
  let staged = catalogues.get(file);
  if (!staged) {
    const tree = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    staged = { tree, keysBefore: keyPaths(tree) };
    catalogues.set(file, staged);
  }
  return staged;
}

/**
 * Every path of a tree to a string, joined, in order: the shape a text-only change keeps.
 */
function keyPaths(node: unknown, prefix = ''): string {
  if (typeof node === 'string') return `${prefix}\n`;
  if (typeof node !== 'object' || node === null) return '';
  return Object.entries(node)
    .map(([key, value]) => keyPaths(value, `${prefix}/${key}`))
    .join('');
}

/**
 * Find a catalogue string by the key `collectStrings` gives it: a namespace (a top-level name of the file), the key path below it, and for a variant message `#<index>/<match key>`.
 */
function findLeaf(tree: Record<string, unknown>, key: string): Leaf | undefined {
  const hash = key.indexOf('#');
  const base = hash === -1 ? key : key.slice(0, hash);
  const namespace = Object.keys(tree)
    .filter((name) => base === name || base.startsWith(`${name}.`))
    .sort((a, b) => b.length - a.length)[0];
  if (namespace === undefined) return undefined;
  const segments = base === namespace ? [] : base.slice(namespace.length + 1).split('.');
  const jsonPath: Array<string | number> = [namespace];
  let container: Record<string, unknown> | Array<unknown> = tree;
  let property: string | number = namespace;
  for (const segment of segments) {
    const next = (container as Record<string, unknown>)[property];
    if (typeof next !== 'object' || next === null || Array.isArray(next) || !Object.hasOwn(next, segment))
      return undefined;
    container = next as Record<string, unknown>;
    property = segment;
    jsonPath.push(segment);
  }
  if (hash !== -1) {
    const [index, ...matchKey] = key.slice(hash + 1).split('/');
    let node = (container as Record<string, unknown>)[property];
    if (Array.isArray(node)) {
      jsonPath.push(Number(index));
      if (!matchKey.length)
        return typeof node[Number(index)] === 'string'
          ? { container: node, property: Number(index), jsonPath }
          : undefined;
      node = node[Number(index)];
    } else if (index !== '0') {
      return undefined;
    }
    if (!isVariantMessage(node) || !node.match || !Object.hasOwn(node.match, matchKey.join('/'))) return undefined;
    jsonPath.push('match', matchKey.join('/'));
    return typeof node.match[matchKey.join('/')] === 'string'
      ? { container: node.match, property: matchKey.join('/'), jsonPath }
      : undefined;
  }
  return typeof (container as Record<string, unknown>)[property] === 'string'
    ? { container, property, jsonPath }
    : undefined;
}

/**
 * The two source forms of a string literal, single- and double-quoted.
 */
function literalForms(value: string): [string, string] {
  const escaped = value.replace(/\\/g, '\\\\');
  return [`'${escaped.replace(/'/g, "\\'")}'`, `"${escaped.replace(/"/g, '\\"')}"`];
}

/**
 * A string literal for `value`, quoted as Prettier quotes it: single quotes unless the value holds more of them than double quotes.
 */
function toLiteral(value: string): string {
  const [single, double] = literalForms(value);
  return (value.match(/'/g)?.length ?? 0) > (value.match(/"/g)?.length ?? 0) ? double : single;
}

/**
 * The span of one locale's entry inside the declaration of a constant: from its `<locale>: ` line to the next locale's line or the next declaration.
 */
function localeSpan(source: string, constant: string, locale: string): [number, number] | undefined {
  const start = source.indexOf(`export const ${constant}`);
  if (start === -1) return undefined;
  const next = source.indexOf('\nexport ', start + 1);
  const end = next === -1 ? source.length : next;
  const localeLine = new RegExp(`\\n\\s+${locale}: `, 'g');
  localeLine.lastIndex = start;
  const match = localeLine.exec(source);
  if (!match || match.index >= end) return undefined;
  const anyLocale = /\n\s+[a-z]{2}: /g;
  anyLocale.lastIndex = match.index + 1;
  const following = anyLocale.exec(source);
  return [match.index, following && following.index < end ? following.index : end];
}

/**
 * Replace one mail sentence in the source of the mail templates.
 * @returns The new source, or the reason it cannot be replaced.
 */
function replaceMailSentence(
  source: string,
  constant: string,
  locale: string,
  current: string,
  corrected: string
): string | { reason: string } {
  const span = localeSpan(source, constant, locale);
  if (!span) return { reason: `unknown id: the mail templates have no ${constant} for ${locale}` };
  const occurrences = literalForms(current).flatMap((form) =>
    indexesOf(source, form).map((index) => ({ index, form }))
  );
  if (occurrences.length === 0)
    return { reason: 'stale: the mail templates no longer hold the current text of the row' };
  if (occurrences.length > 1)
    return {
      reason: `the sentence occurs ${occurrences.length} times in the mail templates; correct it there by hand`
    };
  const [{ index, form }] = occurrences;
  if (index < span[0] || index >= span[1])
    return { reason: 'stale: the sentence is no longer where the row was exported from' };
  return source.slice(0, index) + toLiteral(corrected) + source.slice(index + form.length);
}

/**
 * Replace a locale's name in the mails' `DEFAULT_APP_NAMES`.
 * @returns The new source, or the reason it cannot be replaced.
 */
function replaceDefaultAppName(
  source: string,
  locale: string,
  current: string,
  corrected: string
): string | { reason: string } {
  const span = localeSpan(source, 'DEFAULT_APP_NAMES', locale);
  const entry = span && /^(\n\s+[a-z]{2}: )(['"])((?:\\.|(?!\2)[^\\])*)\2/.exec(source.slice(span[0], span[1]));
  if (!span || !entry) return { reason: `the mail templates have no default app name for ${locale}` };
  if (entry[3].replace(/\\(.)/g, '$1') !== current)
    return { reason: `stale: the default app name of the mails for ${locale} is not the current text of the row` };
  const literalStart = span[0] + entry[1].length;
  return (
    source.slice(0, literalStart) +
    toLiteral(corrected) +
    source.slice(literalStart + entry[0].length - entry[1].length)
  );
}

function indexesOf(text: string, needle: string): Array<number> {
  const indexes: Array<number> = [];
  for (let index = text.indexOf(needle); index !== -1; index = text.indexOf(needle, index + 1)) indexes.push(index);
  return indexes;
}

/**
 * The written catalogue rows an approved-strings JSON of `dir` also holds, by file, JSON path and locale.
 */
function findApproved(
  dir: string,
  applied: ReadonlyArray<{ id: string; file: string; jsonPath?: Array<string | number>; locale: string }>
): Array<string> {
  const hits: Array<string> = [];
  for (const name of fs
    .readdirSync(dir)
    .filter((file) => /^179\.1-\d+-approved-strings\.json$/.test(file))
    .sort()) {
    const { entries = [] } = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')) as {
      entries?: Array<{ file: string; path: Array<string | number>; values: Record<string, string> }>;
    };
    for (const entry of applied) {
      if (!entry.jsonPath) continue;
      const match = entries.find(
        (approved) =>
          approved.file === path.basename(entry.file) &&
          approved.path.map(String).join('\0') === entry.jsonPath!.map(String).join('\0') &&
          approved.values[entry.locale] !== undefined
      );
      if (match) hits.push(`${entry.id} (${name})`);
    }
  }
  return hits;
}

/**
 * Whether this module is the program `node` or `tsx` was started with.
 */
function isMainModule(): boolean {
  const entry = process.argv[1];
  return !!entry && fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url));
}

async function main(): Promise<number> {
  const flags = new Map<string, string>();
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined)
      throw new CannotDecideError(`Unexpected argument "${argv[i]}": every flag takes a value.`);
    flags.set(argv[i].slice(2), argv[i + 1]);
  }
  const sheet = flags.get('sheet');
  if (!sheet)
    throw new CannotDecideError(
      'Usage: --sheet <locale.csv> [--twin <locale.json>] [--same-as-en <id,…>] [--approved-dir <dir>]'
    );
  const sheetPath = path.resolve(sheet);
  const result = await applyReviewSheets({
    sheetPath,
    twinPath: path.resolve(flags.get('twin') ?? sheetPath.replace(/\.csv$/i, '.json')),
    messagesDir: path.join(FRONTEND_DIR, 'messages'),
    mailTemplatesPath: MAIL_TEMPLATES_PATH,
    sameAsEnConfirmed: (flags.get('same-as-en') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
    approvedDir: flags.get('approved-dir') ? path.resolve(flags.get('approved-dir')!) : undefined
  });
  if (result.refusals.length) {
    for (const { id, reason } of result.refusals) console.error(`refused ${id}: ${reason}`);
    console.error(`${result.refusals.length} row(s) refused; nothing was written.`);
    return 1;
  }
  if (result.touchedFiles.length)
    execFileSync('yarn', ['prettier', '--write', ...result.touchedFiles], { cwd: FRONTEND_DIR, stdio: 'inherit' });
  for (const id of result.applied) console.info(`applied ${id}`);
  for (const hit of result.approved) console.info(`approved string changed, update its JSON: ${hit}`);
  console.info(`${result.applied.length} row(s) applied to ${result.touchedFiles.length} file(s).`);
  return 0;
}

if (isMainModule()) {
  main()
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(error instanceof CannotDecideError ? 2 : 1);
    });
}
