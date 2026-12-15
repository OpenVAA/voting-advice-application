import fs from 'node:fs';
import path from 'node:path';
import {
  collectStrings,
  flattenMessageNodes,
  getHtmlTags,
  getPlaceholders,
  isMessageBranch,
  readLocaleCatalog
} from './messageCatalog.ts';

/**
 * Lays a deployment's `instance/messages/<locale>.json` files over the frontend's compiled message catalogues, and makes the deployment's default locale Paraglide's base locale. Only node built-ins and relative imports are used, because `paraglide.options.ts` loads this module through Vite's config loader and `tsx`.
 */

/**
 * The options of {@link instanceInlangProject}.
 */
export interface InstanceProjectOptions extends InstanceMessagesOptions {
  /** The locale served without a prefix, the deployment's default locale. Omitted or equal to the frontend project's `baseLocale`, that base locale is kept. */
  defaultLocale?: string;
}

/**
 * Where the frontend and the instance overlay live.
 */
export interface InstanceMessagesOptions {
  /** The absolute path of `apps/frontend`, which holds `project.inlang/`. */
  frontendDir: string;
  /** The absolute path of the repository root, which holds `instance/`. */
  repoRoot: string;
}

/**
 * Chooses the inlang project the Paraglide compiler reads. With instance message files, or a `defaultLocale` other than the frontend project's `baseLocale`, writes `.instance/project.inlang/settings.json` under the frontend directory: the frontend settings with each `pathPattern` entry and each local `modules` entry (a path, not a URL) rebased to the generated folder, except that a catalogue file holding a key an instance file overrides is replaced by merged copies under `.instance/messages/` (see {@link writeMergedCatalogFiles}), so an instance message overrides the frontend message of the same key, and `baseLocale` replaced by `defaultLocale` when that differs.
 *
 * Paraglide's `url` strategy serves the base locale without a prefix, so the given locale is the one served at `/`. The frontend catalogue the instance messages are validated against stays the frontend project's `baseLocale`.
 * @param options - See {@link InstanceProjectOptions}.
 * @returns `'./project.inlang'` without instance messages and with the frontend project's base locale, otherwise `'./.instance/project.inlang'`; both relative to the frontend directory.
 * @throws As {@link validateInstanceMessages}, and when `defaultLocale` is not a compiled locale.
 */
export function instanceInlangProject({ frontendDir, repoRoot, defaultLocale }: InstanceProjectOptions): string {
  const messageLocales = validateInstanceMessages({ frontendDir, repoRoot });
  const frontendSettings = readFrontendSettings(frontendDir);
  const rebasesLocale = defaultLocale !== undefined && defaultLocale !== frontendSettings.baseLocale;
  if (rebasesLocale && !frontendSettings.locales.includes(defaultLocale))
    throw new Error(
      `The default locale '${defaultLocale}' is not a compiled locale, so it cannot be the base locale (compiled: ${frontendSettings.locales.join(', ')}).`
    );
  if (messageLocales.length === 0 && !rebasesLocale) return FRONTEND_PROJECT;
  const generatedDir = path.join(frontendDir, INSTANCE_PROJECT);
  // inlang resolves pattern entries and local module paths against the parent of the `.inlang` folder.
  const patternRoot = path.dirname(generatedDir);
  const settings = structuredClone(frontendSettings);
  if (rebasesLocale) settings.baseLocale = defaultLocale;
  if (settings.modules)
    settings.modules = settings.modules.map((entry) =>
      URL_SCHEME.test(entry) ? entry : relativePattern(patternRoot, path.resolve(frontendDir, entry))
    );
  const format = settings['plugin.inlang.messageFormat'];
  const mergedPatterns = writeMergedCatalogFiles({
    frontendDir,
    repoRoot,
    patternRoot,
    settings: frontendSettings,
    messageLocales
  });
  format.pathPattern = format.pathPattern.map((pattern) =>
    relativePattern(patternRoot, path.resolve(mergedPatterns.has(pattern) ? patternRoot : frontendDir, pattern))
  );
  fs.mkdirSync(generatedDir, { recursive: true });
  fs.writeFileSync(path.join(generatedDir, 'settings.json'), `${JSON.stringify(settings, null, 2)}\n`);
  return INSTANCE_PROJECT;
}

/**
 * Validates every `instance/messages/*.json` file against the frontend catalogue. A file name must be a locale of `project.inlang` `locales`, its content a JSON object whose top-level keys are namespaces, and every message it holds must override a message of the base locale with the same `{placeholder}` set and HTML tag set.
 * @param options - See {@link InstanceMessagesOptions}.
 * @returns The locales that have an instance file, empty when there is none.
 * @throws If a file or directory is a symbolic link, or a file breaks one of the rules above; the error names the file and the key.
 */
