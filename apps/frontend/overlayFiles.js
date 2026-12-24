/**
 * The file-system reads every reader of the overlay directory shares: the listing that refuses links and special files, the `lstat` of a path that may be missing, and the reading of a JSON file.
 *
 * Plain JavaScript, because `kit.config.js` reaches it through `instanceAssets.js`.
 */
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @typedef {object} FileEntry
 * @property {string} rel The path relative to the walked directory, with `/` separators.
 * @property {string} abs The absolute path.
 * @property {number} size The size in bytes.
 * @property {number} mtimeMs The modification time.
 */

/**
 * Collect the regular files under `dir`, refusing symbolic links and special files.
 *
 * @param {string} dir The directory to walk; it must exist.
 * @param {string} label The directory's name in error messages.
 * @returns {Array<FileEntry>} The regular files, sorted by relative path.
 * @throws {Error} When `dir` is not a directory, or it or anything under it is a symbolic link or a special file.
 */
export function walk(dir, label) {
  /** @type {Array<FileEntry>} */
  const files = [];
  const rootStat = lstatSync(dir);
  if (rootStat.isSymbolicLink())
    throw new Error(`${label} is a symbolic link; symbolic links are not allowed in ${label}`);
  if (!rootStat.isDirectory()) throw new Error(`${label} is not a directory`);

  /**
   * @param {string} abs The absolute directory path.
   * @param {string} rel Its path relative to `dir`, empty for `dir` itself.
   * @returns {void}
   */
  function visit(abs, rel) {
    for (const name of readdirSync(abs).sort()) {
      const childAbs = join(abs, name);
      const childRel = rel === '' ? name : `${rel}/${name}`;
      const stats = lstatSync(childAbs);
      if (stats.isSymbolicLink()) {
        throw new Error(`${label}/${childRel} is a symbolic link; symbolic links are not allowed in ${label}`);
      } else if (stats.isDirectory()) {
        visit(childAbs, childRel);
      } else if (stats.isFile()) {
        files.push({ rel: childRel, abs: childAbs, size: stats.size, mtimeMs: stats.mtimeMs });
      } else {
        throw new Error(
          `${label}/${childRel} is neither a regular file nor a directory; only those are allowed in ${label}`
        );
      }
    }
  }

  visit(dir, '');
  return files;
}

/**
 * The `lstat` of a path that may be missing.
 *
 * @param {string} file The path.
 * @returns {import('node:fs').Stats | null} Its stats, a symbolic link's own, or `null` when nothing is there.
 * @throws {Error} On any other failure than a missing file.
 */
export function lstatOrNull(file) {
  try {
    return lstatSync(file);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
}

/**
 * Read and parse a JSON file.
 *
 * @param {string} file The file's path.
 * @param {string} label The file's name in error messages.
 * @returns {unknown} The parsed content.
 * @throws {Error} When the file cannot be read or is not valid JSON; the error names `label`.
 */
export function readJson(file, label) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error
    });
  }
}
