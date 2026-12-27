import path from 'node:path';
import { EXTENSION_NAME_PATTERN, EXTENSION_RESERVED_NAMES } from '../../extensionContract.js';
import { lstatOrNull, walk } from '../../overlayFiles.js';
import type fs from 'node:fs';

/**
 * The checks and the rendering the scanners of the overlay's directories share: which names, files and modules a downstream may add. Every refusal throws an error naming the path and the rule. Only node built-ins and relative imports are used, because the frontend's Vite configuration loads this module through its config loader.
 */

/** {@link EXTENSION_NAME_PATTERN} compiled. */
const SEGMENT_NAME = new RegExp(EXTENSION_NAME_PATTERN);

/** A frozen object with no prototype holding `members`, as source. */
export function registry(members: Array<string>): string {
  return `Object.freeze(Object.assign(Object.create(null), { ${members.join(', ')} }))`;
}

/**
 * Walks `dir`, refusing symbolic links, special files, directories below it with a reserved name and files whose extension is not a permitted one.
 */
export function walkModules(dir: string, extensions: ReadonlyArray<string>): void {
  for (const { rel, abs } of walk(dir, dir)) {
    const directories = rel.split('/').slice(0, -1);
    const reserved = directories.findIndex((name) => EXTENSION_RESERVED_NAMES.includes(name));
    if (reserved !== -1)
      throw new Error(
        `${path.join(dir, ...directories.slice(0, reserved + 1))}: the directory name '${directories[reserved]}' ${describeReserved()}`
      );
    if (!extensions.includes(path.extname(abs)))
      throw new Error(
        `${abs} is not allowed: ${path.basename(dir)}/ holds only ${describeExtensions(extensions)} files.`
      );
  }
}

/**
 * Refuses a page's or an endpoint's directory whose name is reserved or cannot be its URL segment.
 * @param dir - The absolute path of the directory.
 * @param what - What the directory holds, for the message.
 */
export function requireSegmentName(dir: string, what: 'page' | 'endpoint'): void {
  const name = path.basename(dir);
  if (EXTENSION_RESERVED_NAMES.includes(name))
    throw new Error(`${dir}: the ${what} name '${name}' ${describeReserved()}`);
  if (!SEGMENT_NAME.test(name))
    throw new Error(`${dir}: the ${what} name '${name}' must match ${EXTENSION_NAME_PATTERN}.`);
}

/**
 * Refuses a symbolic link.
 */
export function refuseSymbolicLink(file: string, stats: fs.Stats): void {
  if (stats.isSymbolicLink())
    throw new Error(`${file} is a symbolic link; symbolic links are not allowed in the overlay.`);
}

/**
 * Refuses anything but a directory.
 */
export function requireDirectory(file: string, stats: fs.Stats): void {
  if (!stats.isDirectory()) throw new Error(`${file} must be a directory.`);
}

/**
 * Refuses anything but a regular file.
 */
export function requireFile(file: string, stats: fs.Stats): void {
  if (!stats.isFile()) throw new Error(`${file} must be a regular file.`);
}

/** Whether a path is a regular file. */
export function isRegularFile(file: string): boolean {
  return lstatOrNull(file)?.isFile() ?? false;
}

/** The extensions as a list, e.g. `.svelte, .ts or .json`. */
function describeExtensions(extensions: ReadonlyArray<string>): string {
  return `${extensions.slice(0, -1).join(', ')} or ${extensions.at(-1)}`;
}

/** Why a reserved directory name is refused. */
function describeReserved(): string {
  return `is reserved (${EXTENSION_RESERVED_NAMES.join(', ')}), because the Docker build context drops such directories.`;
}
