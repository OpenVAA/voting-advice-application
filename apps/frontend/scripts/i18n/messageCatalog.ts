import fs from 'node:fs';
import path from 'node:path';

/**
 * Reads the Paraglide message catalogue files in `apps/frontend/messages/`. Only node built-ins and relative imports are used, because `paraglide.options.ts` reaches this module through Vite's config loader and `tsx`, neither of which resolves the SvelteKit path aliases.
 */

/**
 * Options for {@link readLocaleCatalog}.
 */
export interface ReadLocaleCatalogOptions {
  /** The directory the `pathPatterns` resolve against, the parent of the `.inlang` project folder. */
  frontendDir: string;
  /** The locale whose files are read. */
  locale: string;
  /** The `plugin.inlang.messageFormat` `pathPattern` entries, each holding `{locale}`. */
  pathPatterns: ReadonlyArray<string>;
}

/**
 * Reads every catalogue file of one locale. Each file's single top-level key is its namespace, which starts every key of the file.
 * @param options - See {@link ReadLocaleCatalogOptions}.
 * @returns A map from each full translation key to its message node; a variant message is one entry.
 * @throws If a listed file does not exist or does not parse.
 */
export function readLocaleCatalog({
  frontendDir,
  locale,
  pathPatterns
}: ReadLocaleCatalogOptions): Record<string, unknown> {
  const catalog: Record<string, unknown> = {};
  for (const pattern of pathPatterns)
    Object.assign(catalog, flattenMessageNodes(readCatalogFile(frontendDir, pattern, locale)));
  return catalog;
}

/**
 * Reads one locale's file of a catalogue pattern.
 * @param frontendDir - The directory `pattern` resolves against.
 * @param pattern - A `plugin.inlang.messageFormat` `pathPattern` entry, holding `{locale}`.
 * @param locale - The locale substituted for `{locale}`.
 * @returns The parsed file.
 * @throws If the file does not exist or does not parse.
 */
