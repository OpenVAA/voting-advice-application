/**
 * The scaffolding the text guards share: listing the tracked files, reading them line by line, reading a fixture that
 * carries `@as <path>` directives, comparing a self-test's findings with its committed expected file, and the whole
 * scan-and-self-test run of a guard that reads each file whole.
 *
 * Every path taken or returned is relative to the repository root, which is read from this module's own location, so a
 * guard copied into another repository together with this module scans that repository. `trackedFiles` alone can be given
 * another checkout's root.
 *
 * Node built-ins only, no build step: the guards that import it run before anything is built.
 */

import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * The files `git ls-files` lists under the given trees, minus those `skip` rejects. A git failure is thrown.
 *
 * @param {{ trees?: ReadonlyArray<string>, skip?: (file: string) => boolean, repoRoot?: string }} [options] - `trees`, the pathspecs to list (all of the repository when omitted); `skip`, which returns true for a file to leave out; and `repoRoot`, the checkout to list (this module's own repository when omitted).
 * @returns {Array<string>} The tracked files, relative to `repoRoot`, in git's order.
 */
export function trackedFiles({ trees = [], skip = () => false, repoRoot = REPO_ROOT } = {}) {
  return execFileSync('git', ['ls-files', '-z', '--', ...trees], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 1 << 28
  })
    .split('\0')
    .filter((file) => file !== '' && !skip(file));
}

/**
 * Whether nothing, not even a broken symbolic link, is at `file` in the working tree.
 *
 * @param {string} file
 */
function absent(file) {
  try {
    lstatSync(path.join(REPO_ROOT, file));
    return false;
  } catch {
    return true;
  }
}

/**
 * Read each file and hand every line to `onLine`. A file holding a NUL byte is binary and its lines are not handed on.
 *
 * A file that cannot be read is named on stderr with its error code and counted as unreadable: its contents were never
 * seen, so a guard must not pass it. Two entries hold no contents and are neither reported nor counted: a tracked
 * symbolic link to a directory (`EISDIR`), and a tracked path deleted from the working tree, which `git ls-files` lists
 * until the deletion is staged. A broken symbolic link is still in the tree, so it is unreadable.
 *
 * @param {ReadonlyArray<string>} files - Repository-relative paths.
 * @param {(file: string, line: string, lineNumber: number) => void} onLine - Called as `onLine(file, line, lineNumber)`, the line number counting from 1.
 * @param {{ label?: string }} [options] - `label`, the prefix of the stderr line naming an unreadable file (the guard's own path).
 * @returns `scanned`, the number of files read, and `unreadable`, the number that could not be.
 */
export function scanLines(files, onLine, { label = 'text-guard' } = {}) {
  let scanned = 0;
  let unreadable = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileSync(path.join(REPO_ROOT, file), 'utf8');
    } catch (error) {
      const code = errorField(error, 'code');
      if (code !== 'EISDIR' && !(code === 'ENOENT' && absent(file))) {
        console.error(`${label}: cannot read ${file}: ${code ?? 'unknown error'}`);
        unreadable += 1;
      }
      continue;
    }
    scanned += 1;
    if (text.includes('\u0000')) continue;
    text.split('\n').forEach((line, i) => onLine(file, line, i + 1));
  }
  return { scanned, unreadable };
}

/**
 * The lines of a fixture, each with the path the guard is to treat it as sitting in. A line matching `directive` is not
 * yielded: it sets that path, its first capture group, for the lines after it. Before the first directive the path is
 * the fixture's own.
 *
 * @param {string} file - The fixture, repository-relative.
 * @param {RegExp} directive - The directive's expression, the path as group 1, e.g. `/^\/\/ @as (\S+)\s*$/`.
 * @returns A generator of `{ line, lineNumber, asPath }`.
 */
export function* fixtureLines(file, directive) {
  const lines = readFileSync(path.join(REPO_ROOT, file), 'utf8').split('\n');
  let asPath = file;
  for (let i = 0; i < lines.length; i += 1) {
    const match = directive.exec(lines[i]);
    if (match) asPath = match[1];
    else yield { line: lines[i], lineNumber: i + 1, asPath };
  }
}