export function validateInstanceMessages({ frontendDir, repoRoot }: InstanceMessagesOptions): Array<string> {
  const files = listInstanceMessageFiles(repoRoot);
  if (files.length === 0) return [];
  const settings = readFrontendSettings(frontendDir);
  const frontendCatalog = readLocaleCatalog({
    frontendDir,
    locale: settings.baseLocale,
    pathPatterns: settings['plugin.inlang.messageFormat'].pathPattern
  });
  return files.map((filename) => {
    const label = `${INSTANCE_MESSAGES_DIR}/${filename}`;
    const locale = filename.replace(/\.json$/, '');
    if (!settings.locales.includes(locale))
      throw new Error(
        `${label}: '${locale}' is not a compiled locale. Name the file after one of: ${settings.locales.join(', ')}.`
      );
    const content = parseObject(path.join(repoRoot, INSTANCE_MESSAGES_DIR, filename), label);
    for (const [key, override] of Object.entries(flattenMessageNodes(content))) {
      if (!Object.hasOwn(frontendCatalog, key))
        throw new Error(`${label}: '${key}' is not a message of the frontend catalogue, so it cannot be overridden.`);
      const frontend = describeSignature(frontendCatalog[key]);
      const instance = describeSignature(override);
      if (frontend.placeholders !== instance.placeholders)
        throw new Error(
          `${label}: '${key}' must use the placeholders of the frontend message, ${frontend.placeholders}, but uses ${instance.placeholders}.`
        );
      if (frontend.tags !== instance.tags)
        throw new Error(
          `${label}: '${key}' must use the HTML tags of the frontend message, ${frontend.tags}, but uses ${instance.tags}.`
        );
    }
    return locale;
  });
}

/**
 * Options for {@link assertSupportedLocalesCompiled}.
 */
export interface SupportedLocalesOptions {
  /** The locales a deployment offers, `staticSettings.supportedLocales`. */
  supportedLocales: ReadonlyArray<{ code: string }>;
  /** The locales with a compiled catalogue, `project.inlang` `locales`. */
  compiledLocales: ReadonlyArray<string>;
}

/**
 * Asserts that every locale a deployment offers has a compiled message catalogue.
 * @param options - See {@link SupportedLocalesOptions}.
 * @throws Naming each offered locale that has no compiled catalogue.
 */
export function assertSupportedLocalesCompiled({ supportedLocales, compiledLocales }: SupportedLocalesOptions): void {
  const missing = supportedLocales.map(({ code }) => code).filter((code) => !compiledLocales.includes(code));
  if (missing.length === 0) return;
  throw new Error(
    `staticSettings.supportedLocales offers ${missing.map((code) => `'${code}'`).join(', ')}, which has no compiled message catalogue (compiled: ${compiledLocales.join(', ')}). A locale needs a full catalogue under apps/frontend/messages/ and an entry in apps/frontend/project.inlang/settings.json locales before an instance can offer it.`
  );
}

/** The frontend's own inlang project, relative to the frontend directory. */
const FRONTEND_PROJECT = './project.inlang';

/** The generated inlang project, relative to the frontend directory. */
const INSTANCE_PROJECT = './.instance/project.inlang';

/** The directory of the instance message files, relative to the repository root. */
const INSTANCE_MESSAGES_DIR = 'instance/messages';

/** The fields of `project.inlang/settings.json` read here; the rest is copied unchanged. */
interface InlangSettings {
  baseLocale: string;
  locales: Array<string>;
  modules?: Array<string>;
  'plugin.inlang.messageFormat': { pathPattern: Array<string> };
  [key: string]: unknown;
}

/** A `modules` entry with a scheme, such as `https:`, is a URL that inlang fetches rather than a path it reads. */
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

function readFrontendSettings(frontendDir: string): InlangSettings {
  return JSON.parse(fs.readFileSync(path.join(frontendDir, FRONTEND_PROJECT, 'settings.json'), 'utf8'));
}

/**
 * A pattern path relative to `from`, with posix separators and a leading `./` or `../`.
 */
function relativePattern(from: string, to: string): string {
  const relative = path.relative(from, to).split(path.sep).join('/');
  return relative === '..' || relative.startsWith('../') ? relative : `./${relative}`;
}

/**
 * Lists the `.json` file names of `instance/messages`, refusing symbolic links.
 */
function listInstanceMessageFiles(repoRoot: string): Array<string> {
  const dir = path.join(repoRoot, INSTANCE_MESSAGES_DIR);
  if (isSymbolicLink(dir)) throw new Error(`${INSTANCE_MESSAGES_DIR} is a symbolic link; it must be a directory.`);
  if (!fs.existsSync(dir)) return [];
  if (!fs.lstatSync(dir).isDirectory()) throw new Error(`${INSTANCE_MESSAGES_DIR} must be a directory.`);
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort();
  for (const name of files) {
    const stats = fs.lstatSync(path.join(dir, name));
    if (stats.isSymbolicLink())
      throw new Error(
        `${INSTANCE_MESSAGES_DIR}/${name} is a symbolic link; symbolic links are not allowed in ${INSTANCE_MESSAGES_DIR}.`
      );
    if (!stats.isFile()) throw new Error(`${INSTANCE_MESSAGES_DIR}/${name} must be a regular file.`);
  }
  return files;
}

