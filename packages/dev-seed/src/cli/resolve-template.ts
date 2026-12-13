/**
 * template resolver.
 *
 * Resolution algorithm:
 *   1. Arg starts with `./`, `/`, or `../` => filesystem path.
 *   2. Arg ends in `.ts`, `.js`, `.json` or `.csv` => filesystem path.
 *   3. Otherwise => built-in name lookup in the provided map.
 *   4. Unknown name => error listing built-ins + suggesting path form.
 *
 * Loader:
 *   - `.ts` / `.js` => `await import(pathToFileURL(absPath).href)`. tsx runtime handles `.ts` transformation. Reads `mod.default` or `mod.template`.
 *   - `.json` => `JSON.parse(readFileSync(absPath, 'utf8'))`. A document whose `format` is the question interchange format's marker is parsed by `parseQuestionInterchange` and converted by `templateFromQuestionInterchange`; any other JSON is a template, zod validated.
 *   - `.csv` => the question interchange format's table form: `readCsv`, then `unflattenQuestionTable`, then the same conversion.
 *
 * Question interchange files:
 *   - The conversion bakes the effective external-id prefix into the document's category references, so the prefix is passed in (`options.externalIdPrefix`, else the CLI default `seed_`) rather than applied afterwards.
 *   - An invalid file is refused before anything is written, with one error listing each issue's code at its path, and the table form's row and column where the issue has them.
 *
 * Validation:
 *   - Every resolved template runs through `validateTemplate()` before return.
 *     field-path errors surface on misconfiguration.
 *
 *     ⚠ Built-ins are NOT exempt. The built-in branch routes through `validateTemplate()` too (see the call below). Without that, the zod layer would guard custom templates only, and `default`, `e2e/base` and every `perm-*` would bypass `.strict()` at seed time.
 *
 * Security note:
 *   - Loading `.ts`/`.js` from arbitrary paths executes developer-authored code at runtime. This is INTENTIONAL (custom templates).
 *     Not a vulnerability — dev tool with same trust model as tsx itself.
 *     LICENSE.md-level warning in README.md.
 */

import { readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  parseQuestionInterchange,
  QUESTION_INTERCHANGE_FORMAT,
  readCsv,
  unflattenQuestionTable
} from '@openvaa/app-shared';
import { templateFromQuestionInterchange } from '../interchange/templateFromQuestionInterchange';
import { validateTemplate } from '../template/schema';
import type { InterchangeIssue, QuestionInterchangeParseResult } from '@openvaa/app-shared';
import type { Template } from '../template/types';

/** The external-id prefix a question interchange file is converted with when none is passed; the seed CLI's default. */
const DEFAULT_EXTERNAL_ID_PREFIX = 'seed_';

/** The options of {@link resolveTemplate}. */
export interface ResolveTemplateOptions {
  /** The effective `--external-id-prefix`. Used only when the argument is a question interchange file; see this module's header. */
  externalIdPrefix?: string;
}

/**
 * Resolve a `--template` argument to a validated Template.
 *
 * @param arg The raw string passed to `--template`. May be a built-in name
 *            (e.g. `'default'`, `'e2e/base'`) or a filesystem path (`'./my.ts'`, `'/abs/path.json'`, `'../rel.js'`).
 * @param builtIns Map of built-in template name => Template. May be empty
 *            (`{}`), in which case every non-path argument is unknown.
 * @param options The effective external-id prefix, for a question interchange file.
 */
export async function resolveTemplate(
  arg: string,
  builtIns: Record<string, Template>,
  options: ResolveTemplateOptions = {}
): Promise<Template> {
  const externalIdPrefix = options.externalIdPrefix ?? DEFAULT_EXTERNAL_ID_PREFIX;
  if (isPath(arg)) {
    const absPath = isAbsolute(arg) ? arg : resolve(arg);
    if (absPath.endsWith('.json')) {
      return loadJsonTemplate(absPath, externalIdPrefix);
    }
    if (absPath.endsWith('.csv')) {
      return loadQuestionTable(absPath, externalIdPrefix);
    }
    return loadModuleTemplate(absPath);
  }

  // ⚠ Own-property lookup, not a bare index. `builtIns` is a plain object literal, so `builtIns['toString']` resolves through the prototype chain to `Object.prototype.toString` — truthy — and `--template toString` would skip the "Unknown template" branch entirely, losing the actionable message that lists the built-ins. `Object.hasOwn` is what prevents it.
  const builtIn = Object.hasOwn(builtIns, arg) ? builtIns[arg] : undefined;
  if (!builtIn) {
    const builtInNames = Object.keys(builtIns);
    const builtInList = builtInNames.length > 0 ? builtInNames.join(', ') : '(none registered yet)';
    throw new Error(
      `Unknown template: '${arg}'. Built-in templates: ${builtInList}. ` +
        "For a custom template, pass a path like './my-template.ts' or '/abs/path.json'."
    );
  }
  // Validate here too, so every entry path — built-in, path-loaded module and JSON — traverses the same two layers. Costs microseconds per run; without it `.strict()` would never fire on `default`, `e2e/base` or any `perm-*`.
  return validateTemplate(builtIn);
}

