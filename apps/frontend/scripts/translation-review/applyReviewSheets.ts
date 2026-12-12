/**
 * Apply a returned review sheet: write each row's `corrected` text over the catalogue string it was exported from, and change nothing else. A key is never added, renamed or removed. A corrected mail sentence is not written: it is listed to edit by hand in `_shared/mailTemplates.ts`. A corrected `dynamic.appName` also needs a hand edit of that file's `DEFAULT_APP_NAMES`, which `mailTemplates.test.ts` holds equal to the catalogues.
 *
 * A row is refused, naming its id, when its id is unknown, when the tree or the JSON twin no longer holds the row's `current` text (a stale sheet, or a reviewer who edited `current`), when its placeholders or HTML tags differ from the English source's, or when it equals English and its id is not confirmed. One refusal cancels the whole write.
 *
 * Run it from `apps/frontend`; a relative path is resolved against that directory:
 *
 *   yarn workspace @openvaa/frontend translation-review:apply --sheet <fi.csv> [--twin <fi.json>] [--same-as-en <id,…>]
 *
 * It exits 0 when every correction was written or listed, 1 when a row was refused and 2 on an input it refuses (a sheet that is not UTF-8, lacks the `id`, `current` or `corrected` column, or a twin that does not parse).
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCsv, ReviewInputError } from './csv.ts';
import { getHtmlTags, getPlaceholders, isVariantMessage } from '../i18n/messageCatalog.ts';
import type { ReviewRow } from './exportReviewSheets.ts';

/** `apps/frontend`. */
const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Options for {@link applyReviewSheets}. */
export interface ApplyReviewSheetsOptions {
  /** The returned CSV. */
  sheetPath: string;
  /** The JSON twin written beside the sheet at export. */
  twinPath: string;
  /** `apps/frontend/messages`. */
  messagesDir: string;
  /** The ids of rows whose correction may equal English. */
  sameAsEnConfirmed?: ReadonlyArray<string>;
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
  /** The mail sentences corrected, to edit by hand in `_shared/mailTemplates.ts`; none when a row was refused. */
  manual: Array<ManualCorrection>;
}

/** A correction the script does not write. */
export interface ManualCorrection {
  id: string;
  current: string;
  corrected: string;
}

/** Where a catalogue string lives in its file. */
interface Leaf {
  container: Record<string, unknown> | Array<unknown>;
  property: string | number;
}

/**
 * Apply a returned sheet.
 * @param options - See {@link ApplyReviewSheetsOptions}.
 * @returns The rows written and the files touched, or the refusals with nothing written.
 * @throws A {@link ReviewInputError} when the sheet or the twin cannot be read as a sheet of this tool.
 */
export async function applyReviewSheets({
  sheetPath,
  twinPath,
  messagesDir,
  sameAsEnConfirmed = []
}: ApplyReviewSheetsOptions): Promise<ApplyResult> {
  const [header = [], ...records] = readCsv(new Uint8Array(fs.readFileSync(sheetPath)));
  const [idColumn, currentColumn, correctedColumn] = ['id', 'current', 'corrected'].map((name) =>
    columnIndex(header, name)
  );
  const twin = readTwin(twinPath);
  const confirmed = new Set(sameAsEnConfirmed);

  const catalogues = new Map<string, Record<string, unknown>>();
  const refusals: Array<Refusal> = [];
  const applied: Array<{ id: string; file: string }> = [];
  const manual: Array<ManualCorrection> = [];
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
    if (catalogue) {
      const [, locale, fileName, key] = catalogue;
      const file = path.join(messagesDir, locale, fileName);
      if (!fs.existsSync(file)) {
        refusals.push(refusalOf(id, `unknown id: ${fileName} does not exist`));
        continue;
      }
      const leaf = findLeaf(stageCatalogue(catalogues, file), key);
      if (!leaf) {
        refusals.push(refusalOf(id, 'unknown id: the catalogue has no such string'));
        continue;
      }
      if (leaf.container[leaf.property as never] !== current) {
        refusals.push(refusalOf(id, 'stale: the catalogue no longer holds the current text of the row'));
        continue;
      }
      (leaf.container as Record<string | number, unknown>)[leaf.property] = corrected;
      applied.push({ id, file });
    } else if (/^mail:[A-Z_]+\.[a-z]+\.\w+$/.test(id)) {
      manual.push({ id, current, corrected });
    } else {
      refusals.push(refusalOf(id, 'unknown id: neither a catalogue nor a mail row'));
    }
  }

  if (refusals.length) return { applied: [], touchedFiles: [], refusals, manual: [] };

  const touchedFiles = [...new Set(applied.map((entry) => entry.file))];
  for (const file of touchedFiles) fs.writeFileSync(file, JSON.stringify(catalogues.get(file), null, 2) + '\n');
  return { applied: applied.map((entry) => entry.id), touchedFiles, refusals: [], manual };
}

