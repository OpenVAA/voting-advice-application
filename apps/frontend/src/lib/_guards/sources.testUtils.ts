import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(import.meta.dirname, '../..');

type Source = { file: string; source: string };

/** The source files under a directory of `src`, tests left out, by their paths in `src`. */
export function sourcesUnder(directory: string): Array<Source> {
  return readdirSync(path.join(SRC, directory), { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.(?:ts|svelte)$/.test(name) && !/\.(?:test|testUtils)(?:\.svelte)?\.ts$/.test(name))
    .map((name) => path.posix.join(directory, name.split(path.sep).join('/')))
    .sort()
    .map((file) => ({ file, source: readFileSync(path.join(SRC, file), 'utf8') }));
}

/** The paths of the sources a pattern matches. */
export function filesMatching(sources: ReadonlyArray<Source>, pattern: RegExp): Array<string> {
  return sources.filter(({ source }) => pattern.test(source)).map(({ file }) => file);
}