/**
 * step 1+2: path if starts with `./`, `/`, `../` OR ends in .ts/.js/.json/.csv.
 */
function isPath(arg: string): boolean {
  return (
    arg.startsWith('./') ||
    arg.startsWith('/') ||
    arg.startsWith('../') ||
    arg.endsWith('.ts') ||
    arg.endsWith('.js') ||
    arg.endsWith('.json') ||
    arg.endsWith('.csv')
  );
}

/**
 * JSON loader: read + JSON.parse, then a question interchange document is converted and any other value zod validated.
 * JSON parse errors bubble up with their default message; zod errors include field paths via `validateTemplate`.
 */
function loadJsonTemplate(absPath: string, externalIdPrefix: string): Template {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(absPath, 'utf8'));
  } catch (err) {
    throw new Error(`Failed to parse JSON template at ${absPath}: ${(err as Error).message}`, { cause: err });
  }
  if (isQuestionInterchangeEnvelope(raw)) {
    return templateFromParse(absPath, parseQuestionInterchange(raw), externalIdPrefix);
  }
  return validateTemplate(raw);
}

/** A JSON value carrying the question interchange format's marker, whatever else it holds. */
function isQuestionInterchangeEnvelope(raw: unknown): boolean {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    !Array.isArray(raw) &&
    (raw as { format?: unknown }).format === QUESTION_INTERCHANGE_FORMAT
  );
}

/** The English wording of `readCsv`'s refusal codes. */
const CSV_READ_ERRORS = {
  not_utf8: 'the file is not UTF-8 text; save it as CSV UTF-8',
  unclosed_quote: 'a quoted field is never closed'
} as const;

/**
 * CSV loader: the question interchange format's table form.
 */
function loadQuestionTable(absPath: string, externalIdPrefix: string): Template {
  const read = readCsv(readFileSync(absPath));
  if (!read.success) {
    throw new Error(`Failed to read question table at ${absPath}: ${CSV_READ_ERRORS[read.code]} (${read.code}).`);
  }
  return templateFromParse(absPath, unflattenQuestionTable(read.rows), externalIdPrefix);
}

/**
 * Convert an accepted document, or throw one error listing every issue of a refused one.
 */
function templateFromParse(
  absPath: string,
  parsed: QuestionInterchangeParseResult,
  externalIdPrefix: string
): Template {
  if (!parsed.success) {
    throw new Error(
      `Invalid question interchange file at ${absPath} (${parsed.issues.length} issue(s)):\n` +
        parsed.issues.map((issue) => `  - ${describeIssue(issue)}`).join('\n')
    );
  }
  return validateTemplate(templateFromQuestionInterchange(parsed.data, { externalIdPrefix }));
}

/** One issue as `<code> at <path>`, with the table form's row and column when present, and its params. */
function describeIssue({ code, path, row, column, params }: InterchangeIssue): string {
  const where = path.length > 0 ? path.join('.') : '(document)';
  const cell = [row !== undefined ? `row ${row}` : '', column !== undefined ? `column ${column}` : '']
    .filter(Boolean)
    .join(', ');
  const details = params ? ` ${JSON.stringify(params)}` : '';
  return `${code} at ${where}${cell ? ` (${cell})` : ''}${details}`;
}

/**
 * ts/.js loader: dynamic import => mod.default?? mod.template.
 * The `pathToFileURL` conversion is REQUIRED for absolute paths on all platforms (Windows/POSIX) — bare paths don't work with ESM `import()`.
 */
async function loadModuleTemplate(absPath: string): Promise<Template> {
  const url = pathToFileURL(absPath).href;
  let mod: { default?: unknown; template?: unknown };
  try {
    mod = await import(url);
  } catch (err) {
    throw new Error(`Failed to load template module at ${absPath}: ${(err as Error).message}`, {
      cause: err
    });
  }
  const candidate = mod.default ?? mod.template;
  if (candidate === undefined) {
    throw new Error(
      `Template module at ${absPath} has no default or named 'template' export. ` +
        'Export via `export default <template>` or `export const template = <template>`.'
    );
  }
  return validateTemplate(candidate);
}
