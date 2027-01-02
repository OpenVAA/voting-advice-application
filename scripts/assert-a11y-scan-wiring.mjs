#!/usr/bin/env node
// KEEP-GUARD: a Playwright project dropping out of the a11y scan chain removes its scans while the suite stays green.

/**
 * A11Y-SCAN WIRING GUARD (phase 147, requirements CSCAN-02 / CSCAN-03).
 *
 * Removing either the `contestant-a11y-scan` project from
 * `tests/playwright.config.ts` or its place in `PERM_CHAIN_ANCHOR` (the first
 * perm setup's dependencies) drops its 24 scans from the suite, and the suite
 * then reports FEWER tests and STILL 0 failures: a green that means nothing
 * (CLAUDE.md's "did not run" == failure rule, restated as a static config
 * guard rather than a runtime one, because the tests simply would not exist
 * to fail). The shared scan core is `tests/tests/utils/axeScan.ts`.
 *
 * The same holds for the `admin-a11y-scan` project, whose scans of the
 * Admin App's protected pages Check 5 guards (see phase 241).
 *
 * FIVE checks, each a distinct way that green-but-blind could reoccur:
 *
 *   Check 1 — `contestant-a11y-scan` remains a project in
 *     `tests/playwright.config.ts`, gated by the same `PLAYWRIGHT_NO_A11Y`
 *     opt-out as `a11y-smoke`, with an explicit `testMatch` for
 *     `contestant-a11y.spec.ts` and a `storageState`.
 *   Check 2 — `a11y-smoke` keeps its explicit `testMatch` for
 *     `a11y-smoke.spec.ts`. Without it, both specs sharing `testDir:
 *     './tests/specs/a11y'` means `a11y-smoke` collects the contestant spec
 *     too and runs it WITHOUT the stored session — every Contestant App route
 *     307s to login, and the scan reports a confident, silently-wrong zero
 *     (playwright.config.ts's own docblock at this site, restated as a check).
 *   Check 3 — `contestant-a11y-scan` is named in `PERM_CHAIN_ANCHOR`, which the
 *     first perm setup depends on, so the contestant scan runs BEFORE the perm
 *     family's `app_settings` singleton REPLACE.
 *   Check 4 — strictness parity + ordering.
 *     4a: no tracked file under `tests/tests/` except
 *     `tests/tests/utils/axeScan.ts` constructs its own `AxeBuilder`, calls
 *     `.withTags(` or imports the axe package, so every scan obtains its gate
 *     from the one shared `assertAxeScan`; and each file `GATED_FILES` names
 *     still imports the symbol that is its route to that gate.
 *     4b: in `axeScan.ts` itself, the raw-key verdict
 *     (`collectRawI18nKeyFindings`) is computed and reported via
 *     `expect.soft` BEFORE `new AxeBuilder(...)` runs, and `assertAxeGates`
 *     always runs after — so a raw-key finding can never suppress the axe
 *     result on the same surface (147-ORDERING.md § Decision (B)).
 *     4c: `assertAxeScan` judges the text contrast in a second pass and
 *     asserts it. A plain scan leaves the label of every filled button and
 *     every select undecided, and an undecided contrast is no violation.
 *   Check 5 — `admin-a11y-scan` remains a project inside the same
 *     `PLAYWRIGHT_NO_A11Y`-gated array, with an explicit `testMatch` for
 *     `admin-a11y-scan.spec.ts`, an empty `storageState` and a dependency on
 *     `data-setup-base`; `PERM_CHAIN_ANCHOR` names it; and its spec declares
 *     its scans through `declareLightAndDarkScans` (a `GATED_FILES` entry, read
 *     by Check 4a).
 *
 * This is a plain text/regex read of these source files, matching the
 * house style of `scripts/assert-unit-test-coverage.mjs` (Node built-ins
 * only, no build step, exit 1 naming the specific problem). It is
 * deliberately NOT an AST parse: these are single-sourced, hand-authored
 * config/source files with one occurrence of each pattern, and a regex read
 * is the cheapest thing that can name the violation precisely.
 *
 * Usage:
 *   node scripts/assert-a11y-scan-wiring.mjs
 *
 * Exit codes:
 *   0 - all five checks clean
 *   1 - at least one violation, or a named precondition failure (a file
 *       missing or unreadable)
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeOnly } from './lib/playwright-config.mjs';
import { scanLines, trackedFiles } from './lib/text-guard.mjs';

const SELF = 'scripts/assert-a11y-scan-wiring.mjs';
const REPO_ROOT = path.resolve(fileURLToPath(import.meta.url), '..', '..');

const TESTS_TREE = 'tests/tests';
const AXE_SCAN_UTIL_PATH = 'tests/tests/utils/axeScan.ts';
const PLAYWRIGHT_CONFIG = path.resolve(REPO_ROOT, 'tests', 'playwright.config.ts');
const AXE_SCAN_UTIL = path.resolve(REPO_ROOT, AXE_SCAN_UTIL_PATH);

/** The import from `../../utils/<module>` a spec two levels below `tests/tests/` names `symbol` through. */
function fromSpec(module, symbol) {
  return { from: new RegExp(`from\\s+'\\.\\./\\.\\./utils/${module}'`), source: `'../../utils/${module}'`, symbol };
}