function isSymbolicLink(file: string): boolean {
  try {
    return fs.lstatSync(file).isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * Writes, for each frontend catalogue file that holds a key an instance file overrides, a copy of that file in every compiled locale to `<patternRoot>/<the file's path under the frontend directory>`, with the overrides of its locale in place, and removes the copies a previous run wrote. The generated project lists such a copy in the frontend file's place, so no key reaches the inlang SDK twice: its import of a duplicate key takes minutes on the full catalogue.
 * @returns The `pathPattern` entries whose files were copied; each entry, resolved against `patternRoot`, names its copies.
 */
function writeMergedCatalogFiles({
  frontendDir,
  repoRoot,
  patternRoot,
  settings,
  messageLocales
}: InstanceMessagesOptions & {
  patternRoot: string;
  settings: InlangSettings;
  messageLocales: ReadonlyArray<string>;
}): Set<string> {
  const mergedDir = path.join(patternRoot, MERGED_MESSAGES_DIR);
  fs.rmSync(mergedDir, { recursive: true, force: true });
  const overrides = new Map(
    messageLocales.map((locale) => [
      locale,
      flattenMessageNodes(
        parseObject(
          path.join(repoRoot, INSTANCE_MESSAGES_DIR, `${locale}.json`),
          `${INSTANCE_MESSAGES_DIR}/${locale}.json`
        )
      )
    ])
  );
  const overriddenKeys = new Set([...overrides.values()].flatMap((messages) => Object.keys(messages)));
  const merged = new Set<string>();
  for (const pattern of settings['plugin.inlang.messageFormat'].pathPattern) {
    const baseKeyPaths = messageKeyPaths(readCatalogFile(frontendDir, pattern, settings.baseLocale));
    if (![...baseKeyPaths.keys()].some((key) => overriddenKeys.has(key))) continue;
    const relative = path.relative(frontendDir, path.resolve(frontendDir, pattern));
    if (!relative.startsWith(`${MERGED_MESSAGES_DIR}${path.sep}`))
      throw new Error(
        `The catalogue pattern ${pattern} is not under ${MERGED_MESSAGES_DIR}/, so no merged copy of it can be written.`
      );
    for (const locale of settings.locales) {
      const content = readCatalogFile(frontendDir, pattern, locale);
      for (const [key, message] of Object.entries(overrides.get(locale) ?? {})) {
        const keyPath = messageKeyPaths(content).get(key) ?? baseKeyPaths.get(key);
        if (keyPath) setAtPath(content, keyPath, message);
      }
      const target = path.join(patternRoot, relative.split('{locale}').join(locale));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `${JSON.stringify(content, null, 2)}\n`);
    }
    merged.add(pattern);
  }
  return merged;
}

/** The directory of the frontend catalogue files, relative to the frontend directory, and of their merged copies, relative to the generated project's parent. */
const MERGED_MESSAGES_DIR = 'messages';

function readCatalogFile(frontendDir: string, pattern: string, locale: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.resolve(frontendDir, pattern.split('{locale}').join(locale)), 'utf8'));
}

/**
 * Maps each full translation key of a catalogue file to the property path that holds its message.
 */
function messageKeyPaths(content: Record<string, unknown>): Map<string, Array<string>> {
  const paths = new Map<string, Array<string>>();
  for (const [namespace, tree] of Object.entries(content)) collectKeyPaths(tree, namespace, [namespace], paths);
  return paths;
}

function collectKeyPaths(tree: unknown, key: string, at: Array<string>, paths: Map<string, Array<string>>): void {
  if (!isMessageBranch(tree)) {
    paths.set(key, at);
    return;
  }
  for (const [child, value] of Object.entries(tree)) collectKeyPaths(value, `${key}.${child}`, [...at, child], paths);
}

function setAtPath(content: Record<string, unknown>, at: ReadonlyArray<string>, value: unknown): void {
  let node = content;
  for (const segment of at.slice(0, -1)) {
    if (!isMessageBranch(node[segment])) node[segment] = {};
    node = node[segment] as Record<string, unknown>;
  }
  node[at[at.length - 1]] = value;
}

/**
 * Reads a JSON file that must hold an object at its top level.
 */
function parseObject(file: string, label: string): Record<string, unknown> {
  let content: unknown;
  try {
    content = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error
    });
  }
  if (typeof content !== 'object' || content === null || Array.isArray(content))
    throw new Error(`${label} must hold a JSON object whose keys are message namespaces.`);
  return content as Record<string, unknown>;
}

/**
 * The placeholder set and HTML tag set of every string of a message, each written as one comparable string.
 */
function describeSignature(message: unknown): { placeholders: string; tags: string } {
  const strings: Array<[string, string]> = [];
  collectStrings(message, '', strings);
  const texts = strings.map(([, text]) => text);
  const placeholders = [...new Set(texts.flatMap(getPlaceholders))].sort();
  const tags = [...new Set(texts.flatMap(getHtmlTags))].sort();
  return {
    placeholders: `{${placeholders.join('}, {')}}`.replace(/^\{\}$/, 'none'),
    tags: tags.length ? tags.map((tag) => `<${tag}>`).join(', ') : 'none'
  };
}
