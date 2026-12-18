import fs from 'node:fs';
import path from 'node:path';
import {
  collectStrings,
  getHtmlTags,
  getPlaceholders,
  isMessageBranch,
  listMessageNodes,
  messageKeyPaths,
  readCatalogFile,
  readLocaleCatalog
} from './messageCatalog.ts';
import { MESSAGE_NAMESPACE_PREFIX } from '../../extensionContract.js';
import { instanceDir } from '../../instanceDir.js';

/**
 * Lays a deployment's `instance/messages/<locale>.json` files over the frontend's compiled message catalogues, adds the downstream message namespaces those files open, and makes the deployment's default locale Paraglide's base locale. `instance/` is the overlay directory `instanceDir` resolves: the repository's `instance/` unless `OPENVAA_INSTANCE_DIR` names another. Only node built-ins and relative imports are used, because `paraglide.options.ts` loads this module through Vite's config loader and `tsx`.
 */

/**
 * The options of {@link instanceInlangProject}.
 */
export interface InstanceProjectOptions extends InstanceMessagesOptions {
  /** The deployment's default locale, which becomes Paraglide's base locale: the messages' fallback and the locale outside a request. Omitted or equal to the frontend project's `baseLocale`, that base locale is kept. */
  defaultLocale?: string;
}

/**
 * Where the frontend and the instance overlay live.
 */
export interface InstanceMessagesOptions {
  /** The absolute path of `apps/frontend`, which holds `project.inlang/`. */
  frontendDir: string;
  /** The absolute path of the repository root. */
  repoRoot: string;
  /** The environment the overlay directory is read from by `instanceDir` (the process's by default). */
  env?: Record<string, string | undefined>;
  /** The deployment's default locale, whose overlay file must hold every downstream message namespace and whose texts fill a locale that lacks one. The frontend project's `baseLocale` when omitted. */
  defaultLocale?: string;
}

/**
 * What {@link readInstanceMessages} found in the overlay's message files.
 */
export interface InstanceMessages {
  /** Each locale that has an instance file mapped to the frontend messages it overrides, keyed by full translation key. */
  overrides: Map<string, Record<string, unknown>>;
  /** Each downstream message namespace (`ext.<name>`) mapped to its messages in each locale whose file holds it, keyed by full translation key. */
  extensions: Map<string, Map<string, Record<string, unknown>>>;
}

/**
 * Chooses the inlang project the Paraglide compiler reads. With instance message files, or a `defaultLocale` other than the frontend project's `baseLocale`, writes `.instance/project.inlang/settings.json` under the frontend directory: the frontend settings, with
 * - each `pathPattern` entry and each `modules` entry made relative to `.instance/`, the generated project's parent, against which inlang resolves them;
 * - each catalogue file that holds a key an instance file overrides replaced by its merged copies under `.instance/messages/` (see {@link writeMergedCatalogFiles}), so an instance message overrides the frontend message of the same key;
 * - one catalogue file per downstream message namespace appended, `.instance/messages/<locale>/ext.<name>.json` in every compiled locale (see {@link writeExtensionCatalogFiles});
 * - `baseLocale` replaced by `defaultLocale` when that differs.
 *
 * The base locale is not what a request is served in: each project's own default locale is served without a prefix, decided at run time by the `custom-project` strategy. The frontend catalogue the instance messages are validated against stays the frontend project's `baseLocale`.
 * @param options - See {@link InstanceProjectOptions}.
 * @returns `'./project.inlang'` without instance messages and with the frontend project's base locale, otherwise `'./.instance/project.inlang'`; both relative to the frontend directory.
 * @throws As {@link readInstanceMessages}, and when `defaultLocale` is not a compiled locale.
 */
export function instanceInlangProject({ frontendDir, repoRoot, env, defaultLocale }: InstanceProjectOptions): string {
  const { overrides, extensions } = readInstanceMessages({ frontendDir, repoRoot, env, defaultLocale });
  const frontendSettings = readFrontendSettings(frontendDir);
  const rebasesLocale = defaultLocale !== undefined && defaultLocale !== frontendSettings.baseLocale;
  if (rebasesLocale && !frontendSettings.locales.includes(defaultLocale))
    throw new Error(
      `The default locale '${defaultLocale}' is not a compiled locale, so it cannot be the base locale (compiled: ${frontendSettings.locales.join(', ')}).`
    );
  if (overrides.size === 0 && extensions.size === 0 && !rebasesLocale) return FRONTEND_PROJECT;
  const generatedDir = path.join(frontendDir, INSTANCE_PROJECT);
  // inlang resolves pattern entries and local module paths against the parent of the `.inlang` folder.
  const patternRoot = path.dirname(generatedDir);
  const settings = structuredClone(frontendSettings);
  if (rebasesLocale) settings.baseLocale = defaultLocale;
  settings.modules = settings.modules.map((entry) => relativePattern(patternRoot, path.resolve(frontendDir, entry)));
  const format = settings['plugin.inlang.messageFormat'];
  const mergedPatterns = writeMergedCatalogFiles({ frontendDir, patternRoot, settings: frontendSettings, overrides });
  format.pathPattern = [
    ...format.pathPattern.map((pattern) =>
      relativePattern(patternRoot, path.resolve(mergedPatterns.has(pattern) ? patternRoot : frontendDir, pattern))
    ),
    ...writeExtensionCatalogFiles({
      patternRoot,
      locales: frontendSettings.locales,
      defaultLocale: defaultLocale ?? frontendSettings.baseLocale,
      extensions
    })
  ];
  fs.mkdirSync(generatedDir, { recursive: true });
  fs.writeFileSync(path.join(generatedDir, 'settings.json'), `${JSON.stringify(settings, null, 2)}\n`);
  return INSTANCE_PROJECT;
}