/** The import from `./<module>` a helper module in `tests/tests/utils/` names `symbol` through. */
function fromUtil(module, symbol) {
  return { from: new RegExp(`from\\s+'\\./${module}'`), source: `'./${module}'`, symbol };
}

/**
 * The files that must obtain the shared gate through one specific import: each entry names the file, the import it
 * must hold and the symbol it must name.
 */
const GATED_FILES = [
  { file: 'tests/tests/specs/a11y/a11y-smoke.spec.ts', ...fromSpec('axeScan', 'assertAxeScan') },
  { file: 'tests/tests/specs/a11y/contestant-a11y.spec.ts', ...fromSpec('contestantAxeScan', 'declareScans') },
  {
    file: 'tests/tests/specs/a11y/contestant-a11y.spec.ts',
    label: 'the confirm page',
    ...fromSpec('entryAxeScan', 'declareEntryScans')
  },
  { file: 'tests/tests/utils/themedAxeScans.ts', ...fromUtil('axeScan', 'assertAxeScan') },
  { file: 'tests/tests/utils/contestantAxeScan.ts', ...fromUtil('themedAxeScans', 'declareLightAndDarkScans') },
  { file: 'tests/tests/utils/entryAxeScan.ts', ...fromUtil('themedAxeScans', 'declareLightAndDarkScans') },
  { file: 'tests/tests/specs/perm/perm-closed-project.spec.ts', ...fromSpec('entryAxeScan', 'declareEntryScans') },
  {
    file: 'tests/tests/specs/contestant/contestant-entry-scan.spec.ts',
    ...fromSpec('entryAxeScan', 'declareEntryScans')
  },
  { file: 'tests/tests/specs/admin/admin-account-flows.spec.ts', ...fromSpec('entryAxeScan', 'declareEntryScans') },
  {
    file: 'tests/tests/specs/admin/admin-contestants.spec.ts',
    ...fromSpec('themedAxeScans', 'declareLightAndDarkScans')
  },
  {
    file: 'tests/tests/specs/admin/admin-questions.spec.ts',
    ...fromSpec('themedAxeScans', 'declareLightAndDarkScans')
  },
  {
    file: 'tests/tests/specs/admin/admin-a11y-scan.spec.ts',
    ...fromSpec('themedAxeScans', 'declareLightAndDarkScans')
  },
  {
    file: 'tests/tests/specs/contestant/contestant-identity-provider.spec.ts',
    ...fromSpec('contestantAxeScan', 'declareScans')
  },
  {
    file: 'tests/tests/specs/support/support-tickets.spec.ts',
    ...fromSpec('themedAxeScans', 'declareLightAndDarkScans')
  }
];

/**
 * Every tracked text file under `tests/tests/`, as a map from its repository-relative path to its contents, or null
 * when git fails or a file cannot be read.
 */
