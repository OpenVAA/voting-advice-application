import fs from 'node:fs';
import path from 'node:path';
import { describeSignature, setAtPath } from './messageCatalog.ts';
import { MESSAGE_NAMESPACE_PREFIX } from '../../extensionContract.js';

/**
 * The downstream message namespaces a deployment's message files open, whose keys begin `ext.`: their grouping, the check that the locales agree, and the catalogue files written for them. Only node built-ins and relative imports are used, because `paraglide.options.ts` reaches this module through Vite's config loader and `tsx`.
 */

/**
 * Whether a translation key belongs to the downstream messages, by its prefix.
 * @param key - A full translation key.
 * @returns True for `ext` and every key beginning `ext.`.
 */
export function isExtensionKey(key: string): boolean {
  return key === BARE_EXTENSION_PREFIX || key.startsWith(MESSAGE_NAMESPACE_PREFIX);
}

/** The bare namespace prefix, `ext`, which no message may be. */
const BARE_EXTENSION_PREFIX = MESSAGE_NAMESPACE_PREFIX.slice(0, -1);

/**
 * Groups one file's downstream messages by namespace, refusing a key that names no message below a namespace, a key of the frontend catalogue, a key given twice and a key that is also a prefix of another.
 * @param options - `nodes`, the file's downstream messages; `label`, the file's name in errors; `frontendCatalog`, the frontend's messages by full translation key.
 * @returns Each namespace (`ext.<name>`) mapped to its messages, keyed by full translation key.
 * @throws When a key is refused; the error names the file and the key.
 */
export function groupExtensionMessages({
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
 * @param options - `extensions`, each namespace mapped to its messages in each locale whose file holds it; `defaultLocale`; `messagesLabel`, the messages directory's name in errors.
 * @throws When a file breaks the rule; the error names the file and the namespace or key.
 */
export function assertExtensionLocalesAgree({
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
 * Writes one catalogue file per downstream namespace in every compiled locale, at `<locale>/<namespace>.json` under `outputDir`: the locale's own messages of the namespace, or the default locale's when its file lacks the namespace. Each file holds the namespace as its single top-level key with the messages nested by the rest of their keys, in key order, so every spelling of the same messages writes the same bytes.
 * @param options - `outputDir`, the absolute directory written to; `locales`, the compiled locales; `defaultLocale`; `extensions`, as {@link assertExtensionLocalesAgree} accepts them.
 * @returns The files' absolute path patterns, each holding `{locale}`, in namespace order.
 */
export function writeExtensionCatalogFiles({
  outputDir,
  locales,
  defaultLocale,
  extensions
}: {
  outputDir: string;
  locales: ReadonlyArray<string>;
  defaultLocale: string;
  extensions: Map<string, Map<string, Record<string, unknown>>>;
}): Array<string> {
  const patterns: Array<string> = [];
  for (const namespace of [...extensions.keys()].sort()) {
    const byLocale = extensions.get(namespace)!;
    const pattern = path.join(outputDir, '{locale}', `${namespace}.json`);
    for (const locale of locales) {
      const messages = byLocale.get(locale) ?? byLocale.get(defaultLocale)!;
      const tree: Record<string, unknown> = {};
      for (const key of Object.keys(messages).sort())
        setAtPath(tree, key.slice(namespace.length + 1).split('.'), messages[key]);
      const target = path.join(outputDir, locale, `${namespace}.json`);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `${JSON.stringify({ [namespace]: tree }, null, 2)}\n`);
    }
    patterns.push(pattern);
  }
  return patterns;
}
