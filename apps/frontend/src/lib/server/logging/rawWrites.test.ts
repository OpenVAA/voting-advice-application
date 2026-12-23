/**
 * Server-only code writes through the logger, whose sink names the request's project on every line, and never to the console or a process stream itself.
 *
 * The guard parses each server-only file (`src/hooks.server.ts`, everything under `src/lib/server/`, every `+server.ts` and `*.server.ts` route module, and the OIDC token path's `src/lib/api/utils/auth/fetchJwksLeakSafe.ts`), test files excepted, and fails naming file and line for any call of a `console` method or of `process.stdout.write` / `process.stderr.write`. Comments and strings are not code, so the parse ignores them. The sanctioned writers are the logger's sink, the client error runtime and the analytics stream writers, each of which writes one JSON line of its own.
 *
 * Browser-shared code is not scanned: a write there reaches the browser console, not the server log.
 *
 * @vitest-environment node
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/** The frontend's `src/`, three levels above this file's directory. */
const SRC_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** The files, relative to `src/`, that may write to a process stream themselves. */
const SANCTIONED = new Set([
  'lib/server/logging/serverLogSink.ts',
  'lib/server/clientErrors/runtime.ts',
  'lib/server/analytics/runtime.ts',
  'lib/server/analytics/providers/log.ts'
]);

/** `hooks.server.ts` may write to a process stream only inside the sink it configures. */
const HOOKS_SINK_FILE = 'hooks.server.ts';

/** A floor on the scanned file count: a handful means the walk broke rather than that the tree shrank. */
const MINIMUM_PLAUSIBLE_FILE_COUNT = 100;

/** One raw write, as reported. */
interface RawWrite {
  file: string;
  line: number;
  call: string;
}

/**
 * Every `.ts` file under a directory, outside the test files.
 * @param dir - The directory.
 * @returns The absolute paths.
 */
function tsFiles(dir: string): Array<string> {
  const files: Array<string> = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) files.push(...tsFiles(path));
    else if (entry.endsWith('.ts') && !entry.includes('.test.')) files.push(path);
  }
  return files;
}

/**
 * The server-only files, as absolute paths.
 */
function serverOnlyFiles(): Array<string> {
  const routes = tsFiles(join(SRC_ROOT, 'routes')).filter((path) =>
    /(^|[\\/])(\+server|[^\\/]*\.server)\.ts$/.test(path)
  );
  return [
    join(SRC_ROOT, 'hooks.server.ts'),
    join(SRC_ROOT, 'lib', 'api', 'utils', 'auth', 'fetchJwksLeakSafe.ts'),
    ...tsFiles(join(SRC_ROOT, 'lib', 'server')),
    ...routes
  ];
}

/**
 * The dotted name of a call's callee, such as `console.error` or `process.stderr.write`, or undefined when it is not a chain of names.
 * @param expression - The callee.
 */
function dottedName(expression: ts.Expression): string | undefined {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) {
    const head = dottedName(expression.expression);
    return head === undefined ? undefined : `${head}.${expression.name.text}`;
  }
  return undefined;
}

/**
 * Whether a dotted callee is a raw write.
 * @param name - The callee's dotted name.
 */
function isRawWrite(name: string): boolean {
  return /^console\.[A-Za-z]+$/.test(name) || name === 'process.stdout.write' || name === 'process.stderr.write';
}

/**
 * Whether a node lies inside the argument of a `createServerLogSink(...)` call.
 * @param node - The node.
 */
function insideSinkFactory(node: ts.Node): boolean {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isCallExpression(parent) && dottedName(parent.expression) === 'createServerLogSink') return true;
  }
  return false;
}

/**
 * The raw writes of one source text.
 * @param file - The file's path relative to `src/`, with forward slashes.
 * @param text - The source text.
 */
function rawWritesOf(file: string, text: string): Array<RawWrite> {
  if (SANCTIONED.has(file)) return [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found: Array<RawWrite> = [];
  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      const name = dottedName(node.expression);
      if (name !== undefined && isRawWrite(name)) {
        const allowed = file === HOOKS_SINK_FILE && name.startsWith('process.') && insideSinkFactory(node);
        if (!allowed) {
          const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
          found.push({ file, line: line + 1, call: name });
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return found;
}

/**
 * A path relative to `src/`, with forward slashes.
 * @param path - The absolute path.
 */
function relativeToSrc(path: string): string {
  return relative(SRC_ROOT, path).split(sep).join('/');
}

describe('server-only code writes through the logger only', () => {
  it('scans a plausible number of server-only files', () => {
    expect(serverOnlyFiles().length).toBeGreaterThanOrEqual(MINIMUM_PLAUSIBLE_FILE_COUNT);
  });

  it('holds no console call and no process stream write outside the sanctioned writers', () => {
    const found = serverOnlyFiles().flatMap((path) => rawWritesOf(relativeToSrc(path), readFileSync(path, 'utf8')));
    expect(
      found.map(({ file, line, call }) => `${file}:${line} ${call}`),
      "write through `log` from `@openvaa/app-shared`; its sink names the request's project on the line"
    ).toEqual([]);
  });

  describe('the detector', () => {
    it('finds a console call and a stream write, by line', () => {
      const text = "const a = 1;\nconsole.error('x');\nprocess.stdout.write('y');\n";
      expect(rawWritesOf('lib/server/x.ts', text)).toEqual([
        { file: 'lib/server/x.ts', line: 2, call: 'console.error' },
        { file: 'lib/server/x.ts', line: 3, call: 'process.stdout.write' }
      ]);
    });

    it('ignores comments and strings', () => {
      const text = "// console.error('x');\n/* process.stderr.write('y') */\nconst s = \"console.log('z')\";\n";
      expect(rawWritesOf('lib/server/x.ts', text)).toEqual([]);
    });

    it('accepts a stream write only inside the sink hooks.server.ts configures', () => {
      const inside = 'createServerLogSink({ write: (line) => process.stderr.write(line) });';
      const outside = "process.stderr.write('x');";
      expect(rawWritesOf(HOOKS_SINK_FILE, inside)).toEqual([]);
      expect(rawWritesOf(HOOKS_SINK_FILE, outside)).toHaveLength(1);
      expect(rawWritesOf('lib/server/x.ts', inside)).toHaveLength(1);
    });

    it('refuses a console call in hooks.server.ts even inside the sink', () => {
      expect(rawWritesOf(HOOKS_SINK_FILE, "createServerLogSink({ write: () => console.log('x') });")).toHaveLength(1);
    });
  });
});
