/**
 * Generates the `TranslationKey` union from the base-locale Paraglide messages catalog.
 *
 * The base locale and the list of message files are read from `project.inlang/settings.json`, so the union covers exactly the files Paraglide compiles. Each file holds a single top-level key equal to its namespace (the filename without `.json`), and every key path inside it is prefixed with that namespace. Plain strings, inlang variant arrays and bare variant objects are leaves.
 *
 * Run with `yarn workspace @openvaa/frontend generate:translation-key-type`.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { flattenMessageKeys, isMessageBranch } from '../../src/lib/i18n/utils/messageCatalog.ts';

console.info('Generating TranslationKey type...');

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const settingsPath = path.join(frontendRoot, 'project.inlang', 'settings.json');
const outputPath = path.join(frontendRoot, 'src', 'lib', 'types', 'generated', 'translationKey.ts');

type InlangSettings = {
  baseLocale?: unknown;
  'plugin.inlang.messageFormat'?: { pathPattern?: unknown };
};

const settings: InlangSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
const baseLocale = settings.baseLocale;
if (typeof baseLocale !== 'string' || !baseLocale) throw new Error(`No baseLocale in ${settingsPath}`);

const rawPatterns = settings['plugin.inlang.messageFormat']?.pathPattern;
const pathPatterns = typeof rawPatterns === 'string' ? [rawPatterns] : rawPatterns;
if (!Array.isArray(pathPatterns) || pathPatterns.length === 0 || pathPatterns.some((p) => typeof p !== 'string'))
  throw new Error(`No plugin.inlang.messageFormat.pathPattern list in ${settingsPath}`);

const translationKeys = new Array<string>();
const seen = new Set<string>();

for (const pattern of pathPatterns as Array<string>) {
  const filePath = path.resolve(frontendRoot, pattern.split('{locale}').join(baseLocale));
  if (!fs.existsSync(filePath)) throw new Error(`Message file listed in ${settingsPath} does not exist: ${filePath}`);
  for (const key of getMessageKeys(filePath)) {
    if (seen.has(key)) throw new Error(`Duplicate translation key '${key}' in ${filePath}`);
    seen.add(key);
    translationKeys.push(key);
  }
}

if (translationKeys.length === 0) throw new Error(`No translation keys found for base locale '${baseLocale}'`);

translationKeys.sort();

const comment =
  '/** Auto-generated from the base-locale messages by `apps/frontend/tools/translationKey/generateTranslationKeyType.ts` */';
const output = `${comment}\nexport type TranslationKey = ${translationKeys.map((s) => `'${s}'`).join(' | ')}`;

fs.writeFileSync(outputPath, output);

/**
 * Returns the flattened keys of one message file, prefixed with its namespace.
 * @param filePath - Absolute path to a `messages/{locale}/<namespace>.json` file.
 * @throws If the file does not hold exactly one top-level key equal to its namespace.
 */
function getMessageKeys(filePath: string): Array<string> {
  const namespace = path.basename(filePath, '.json');
  const content: unknown = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  if (!isMessageBranch(content))
    throw new Error(`Message file ${filePath} must hold a JSON object wrapped in '${namespace}'`);
  const topKeys = Object.keys(content);
  if (topKeys.length !== 1 || topKeys[0] !== namespace)
    throw new Error(
      `Message file ${filePath} must have exactly one top-level key '${namespace}', found: ${topKeys.join(', ')}`
    );
  const wrapped = content[namespace];
  if (!isMessageBranch(wrapped))
    throw new Error(`The '${namespace}' value in ${filePath} must be an object of messages`);
  return flattenMessageKeys(wrapped, namespace);
}
