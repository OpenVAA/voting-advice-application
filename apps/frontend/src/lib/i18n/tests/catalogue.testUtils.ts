/**
 * Reads of the English message catalogue for tests, from its files: the vitest configuration replaces the compiled messages with mocks, so a test that needs a message's English text reads it here.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/** `apps/frontend/messages/en`. */
const ENGLISH_MESSAGES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  '..',
  'messages',
  'en'
);

/** The namespaces of the English catalogue: each message file's name without its extension. */
const NAMESPACES: Array<string> = fs
  .readdirSync(ENGLISH_MESSAGES_DIR)
  .map((filename) => filename.replace(/\.json$/, ''));

/**
 * The messages of one namespace of the English catalogue, as its file holds them under the namespace's own key.
 * @param namespace - The namespace, the message file's name without its extension.
 * @returns The namespace's node of messages.
 */
export function englishNamespace(namespace: string): unknown {
  return JSON.parse(fs.readFileSync(path.join(ENGLISH_MESSAGES_DIR, `${namespace}.json`), 'utf8'))[namespace];
}

/**
 * The English text of a message key. A namespace may itself hold a dot, so the key's namespace is the longest one the key starts with.
 * @param key - The message key.
 * @returns The message, a node of messages for a key that names one, or `undefined` for a key the catalogue does not hold.
 */
export function englishMessage(key: unknown): unknown {
  if (typeof key !== 'string') return undefined;
  const namespace = NAMESPACES.filter((candidate) => key.startsWith(`${candidate}.`)).sort(
    (a, b) => b.length - a.length
  )[0];
  if (!namespace) return undefined;
  let value: unknown = englishNamespace(namespace);
  for (const part of key.slice(namespace.length + 1).split('.'))
    value = (value as Record<string, unknown> | undefined)?.[part];
  return value;
}
