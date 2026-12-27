/**
 * What the modules of a downstream's overlay import, and which of those imports the downstream contract refuses. The
 * contract guard reads a downstream's own `admin/` with it, and the frontend's fixture test the downstream fixture's.
 * Node built-ins only, no build step.
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const IMPORT_PATTERNS = [
  /\b(?:import|export)\s+(?:type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g
];

/**
 * Every module specifier a `.ts` or `.svelte` file imports or re-exports, statically or dynamically.
 *
 * @param {string} file - The absolute path of the file.
 * @returns {Array<string>} The specifiers.
 */
export function importSpecifiers(file) {
  const source = readFileSync(file, 'utf8');
  return IMPORT_PATTERNS.flatMap((pattern) => [...source.matchAll(pattern)].map((match) => match[1]));
}

/**
 * The file a relative specifier names: the path itself when it is a file, else the path with `.ts`.
 *
 * @param {string} importer - The absolute path of the importing file.
 * @param {string} specifier - The relative specifier.
 * @returns {string} The absolute path.
 */
export function resolveRelative(importer, specifier) {
  const target = path.resolve(path.dirname(importer), specifier);
  return existsSync(target) && statSync(target).isFile() ? target : `${target}.ts`;
}

/**
 * The imports the contract refuses: every one that is neither a public module, nor an allowed framework import, nor a
 * relative path inside the overlay.
 *
 * @param {{
 *   overlayDir: string,
 *   files: ReadonlyArray<string>,
 *   publicModules: ReadonlyArray<string>,
 *   frameworkImports: ReadonlyArray<string>
 * }} options - The overlay directory and the `.ts` and `.svelte` files to read, as absolute paths; the public modules'
 *   names; and the framework imports, `x/*` allowing every module below `x`.
 * @returns {Array<{ file: string, specifier: string }>} Each refused import, `file` relative to the overlay directory.
 */
export function refusedImports({ overlayDir, files, publicModules, frameworkImports }) {
  /**
   * @param {string} file
   * @param {string} specifier
   */
  function isAllowed(file, specifier) {
    if (specifier.startsWith('.')) return resolveRelative(file, specifier).startsWith(overlayDir + path.sep);
    return (
      publicModules.includes(specifier) ||
      frameworkImports.some((allowed) =>
        allowed.endsWith('/*') ? specifier.startsWith(allowed.slice(0, -1)) : specifier === allowed
      )
    );
  }
  return files.flatMap((file) =>
    importSpecifiers(file)
      .filter((specifier) => !isAllowed(file, specifier))
      .map((specifier) => ({ file: path.relative(overlayDir, file), specifier }))
  );
}