function readTestsTree() {
  let files;
  try {
    files = trackedFiles({ trees: [TESTS_TREE] });
  } catch (error) {
    console.error(`[ERROR] ${SELF}: could not list the tracked files under '${TESTS_TREE}' (${error.message}).`);
    return null;
  }
  const lines = new Map();
  const { unreadable } = scanLines(
    files,
    (file, line) => {
      if (!lines.has(file)) lines.set(file, []);
      lines.get(file).push(line);
    },
    { label: `[ERROR] ${SELF}` }
  );
  if (unreadable > 0) {
    console.error(
      `[ERROR] ${SELF}: ${unreadable} file(s) under '${TESTS_TREE}' could not be read. ` +
        'A file this guard cannot read is wiring it cannot verify — this fails closed.'
    );
    return null;
  }
  return new Map([...lines].map(([file, fileLines]) => [file, fileLines.join('\n')]));
}

function readSource(filePath) {
  try {
    return readFileSync(filePath, 'utf8');
  } catch (error) {
    console.error(
      `[ERROR] ${SELF}: could not read '${path.relative(REPO_ROOT, filePath)}' (${error.message}). ` +
        'A file this guard cannot read is wiring it cannot verify — this fails closed.'
    );
    return null;
  }
}

function main() {
  const configSrc = readSource(PLAYWRIGHT_CONFIG);
  const axeScanSrc = readSource(AXE_SCAN_UTIL);
  const testsTree = readTestsTree();

  if (configSrc === null || axeScanSrc === null || testsTree === null) {
    process.exitCode = 1;
    return;
  }

  let violations = 0;
  const violate = (message) => {
    violations++;
    console.error(`[ERROR] ${SELF}: ${message}`);
  };

  // --- Check 1: contestant-a11y-scan project, gated + testMatch + storageState ---
  const contestantProjectMatch = configSrc.match(
    /name:\s*'contestant-a11y-scan'[\s\S]{0,400}?dependencies:\s*\[[^\]]*\]/
  );
  if (!contestantProjectMatch) {
    violate(
      "tests/playwright.config.ts no longer declares a 'contestant-a11y-scan' project (or its shape " +
        'changed enough that this guard cannot find it). Losing this project drops 24 Contestant App ' +
        'a11y scans from the suite silently (CSCAN-02).'
    );
  } else {
    const block = contestantProjectMatch[0];
    if (!/testMatch:\s*\/contestant-a11y\\\.spec\\\.ts\//.test(block)) {
      violate(
        "'contestant-a11y-scan' project no longer has an explicit testMatch for contestant-a11y.spec.ts. " +
          'Without it, project selection over the shared testDir is ambiguous (CSCAN-02).'
      );
    }
    if (!/storageState:\s*STORAGE_STATE/.test(block)) {
      violate(
        "'contestant-a11y-scan' project no longer supplies storageState: STORAGE_STATE. Without it, " +
          'Contestant App (protected) routes are unreachable and every scan would 307 to login (CSCAN-01/02).'
      );
    }
  }
  // Gated by the same opt-out as a11y-smoke — the project must sit inside the
  // `process.env.PLAYWRIGHT_NO_A11Y ? [] : [ ... ]` conditional array, alongside
  // 'a11y-smoke'.
  const a11yGateBlock = configSrc.match(/process\.env\.PLAYWRIGHT_NO_A11Y[\s\S]{0,2400}?\]\),/);
  if (!a11yGateBlock || !a11yGateBlock[0].includes("name: 'contestant-a11y-scan'")) {
    violate(
      "'contestant-a11y-scan' is no longer inside the PLAYWRIGHT_NO_A11Y-gated project array alongside " +
        "'a11y-smoke'. It must default-on and share the same opt-out (CSCAN-02)."
    );
  }

  // --- Check 2: a11y-smoke explicit testMatch ---
  const a11ySmokeProjectMatch = configSrc.match(/name:\s*'a11y-smoke'[\s\S]{0,300}?dependencies:\s*\[[^\]]*\]/);
  if (!a11ySmokeProjectMatch) {
    violate("tests/playwright.config.ts no longer declares an 'a11y-smoke' project.");
  } else if (!/testMatch:\s*\/a11y-smoke\\\.spec\\\.ts\//.test(a11ySmokeProjectMatch[0])) {
    violate(
      "'a11y-smoke' project no longer has an explicit testMatch for a11y-smoke.spec.ts. Both a11y " +
        "specs share testDir: './tests/specs/a11y' — without the testMatch, 'a11y-smoke' would " +
        'collect the contestant spec too and run it UNAUTHENTICATED: every Contestant App route 307s to ' +
        'login and the scan reports a silently-wrong-and-green zero (CSCAN-02).'
    );
  }

  // --- Check 3: contestant-a11y-scan named in PERM_CHAIN_ANCHOR, the first perm setup's dependencies ---
  const anchorMatch = configSrc.match(/const PERM_CHAIN_ANCHOR = \[[\s\S]*?\];/);
  if (!anchorMatch) {
    violate(
      'tests/playwright.config.ts no longer declares PERM_CHAIN_ANCHOR, the projects the first perm setup waits for.'
    );
  } else if (!anchorMatch[0].includes("'contestant-a11y-scan'")) {
    violate(
      "PERM_CHAIN_ANCHOR no longer names 'contestant-a11y-scan', so the first perm setup does not wait for it. " +
        'Without the explicit edge, the contestant scan is only INCIDENTALLY ordered before the perm ' +
        "family's app_settings REPLACE (via 'contestant-journey' sharing its phase) — a later edit that " +
        'reorders phases could silently run the scan against a mutated singleton (CSCAN-02).'
    );
  }

  // --- Check 5: admin-a11y-scan project, gated + testMatch + empty storageState + data-setup-base + anchor ---
  const adminProjectMatch = configSrc.match(/name:\s*'admin-a11y-scan'[\s\S]{0,400}?dependencies:\s*\[[^\]]*\]/);
  if (!adminProjectMatch) {
    violate(
      "tests/playwright.config.ts no longer declares an 'admin-a11y-scan' project (or its shape changed enough " +
        "that this guard cannot find it). Losing this project drops the scans of the Admin App's protected " +
        'pages from the suite silently.'
    );
  } else {
    const block = adminProjectMatch[0];
    if (!/testMatch:\s*\/admin-a11y-scan\\\.spec\\\.ts\//.test(block)) {
      violate(
        "'admin-a11y-scan' project no longer has an explicit testMatch for admin-a11y-scan.spec.ts. It shares " +
          "its testDir with the other admin projects, so without it the project's selection is ambiguous."
      );
    }
    if (!/storageState:\s*\{\s*cookies:\s*\[\],\s*origins:\s*\[\]\s*\}/.test(block)) {
      violate(
        "'admin-a11y-scan' project no longer supplies an empty storageState. Its tests sign in as their own " +
          'admin and must start signed out.'
      );
    }
    if (!/dependencies:\s*\[[^\]]*'data-setup-base'/.test(block)) {
      violate(
        "'admin-a11y-scan' project no longer depends on 'data-setup-base', which seeds the candidate it scans " +
          "and the project's settings."
      );
    }
  }
  if (!a11yGateBlock || !a11yGateBlock[0].includes("name: 'admin-a11y-scan'")) {
    violate(
      "'admin-a11y-scan' is no longer inside the PLAYWRIGHT_NO_A11Y-gated project array alongside " +
        "'a11y-smoke'. It must default-on and share the same opt-out."
    );
  }
  if (anchorMatch && !anchorMatch[0].includes("'admin-a11y-scan'")) {
    violate(
      "PERM_CHAIN_ANCHOR no longer names 'admin-a11y-scan', so the first perm setup does not wait for it, and " +
        'the scans could read the settings row a perm setup REPLACEs or miss the candidate the pre-clear deletes.'
    );
  }

  // --- Check 4a: no file under tests/tests/ but axeScan.ts builds its own axe gate ---
  for (const [file, src] of testsTree) {
    if (file === AXE_SCAN_UTIL_PATH) continue;
    const code = codeOnly(src);
    if (/new AxeBuilder/.test(code) || /\.withTags\(/.test(code) || /@axe-core\/playwright/.test(code)) {
      violate(
        `${file} constructs its own AxeBuilder, calls .withTags( or imports the axe package, instead of ` +
          "obtaining the gate from the shared 'assertAxeScan' in tests/tests/utils/axeScan.ts. A gate built " +
          'outside that one function can relax the WCAG tag set independently of every other scan, breaking ' +
          'strictness parity.'
      );
    }
  }
  for (const { file, label, from, source, symbol } of GATED_FILES) {
    const name = label ? `${file} (${label})` : file;
    const src = testsTree.get(file);
    if (src === undefined) {
      violate(`${name} is not a tracked file, so its route to the shared scan core cannot be verified.`);
      continue;
    }
    const code = codeOnly(src);
    if (!from.test(code) || !new RegExp(`\\b${symbol}\\b`).test(code)) {
      violate(`${name} no longer imports ${symbol} from ${source} — its route to the shared scan core.`);
    }
  }

  // --- Check 4b: raw-key verdict computed+reported before AxeBuilder; assertAxeGates unconditional after ---
  const bodyMatch = axeScanSrc.match(/export async function assertAxeScan[\s\S]*?\n\}/);
  if (!bodyMatch) {
    violate("tests/tests/utils/axeScan.ts no longer exports an 'assertAxeScan' function this guard can find.");
  } else {
    const body = bodyMatch[0];
    const rawKeysIdx = body.indexOf('collectRawI18nKeyFindings(page, label)');
    const axeBuilderIdx = body.indexOf('new AxeBuilder(');
    const softIdx = body.indexOf('expect.soft(rawKeys.findings');
    const gatesIdx = body.indexOf('assertAxeGates(results, testInfo, label)');

    if (rawKeysIdx === -1 || axeBuilderIdx === -1 || softIdx === -1 || gatesIdx === -1) {
      violate(
        "assertAxeScan's body no longer contains one of the four expected calls " +
          '(collectRawI18nKeyFindings, new AxeBuilder, expect.soft(rawKeys.findings, assertAxeGates) — ' +
          'this guard cannot verify the ordering invariant (CSCAN-03).'
      );
    } else {
      if (!(rawKeysIdx < axeBuilderIdx)) {
        violate(
          'the raw-key verdict is no longer computed BEFORE the axe scan in assertAxeScan. The raw-key ' +
            'read must happen against the same DOM axe is about to read, before an untranslated catalog ' +
            'changes the accessible names axe sees (CSCAN-03).'
        );
      }
      if (!(axeBuilderIdx < softIdx)) {
        violate(
          'expect.soft(rawKeys.findings, ...) no longer follows the axe scan in assertAxeScan — the ' +
            'ordering that lets both verdicts be computed before either is reported has changed ' +
            '(147-ORDERING.md § Decision (B) / CSCAN-03).'
        );
      }
      if (!(softIdx < gatesIdx)) {
        violate(
          'assertAxeGates no longer runs unconditionally AFTER the soft raw-key assertion in ' +
            'assertAxeScan. If assertAxeGates were skipped or short-circuited by a raw-key failure, a ' +
            'surface with both defects would report only one of them again (CSCAN-03).'
        );
      }
    }
  }

  // --- Check 4c: the text contrast pass is made and asserted ---
  for (const call of ['judgeTextContrast(page)', 'assertTextContrast(contrast)']) {
    if (bodyMatch && !codeOnly(bodyMatch[0]).includes(call)) {
      violate(
        `assertAxeScan no longer calls ${call}. Without the contrast pass a scan leaves the labels of buttons ` +
          'and selects undecided, and passes whatever their contrast is.'
      );
    }
  }

  console.log(`A11y-scan wiring guard (phase 147: CSCAN-02, CSCAN-03; phase 241) — ${violations} violation(s).`);
  process.exitCode = violations > 0 ? 1 : 0;
}

main();
