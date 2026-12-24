/**
 * Helpers for the translation-review scripts that run as commands.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ReviewInputError } from './csv.ts';

/** `apps/frontend`. */
export const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Run a command's `main` when the module at `importMetaUrl` is the program `node` or `tsx` was started with, and not when a test imports it. The process exits with the code `main` returns, if any; with 2 when it throws a {@link ReviewInputError} and with 1 for any other error.
 * @param importMetaUrl - The module's `import.meta.url`.
 * @param main - The command.
 */
export function runMain(importMetaUrl: string, main: () => Promise<number | void>): void {
  if (!isMainModule(importMetaUrl)) return;
  main()
    .then((code) => {
      if (typeof code === 'number') process.exit(code);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(error instanceof ReviewInputError ? 2 : 1);
    });
}

/**
 * Whether the module at `importMetaUrl` is the program `node` or `tsx` was started with.
 * @param importMetaUrl - The module's `import.meta.url`.
 */
function isMainModule(importMetaUrl: string): boolean {
  const entry = process.argv[1];
  return entry !== undefined && fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(importMetaUrl));
}