/**
 * Validates every `instance/messages/*.json` file and returns the frontend messages they override.
 * @param options - See {@link InstanceMessagesOptions}.
 * @returns The `overrides` of {@link readInstanceMessages}.
 * @throws As {@link readInstanceMessages}.
 */
export function validateInstanceMessages(options: InstanceMessagesOptions): Map<string, Record<string, unknown>> {
  return readInstanceMessages(options).overrides;
}

/**
 * Lists every key of the downstream message namespaces the overlay's message files open.
 * @param options - See {@link InstanceMessagesOptions}.
 * @returns Each full translation key beginning `ext.`; empty without an overlay message file.
 * @throws As {@link readInstanceMessages}.
 */
export function extensionMessageKeys(options: InstanceMessagesOptions): Set<string> {
  const keys = new Set<string>();
  for (const byLocale of readInstanceMessages(options).extensions.values())
    for (const messages of byLocale.values()) for (const key of Object.keys(messages)) keys.add(key);
  return keys;
}

/**
 * Reads and validates every `instance/messages/*.json` file. A file name must be a locale of `project.inlang` `locales`, and its content a JSON object whose top-level keys are namespaces. Each message is classified by its flattened key, whichever way the file nests it:
 * - a key beginning `ext.` belongs to the downstream namespace `ext.<first segment>` and must name a message below it (`ext.<namespace>.<key>`). It is not checked against the frontend catalogue but must not be one of its keys; no key may be given twice by two spellings or be both a message and a prefix of another. A namespace must be in the default locale's file, and every other file that holds it must have the same keys, each with the same `{placeholder}` set;
 * - any other key must override a message of the base locale with the same `{placeholder}` set and HTML tag set.
 * @param options - See {@link InstanceMessagesOptions}.
 * @returns The overrides and the downstream namespaces; both empty when there is no file.
 * @throws If a file or directory is a symbolic link, or a file breaks one of the rules above; the error names the file and the key.
 */