/**
 * Compare a self-test's findings with the committed expected file, whose blank lines and `#` lines are ignored. Each
 * difference is printed on stdout, then any `extraLines`; the closing summary goes to stderr.
 *
 * @param {string} guardName - The guard's name as its summary lines spell it.
 * @param {ReadonlyArray<string>} observed - The findings the guard reported on its fixture.
 * @param {string} expectedFile - The expected file, repository-relative.
 * @param {{ where?: string, extraLines?: ReadonlyArray<string>, extraOk?: boolean, suffix?: string }} [options] - `where`, how the summary names the fixture (`'on the fixture'`); `extraLines`, further failure lines to print; `extraOk`, a further condition of passing; `suffix`, text appended to the summary before its full stop.
 * @returns Whether the findings match the expected file exactly and `extraOk` holds.
 */
export function compareWithExpected(
  guardName,
  observed,
  expectedFile,
  { where = 'on the fixture', extraLines = [], extraOk = true, suffix = '' } = {}
) {
  let expected;
  try {
    expected = readFileSync(path.join(REPO_ROOT, expectedFile), 'utf8')
      .split('\n')
      .filter((l) => l.trim() !== '' && !l.startsWith('#'));
  } catch {
    console.error(`${guardName} — self-test FAILED: cannot read ${expectedFile}.`);
    return false;
  }
  const missing = expected.filter((l) => !observed.includes(l));
  const unexpected = observed.filter((l) => !expected.includes(l));
  for (const l of missing) process.stdout.write(`self-test: expected but not reported: ${l}\n`);
  for (const l of unexpected) process.stdout.write(`self-test: reported but not expected: ${l}\n`);
  for (const l of extraLines) process.stdout.write(`${l}\n`);
  const ok = missing.length === 0 && unexpected.length === 0 && observed.length === expected.length && extraOk === true;
  console.error(
    `${guardName} — self-test ${ok ? 'passed' : 'FAILED'}: ${observed.length} finding(s) ${where}, ${expected.length} expected${suffix}.`
  );
  return ok;
}

/**
 * A function from an offset in `text` to its 1-based line number.
 *
 * @param {string} text
 * @returns {(offset: number) => number}
 */
export function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) if (text[i] === '\n') starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}

/**
 * The `@as` blocks of a fixture, each as whole-file text in which every line outside the block is blank, so a finding's
 * line number in that text is the fixture's own. A block runs from a directive line to the next; the lines before the
 * first directive form a block at the fixture's own path.
 *
 * @param {string} file - The fixture, repository-relative.
 * @param {RegExp} directive - The directive's expression, the path as group 1.
 * @returns A generator of `{ asPath, text }`.
 */
export function* fixtureSegments(file, directive) {
  /** @type {{ asPath: string, lines: Array<string>, next: number } | undefined} */
  let segment;
  for (const { line, lineNumber, asPath } of fixtureLines(file, directive)) {
    if (segment && lineNumber === segment.next) {
      segment.lines.push(line);
      segment.next += 1;
      continue;
    }
    if (segment) yield { asPath: segment.asPath, text: segment.lines.join('\n') };
    segment = { asPath, lines: [...Array(lineNumber - 1).fill(''), line], next: lineNumber + 1 };
  }
  if (segment) yield { asPath: segment.asPath, text: segment.lines.join('\n') };
}

const FIXTURE_DIRECTIVE = /^\s*<!-- @as (\S+) -->\s*$/;