/**
 * The index of a column of the header row.
 * @throws A {@link ReviewInputError} when the sheet has no such column.
 */
function columnIndex(header: ReadonlyArray<string>, name: string): number {
  const index = header.indexOf(name);
  if (index === -1)
    throw new ReviewInputError(`The sheet has no "${name}" column; return it with the exported header row.`);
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
    throw new ReviewInputError(
      `The JSON twin ${twinPath} cannot be read: ${error instanceof Error ? error.message : error}`
    );
  }
}

/**
 * The staged tree of a catalogue file, read on first use.
 */
function stageCatalogue(catalogues: Map<string, Record<string, unknown>>, file: string): Record<string, unknown> {
  let tree = catalogues.get(file);
  if (!tree) {
    tree = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    catalogues.set(file, tree);
  }
  return tree;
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
  let container: Record<string, unknown> | Array<unknown> = tree;
  let property: string | number = namespace;
  for (const segment of segments) {
    const next = (container as Record<string, unknown>)[property];
    if (typeof next !== 'object' || next === null || Array.isArray(next) || !Object.hasOwn(next, segment))
      return undefined;
    container = next as Record<string, unknown>;
    property = segment;
  }
  if (hash !== -1) {
    const [index, ...matchKey] = key.slice(hash + 1).split('/');
    let node = (container as Record<string, unknown>)[property];
    if (Array.isArray(node)) {
      if (!matchKey.length)
        return typeof node[Number(index)] === 'string' ? { container: node, property: Number(index) } : undefined;
      node = node[Number(index)];
    } else if (index !== '0') {
      return undefined;
    }
    if (!isVariantMessage(node) || !node.match || !Object.hasOwn(node.match, matchKey.join('/'))) return undefined;
    return typeof node.match[matchKey.join('/')] === 'string'
      ? { container: node.match, property: matchKey.join('/') }
      : undefined;
  }
  return typeof (container as Record<string, unknown>)[property] === 'string' ? { container, property } : undefined;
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
      throw new ReviewInputError(`Unexpected argument "${argv[i]}": every flag takes a value.`);
    flags.set(argv[i].slice(2), argv[i + 1]);
  }
  const sheet = flags.get('sheet');
  if (!sheet) throw new ReviewInputError('Usage: --sheet <locale.csv> [--twin <locale.json>] [--same-as-en <id,…>]');
  const sheetPath = path.resolve(sheet);
  const result = await applyReviewSheets({
    sheetPath,
    twinPath: path.resolve(flags.get('twin') ?? sheetPath.replace(/\.csv$/i, '.json')),
    messagesDir: path.join(FRONTEND_DIR, 'messages'),
    sameAsEnConfirmed: (flags.get('same-as-en') ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
  });
  if (result.refusals.length) {
    for (const { id, reason } of result.refusals) console.error(`refused ${id}: ${reason}`);
    console.error(`${result.refusals.length} row(s) refused; nothing was written.`);
    return 1;
  }
  if (result.touchedFiles.length)
    execFileSync('yarn', ['prettier', '--write', ...result.touchedFiles], { cwd: FRONTEND_DIR, stdio: 'inherit' });
  for (const id of result.applied) console.info(`applied ${id}`);
  console.info(`${result.applied.length} row(s) applied to ${result.touchedFiles.length} file(s).`);
  for (const { id, current, corrected } of result.manual)
    console.info(
      `edit by hand in _shared/mailTemplates.ts, ${id}:\n  current:   ${current}\n  corrected: ${corrected}`
    );
  return 0;
}

if (isMainModule()) {
  main()
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(error instanceof ReviewInputError ? 2 : 1);
    });
}