export function readInstanceMessages({
  frontendDir,
  repoRoot,
  env,
  defaultLocale
}: InstanceMessagesOptions): InstanceMessages {
  const overrides = new Map<string, Record<string, unknown>>();
  const extensions = new Map<string, Map<string, Record<string, unknown>>>();
  const messagesDir = path.join(instanceDir({ repoRoot, env }), MESSAGES_DIR_NAME);
  const messagesLabel = path.relative(repoRoot, messagesDir).split(path.sep).join('/');
  const files = listInstanceMessageFiles(messagesDir, messagesLabel);
  if (files.length === 0) return { overrides, extensions };
  const settings = readFrontendSettings(frontendDir);
  const frontendCatalog = readLocaleCatalog({
    frontendDir,
    locale: settings.baseLocale,
    pathPatterns: settings['plugin.inlang.messageFormat'].pathPattern
  });
  for (const filename of files) {
    const label = `${messagesLabel}/${filename}`;
    const locale = filename.replace(/\.json$/, '');
    if (!settings.locales.includes(locale))
      throw new Error(
        `${label}: '${locale}' is not a compiled locale. Name the file after one of: ${settings.locales.join(', ')}.`
      );
    const nodes = listMessageNodes(parseObject(path.join(messagesDir, filename), label));
    const messages: Record<string, unknown> = {};
    for (const { key, node } of nodes) if (!isExtensionKey(key)) messages[key] = node;
    for (const [key, override] of Object.entries(messages)) {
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
    overrides.set(locale, messages);
    const namespaces = groupExtensionMessages({
      nodes: nodes.filter(({ key }) => isExtensionKey(key)),
      label,
      frontendCatalog
    });
    for (const [namespace, namespaceMessages] of namespaces) {
      const byLocale = extensions.get(namespace) ?? new Map<string, Record<string, unknown>>();
      byLocale.set(locale, namespaceMessages);
      extensions.set(namespace, byLocale);
    }
  }
  assertExtensionLocalesAgree({ extensions, defaultLocale: defaultLocale ?? settings.baseLocale, messagesLabel });
  return { overrides, extensions };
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

/** The bare namespace prefix, `ext`, which no message may be. */
const BARE_EXTENSION_PREFIX = MESSAGE_NAMESPACE_PREFIX.slice(0, -1);

function isExtensionKey(key: string): boolean {
  return key === BARE_EXTENSION_PREFIX || key.startsWith(MESSAGE_NAMESPACE_PREFIX);
}

/**
 * Groups one file's downstream messages by namespace, refusing a key that names no message below a namespace, a key of the frontend catalogue, a key given twice and a key that is also a prefix of another.
 */
function groupExtensionMessages({
  nodes,
  label,
  frontendCatalog
}: {
  nodes: ReadonlyArray<{ key: string; node: unknown; at: Array<string> }>;
  label: string;
  frontendCatalog: Record<string, unknown>;
}): Map<string, Record<string, unknown>> {
  const seen = new Map<string, Array<string>>();
  for (const { key, at } of nodes) {
    const segments = key.split('.');
    if (segments.length < 3 || segments.includes(''))
      throw new Error(
        `${label}: '${key}' is not a downstream message: a key beginning '${MESSAGE_NAMESPACE_PREFIX}' must name a namespace and a message below it, ${MESSAGE_NAMESPACE_PREFIX}<namespace>.<key>.`
      );
    if (Object.hasOwn(frontendCatalog, key))
      throw new Error(
        `${label}: '${key}' is a message of the frontend catalogue; a downstream namespace must not shadow it.`
      );
    const earlier = seen.get(key);
    if (earlier)
      throw new Error(`${label}: '${key}' is given twice, as ${earlier.join(' > ')} and as ${at.join(' > ')}.`);
    seen.set(key, at);
  }
  for (const key of seen.keys()) {
    const segments = key.split('.');
    for (let length = 3; length < segments.length; length++) {
      const prefix = segments.slice(0, length).join('.');
      if (seen.has(prefix))
        throw new Error(
          `${label}: '${prefix}' is a message and also a prefix of the message '${key}'; it can be only one.`
        );
    }
  }
  const namespaces = new Map<string, Record<string, unknown>>();
  for (const { key, node } of nodes) {
    const namespace = key.split('.').slice(0, 2).join('.');
    const messages = namespaces.get(namespace) ?? {};
    messages[key] = node;
    namespaces.set(namespace, messages);
  }
  return namespaces;
}

/**
 * Asserts that the default locale's file holds every downstream namespace, and that every other file holding one has its keys, each with its `{placeholder}` set.
 */
function assertExtensionLocalesAgree({
  extensions,
  defaultLocale,
  messagesLabel
}: {
  extensions: Map<string, Map<string, Record<string, unknown>>>;
  defaultLocale: string;
  messagesLabel: string;
}): void {
  const defaultLabel = `${messagesLabel}/${defaultLocale}.json`;
  for (const [namespace, byLocale] of extensions) {
    const reference = byLocale.get(defaultLocale);
    if (!reference) {
      const [holder] = byLocale.keys();
      throw new Error(
        `${messagesLabel}/${holder}.json: the namespace '${namespace}' must also be in ${defaultLabel}, the default locale, whose texts fill every locale without it.`
      );
    }
    for (const [locale, messages] of byLocale) {
      if (locale === defaultLocale) continue;
      const label = `${messagesLabel}/${locale}.json`;
      for (const key of Object.keys(reference))
        if (!Object.hasOwn(messages, key))
          throw new Error(
            `${label}: '${key}' is missing; a file that holds '${namespace}' must have every key ${defaultLabel} gives it.`
          );
      for (const [key, message] of Object.entries(messages)) {
        if (!Object.hasOwn(reference, key))
          throw new Error(
            `${label}: '${key}' is not in ${defaultLabel}; a file that holds '${namespace}' must have only the keys ${defaultLabel} gives it.`
          );
        const expected = describeSignature(reference[key]).placeholders;
        const actual = describeSignature(message).placeholders;
        if (expected !== actual)
          throw new Error(
            `${label}: '${key}' must use the placeholders of ${defaultLabel}, ${expected}, but uses ${actual}.`
          );
      }
    }
  }
}

/**
 * Writes one catalogue file per downstream namespace in every compiled locale, at `.instance/messages/<locale>/<namespace>.json` under `patternRoot`: the locale's own messages of the namespace, or the default locale's when its file lacks the namespace. Each file holds the namespace as its single top-level key with the messages nested by the rest of their keys, in key order, so every spelling of the same messages writes the same bytes.
 * @returns The files' `pathPattern` entries, relative to `patternRoot`, in namespace order.
 */
function writeExtensionCatalogFiles({
  patternRoot,
  locales,
  defaultLocale,
  extensions
}: {
  patternRoot: string;
  locales: ReadonlyArray<string>;
  defaultLocale: string;
  extensions: Map<string, Map<string, Record<string, unknown>>>;
}): Array<string> {
  const patterns: Array<string> = [];
  for (const namespace of [...extensions.keys()].sort()) {
    const byLocale = extensions.get(namespace)!;
    const pattern = path.join(patternRoot, MERGED_MESSAGES_DIR, '{locale}', `${namespace}.json`);
    for (const locale of locales) {
      const messages = byLocale.get(locale) ?? byLocale.get(defaultLocale)!;
      const tree: Record<string, unknown> = {};
      for (const key of Object.keys(messages).sort())
        setAtPath(tree, key.slice(namespace.length + 1).split('.'), messages[key]);
      const target = pattern.split('{locale}').join(locale);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `${JSON.stringify({ [namespace]: tree }, null, 2)}\n`);
    }
    patterns.push(relativePattern(patternRoot, pattern));
  }
  return patterns;
}

/** The frontend's own inlang project, relative to the frontend directory. */
const FRONTEND_PROJECT = './project.inlang';

/** The generated inlang project, relative to the frontend directory. */
const INSTANCE_PROJECT = './.instance/project.inlang';

/** The directory of the instance message files, inside the overlay directory. */
const MESSAGES_DIR_NAME = 'messages';

/** The fields of `project.inlang/settings.json` read here; the rest is copied unchanged. */
interface InlangSettings {
  baseLocale: string;
  locales: Array<string>;
  modules: Array<string>;
  'plugin.inlang.messageFormat': { pathPattern: Array<string> };
  [key: string]: unknown;
}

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
 * Lists the `.json` file names of the overlay's messages directory `dir`, refusing symbolic links. `label` names the directory in errors, relative to the repository root.
 */
function listInstanceMessageFiles(dir: string, label: string): Array<string> {
  if (isSymbolicLink(dir)) throw new Error(`${label} is a symbolic link; it must be a directory.`);
  if (!fs.existsSync(dir)) return [];
  if (!fs.lstatSync(dir).isDirectory()) throw new Error(`${label} must be a directory.`);
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort();
  for (const name of files) {
    const stats = fs.lstatSync(path.join(dir, name));
    if (stats.isSymbolicLink())
      throw new Error(`${label}/${name} is a symbolic link; symbolic links are not allowed in ${label}.`);
    if (!stats.isFile()) throw new Error(`${label}/${name} must be a regular file.`);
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
 * Writes, for each frontend catalogue file that holds a key an instance file overrides, a copy of that file in every compiled locale at its `pathPattern` entry resolved against `patternRoot`, with the overrides of its locale in place, and removes the copies a previous run wrote. The generated project lists such a copy in the frontend file's place, so no key reaches the inlang SDK twice: its import of a duplicate key takes minutes on the full catalogue.
 * @returns The `pathPattern` entries whose files were copied.
 */
function writeMergedCatalogFiles({
  frontendDir,
  patternRoot,
  settings,
  overrides
}: {
  frontendDir: string;
  patternRoot: string;
  settings: InlangSettings;
  overrides: Map<string, Record<string, unknown>>;
}): Set<string> {
  fs.rmSync(path.join(patternRoot, MERGED_MESSAGES_DIR), { recursive: true, force: true });
  const overriddenKeys = new Set([...overrides.values()].flatMap((messages) => Object.keys(messages)));
  const merged = new Set<string>();
  for (const pattern of settings['plugin.inlang.messageFormat'].pathPattern) {
    const baseKeyPaths = messageKeyPaths(readCatalogFile(frontendDir, pattern, settings.baseLocale));
    if (![...baseKeyPaths.keys()].some((key) => overriddenKeys.has(key))) continue;
    for (const locale of settings.locales) {
      const content = readCatalogFile(frontendDir, pattern, locale);
      const keyPaths = messageKeyPaths(content);
      for (const [key, message] of Object.entries(overrides.get(locale) ?? {})) {
        const keyPath = keyPaths.get(key) ?? baseKeyPaths.get(key);
        if (keyPath) setAtPath(content, keyPath, message);
      }
      const target = path.resolve(patternRoot, pattern.split('{locale}').join(locale));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `${JSON.stringify(content, null, 2)}\n`);
    }
    merged.add(pattern);
  }
  return merged;
}

/** The directory of the merged catalogue copies, relative to the generated project's parent. */
const MERGED_MESSAGES_DIR = 'messages';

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