/**
 * Run a whole-file guard: either its self-test alone, or the scan of the tracked files in scope followed by the
 * self-test. The scan prints each finding on stdout as `<path>:<line>: <rule>` and a summary with the count per rule on
 * stderr. A file that cannot be read, or for which `findings` throws, is named on stderr and counted as unreadable. The
 * exit status is set rather than forced: writes to a pipe are asynchronous, and an immediate exit would drop findings
 * that are still queued.
 *
 * The self-test splits the fixture at its `<!-- @as <path> -->` lines (see `fixtureSegments`), runs `findings` on each
 * block whose path is in scope, and compares the result with the expected file.
 *
 * @param {{
 *   self: string,
 *   guardName: string,
 *   rules: ReadonlyArray<string>,
 *   trees?: ReadonlyArray<string>,
 *   inScope: (file: string) => boolean,
 *   findings: (text: string, file: string) => Iterable<{ line: number, rule: string }>,
 *   fixtureInput: string,
 *   fixtureExpected: string,
 *   remedy: string,
 *   report?: boolean,
 *   selfTest?: boolean
 * }} options - `self`, the guard's repository-relative path; `guardName`, its name in summary lines; `rules`, the
 * rule names in summary order; `trees`, the pathspecs to list; `inScope(file)`; `findings(text, file)`, returning
 * `{ line, rule }[]`; `fixtureInput` and `fixtureExpected`, the self-test's files; `remedy`, the line printed after any
 * finding; `report`, whether findings leave the exit status 0; `selfTest`, whether to run the self-test alone.
 */
export function runWholeFileGuard({
  self,
  guardName,
  rules,
  trees,
  inScope,
  findings,
  fixtureInput,
  fixtureExpected,
  remedy,
  report = false,
  selfTest = false
}) {
  function runSelfTest() {
    /** @type {Array<string>} */
    const observed = [];
    /** @type {Array<string>} */
    const extraLines = [];
    for (const { asPath, text } of fixtureSegments(fixtureInput, FIXTURE_DIRECTIVE)) {
      if (!inScope(asPath)) continue;
      try {
        for (const { line, rule } of findings(text, asPath)) observed.push(`${fixtureInput}:${line}: ${rule}`);
      } catch (error) {
        extraLines.push(
          `self-test: the segment as ${asPath} could not be parsed: ${errorField(error, 'message') ?? error}`
        );
      }
    }
    return compareWithExpected(guardName, observed, fixtureExpected, { extraLines, extraOk: extraLines.length === 0 });
  }

  if (selfTest) {
    process.exitCode = runSelfTest() ? 0 : 1;
    return;
  }

  const files = trackedFiles({ trees, skip: (file) => !inScope(file) });
  /** @type {Record<string, number>} */
  const perRule = Object.fromEntries(rules.map((r) => [r, 0]));
  let total = 0;
  let unreadable = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileSync(path.join(REPO_ROOT, file), 'utf8');
    } catch (error) {
      const code = errorField(error, 'code');
      if (code === 'ENOENT') continue;
      console.error(`${self}: cannot read ${file}: ${code ?? 'unknown error'}`);
      unreadable += 1;
      continue;
    }
    let found;
    try {
      found = findings(text, file);
    } catch (error) {
      console.error(`${self}: cannot parse ${file}: ${errorField(error, 'message') ?? 'unknown error'}`);
      unreadable += 1;
      continue;
    }
    for (const { line, rule } of found) {
      process.stdout.write(`${file}:${line}: ${rule}\n`);
      perRule[rule] += 1;
      total += 1;
    }
  }
  const ruleSummary = rules.map((r) => `${r} ${perRule[r]}`).join(', ');
  console.error(
    `${guardName} — ${files.length} file(s) scanned, ${unreadable} unreadable; ${total} finding(s) (${ruleSummary}).`
  );
  const selfTestPassed = runSelfTest();
  if (!selfTestPassed)
    console.error(
      `${self}: the self-test did not match its committed expectations (printed above), so the result over the tracked tree cannot be trusted.`
    );
  if (total > 0) console.error(remedy);
  if (!selfTestPassed) process.exitCode = 1;
  else process.exitCode = (total > 0 || unreadable > 0) && !report ? 1 : 0;
}

/**
 * The `code` or `message` of a caught value, undefined when it has none.
 *
 * @param {unknown} error
 * @param {'code' | 'message'} field
 * @returns {string | undefined}
 */
function errorField(error, field) {
  return /** @type {{ code?: string, message?: string } | null | undefined} */ (error)?.[field];
}