export function readCatalogFile(frontendDir: string, pattern: string, locale: string): Record<string, unknown> {
  const file = path.resolve(frontendDir, pattern.split('{locale}').join(locale));
  if (!fs.existsSync(file)) throw new Error(`The message catalogue file ${file} does not exist.`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * Flattens a whole message file, whose top-level keys are namespaces, into its messages.
 * @param content - The parsed file.
 * @returns A map from each full translation key to its message node; a variant message is one entry.
 */
export function flattenMessageNodes(content: Record<string, unknown>): Record<string, unknown> {
  const messages: Record<string, unknown> = {};
  walkMessageFile(content, (key, node) => {
    messages[key] = node;
  });
  return messages;
}

/**
 * Maps each full translation key of a message file to the property path that holds its message. A key alone does not give the path, because a namespace such as `adminApp.common` holds dots.
 * @param content - The parsed file.
 * @returns A map from each full translation key to its property path.
 */
export function messageKeyPaths(content: Record<string, unknown>): Map<string, Array<string>> {
  const paths = new Map<string, Array<string>>();
  walkMessageFile(content, (key, _node, at) => {
    paths.set(key, at);
  });
  return paths;
}

/**
 * Lists every message of a file, whose top-level keys are namespaces, in file order, keeping a key that two spellings give twice (`{"a.b": …}` and `{"a": {"b": …}}`), which {@link flattenMessageNodes} collapses.
 * @param content - The parsed file.
 * @returns Each message's full translation key, node and property path.
 */
export function listMessageNodes(
  content: Record<string, unknown>
): Array<{ key: string; node: unknown; at: Array<string> }> {
  const messages: Array<{ key: string; node: unknown; at: Array<string> }> = [];
  walkMessageFile(content, (key, node, at) => {
    messages.push({ key, node, at });
  });
  return messages;
}

/**
 * Calls `visit` with every message of a file, whose top-level keys are namespaces: its full translation key, its node and its property path.
 */
function walkMessageFile(
  content: Record<string, unknown>,
  visit: (key: string, node: unknown, at: Array<string>) => void
): void {
  for (const [namespace, tree] of Object.entries(content)) walkMessageTree(tree, namespace, [namespace], visit);
}

function walkMessageTree(
  tree: unknown,
  key: string,
  at: Array<string>,
  visit: (key: string, node: unknown, at: Array<string>) => void
): void {
  if (!isMessageBranch(tree)) {
    visit(key, tree, at);
    return;
  }
  for (const [child, value] of Object.entries(tree)) walkMessageTree(value, `${key}.${child}`, [...at, child], visit);
}

/**
 * Flattens a message tree into dot-separated key paths. Inlang variant arrays and bare variant objects (carrying `declarations`, `selectors` or `match`) are single leaves.
 * @param tree - The message tree, or a single message.
 * @param prefix - The key path of `tree`.
 * @returns The key paths of every message in `tree`.
 */
export function flattenMessageKeys(tree: unknown, prefix: string): Array<string> {
  return Object.keys(flattenMessageNodes({ [prefix]: tree }));
}

/**
 * Whether a node of a message tree is a branch rather than a message: an object that is neither a variant array nor a bare variant object.
 * @typeParam TBranch - The branch type the caller's tree uses.
 */
export function isMessageBranch<TBranch extends object = Record<string, unknown>>(tree: unknown): tree is TBranch {
  return (
    typeof tree === 'object' &&
    tree !== null &&
    !Array.isArray(tree) &&
    !('declarations' in tree || 'selectors' in tree || 'match' in tree)
  );
}

/**
 * Collect every string of a node. A plain message is keyed by its key path (`common.info`). A variant message contributes each text of its `match`, keyed by its key path, the variant's index and the match key (`questions.category.numQuestions#0/numQuestions=1`); its `declarations` and `selectors` are not collected.
 * @param node - Any node of a message tree.
 * @param key - The key path of `node`, or `''` for a whole file.
 * @param out - The list the `[key, text]` pairs are appended to.
 */
export function collectStrings(node: unknown, key: string, out: Array<[string, string]>): void {
  if (typeof node === 'string') {
    out.push([key, node]);
  } else if (Array.isArray(node)) {
    node.forEach((item, index) =>
      isVariantMessage(item)
        ? collectVariantTexts(item, `${key}#${index}`, out)
        : collectStrings(item, `${key}#${index}`, out)
    );
  } else if (isVariantMessage(node)) {
    collectVariantTexts(node, `${key}#0`, out);
  } else if (typeof node === 'object' && node !== null) {
    for (const [child, value] of Object.entries(node)) collectStrings(value, key ? `${key}.${child}` : child, out);
  }
}

/**
 * Whether a node is a variant message, by its shape: an object, not an array, holding `match` together with `declarations` or `selectors`.
 * @param node - Any node of a message tree.
 * @returns True if `node` is a variant message.
 */
export function isVariantMessage(node: unknown): node is { match?: Record<string, unknown> } {
  return (
    typeof node === 'object' &&
    node !== null &&
    !Array.isArray(node) &&
    'match' in node &&
    ('declarations' in node || 'selectors' in node)
  );
}

/**
 * Collect the texts of a variant's `match`, each keyed by the variant's key and its match key.
 * @param variant - A variant message.
 * @param key - The key of the variant, including its index.
 * @param out - The list the `[key, text]` pairs are appended to.
 */
export function collectVariantTexts(
  variant: { match?: Record<string, unknown> },
  key: string,
  out: Array<[string, string]>
): void {
  for (const [matchKey, text] of Object.entries(variant.match ?? {})) collectStrings(text, `${key}/${matchKey}`, out);
}

/**
 * @param value - A message string.
 * @returns The distinct `{placeholder}` names `value` uses, sorted.
 */
export function getPlaceholders(value: string): Array<string> {
  return [...new Set([...value.matchAll(/\{([^{}]*)\}/g)].map((match) => match[1]))].sort();
}

/**
 * @param value - A message string.
 * @returns The distinct HTML tag names `value` opens or closes, lower-cased and sorted.
 */
export function getHtmlTags(value: string): Array<string> {
  return [...new Set([...value.matchAll(/<\/?([a-zA-Z][\w-]*)/g)].map((match) => match[1].toLowerCase()))].sort();
}

/**
 * Sets the value at a property path of a message tree, creating the branches the path lacks.
 * @param content - The tree, changed in place.
 * @param at - The property path, as {@link messageKeyPaths} gives it.
 * @param value - The message to set.
 */
export function setAtPath(content: Record<string, unknown>, at: ReadonlyArray<string>, value: unknown): void {
  let node = content;
  for (const segment of at.slice(0, -1)) {
    if (!isMessageBranch(node[segment])) node[segment] = {};
    node = node[segment] as Record<string, unknown>;
  }
  node[at[at.length - 1]] = value;
}

/**
 * The placeholder set and HTML tag set of every string of a message, each written as one comparable string.
 * @param message - A message node.
 * @returns The two sets, `none` for an empty one.
 */
export function describeSignature(message: unknown): { placeholders: string; tags: string } {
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
