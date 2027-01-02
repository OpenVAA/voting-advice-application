import { defineConfig, devices } from '@playwright/test';
import type { Project } from '@playwright/test';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { ON_SLOW_HOST, TIMEOUTS } from './tests/helpers/timeouts';
import { ADMIN_STORAGE_STATE } from './tests/utils/adminCredentials';
import { installLocalhostResolution } from './tests/support/localhostResolution';
import { MULTI_ENTITY_STORAGE_STATE, TERMS_PENDING_STORAGE_STATE } from './tests/utils/testCredentials';
// The runner loads this configuration before it starts a worker, so the run tag this import writes to the environment is the one every worker inherits.
import './tests/utils/runAddressTag';
import { frontendHostMode, runOriginFromEnv } from './tests/utils/runOrigin';
import { TESTS_DIR } from './tests/utils/testsDir';

dotenv.config();

export const STORAGE_STATE = path.join(TESTS_DIR, '../playwright/.auth/user.json');

/**
 * The ADMIN stored session, distinct from the candidate `STORAGE_STATE` above.
 *
 * Re-exported rather than re-spelled: it is declared once in `tests/utils/adminCredentials.ts`, which is also what `admin-auth.setup.ts` writes through, so the project that reads the file and the setup that writes it cannot drift onto two paths. `STORAGE_STATE` above is spelled twice (here and in `setup/shared/auth.setup.ts`) — that is the shape not repeated here.
 */
export { ADMIN_STORAGE_STATE };

/**
 * The `_probes` project's `testMatch` (see the project definition below).
 * Hoisted so the orphan check can compare the directory against it.
 */
const PROBE_TEST_MATCH = /(defaultTemplateResults|coldStartBurst)\.probe\.spec\.ts$/;

/**
 * ORPHAN-PROBE GUARD.
 *
 * `_probes` is the one project whose `testMatch` enumerates its files by name rather than globbing the directory — deliberately, because each probe must be invocable one-at-a-time. The cost of enumeration is that ADDING a probe file without adding it to the pattern silently produces a test that matches no project and runs from no command, while still sitting in `specs/` looking like coverage.
 *
 * A comment asking future authors to keep the list in sync would be the same kind of non-guard this check exists to replace, so the invariant is CHECKED.
 * Throwing here fails every `playwright test` / `--list` invocation immediately and by name, which is the earliest point at which the mistake is visible.
 */
const probesDir = path.join(TESTS_DIR, 'specs/_probes');
if (fs.existsSync(probesDir)) {
  const orphans = fs
    .readdirSync(probesDir)
    .filter((f) => f.endsWith('.probe.spec.ts'))
    .filter((f) => !PROBE_TEST_MATCH.test(f));
  if (orphans.length > 0) {
    throw new Error(
      `Orphaned probe spec(s) in tests/specs/_probes — they match NO Playwright project and run ` +
        `from NO command: ${orphans.join(', ')}. Add each to the \`_probes\` project's testMatch ` +
        `(PROBE_TEST_MATCH in this file), or delete the file. Leaving it in place implies coverage ` +
        `that does not exist.`
    );
  }
}

/**
 * Declared soft-assertion budget per spec file, keyed by path relative to `TESTS_DIR`.
 * Hoisted so the budget guard below — and every reader — has ONE place to look for the number, which is why the spec's own header names this symbol instead of restating it.
 *
 * Scoped deliberately to a single file, `voter-journey.spec.ts`. Adding a file here is a deliberate budget decision for that file, not a quiet widening of this table.
 */
const SOFT_ASSERTION_BUDGETS: Record<string, number> = {
  'specs/voter/voter-journey.spec.ts': 139
};

/**
 * SOFT-ASSERTION BUDGET GUARD.
 *
 * Soft assertions are budgeted because they do not fail fast. In a long serial walk a growing population silently degrades failure legibility: one genuinely broken card reports alongside — and is buried by — a hundred-odd other checks, so the run stops telling you which failure mattered. A budget is the statement that every soft slot was a deliberate choice rather than a default reached for under time pressure.
 *
 * A budget stated only in prose drifts one honest addition at a time, and every one of those additions runs green, because a prose claim cannot fail. A comment asking future authors to keep the number in sync would be the same kind of non-guard this check exists to replace, so the invariant is CHECKED — the identical argument this file already makes for its sibling above.
 *
 * The comparison is EQUALITY, not a ceiling: REMOVING a soft assertion without updating the budget throws too, so the declared posture stays honest in both directions and a promotion to a hard `expect()` is recorded rather than absorbed. Counting is by OCCURRENCE — a global regex match over the file contents — not by line, so a line carrying two calls counts as two; `grep -c` semantics would silently undercount it.
 *
 * Throwing here fails every `playwright test` / `--list` invocation immediately and by name. `--list` matters specifically: it does not run `globalSetup`, so a check living in a test or in setup would never see it. Config-load code does.
 */
for (const [rel, budget] of Object.entries(SOFT_ASSERTION_BUDGETS)) {
  const specPath = path.join(TESTS_DIR, rel);
  if (!fs.existsSync(specPath)) {
    throw new Error(
      `Soft-assertion budget names a spec that does not exist: ${rel}. Either restore the ` +
        `file, or drop its entry from SOFT_ASSERTION_BUDGETS in this file. A budget pointing at ` +
        `nothing is a guard that can never fire.`
    );
  }
  // Strip comments before counting. A naive whole-file regex match counts every textual occurrence including inside comments and string literals — so the remediation instruction below ("state the reason in that spec's header") could itself contain the literal `expect.soft(` token and re-trip this very guard by inflating the count with a comment, not code.
  const source = fs
    .readFileSync(specPath, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '') // block comments
    .replace(/(^|[^:])\/\/.*$/gm, '$1'); // line comments (":" guard skips URLs like https://)
  const actual = (source.match(/\bexpect\.soft\s*\(/g) ?? []).length;
  if (actual !== budget) {
    throw new Error(
      `Soft-assertion budget diverged in ${rel} — the declared budget is ${budget} but the file ` +
        // The count is taken outside comments; string literals are NOT excluded (a claim that they were would itself be an unchecked prose claim).
        `carries ${actual} (counted outside comments; string literals are NOT excluded). Convert the ` +
        `new assertion to a hard \`expect()\`, or change the budget in SOFT_ASSERTION_BUDGETS in this ` +
        `file AND record the reason in that spec's header (prose only — do not restate the number; the ` +
        `header deliberately does not). A budget edited to match whatever the file happens to contain ` +
        `is not a budget.`
    );
  }
  // Under-count hole: the count above matches only the literal `expect.soft(` token, so an aliased/destructured soft assertion — e.g.
  // `const soft = expect.soft; soft(x).toBe(y)` — is invisible to it and the budget would silently over-report headroom, the direction in which an unchecked budget drifts. Reject any bare `expect.soft` reference that is not immediately called, so an alias must be introduced deliberately with a budget-guard-aware follow-up rather than slipping past unseen.
  if (/\bexpect\s*\.\s*soft\b(?!\s*\()/.test(source)) {
    throw new Error(
      `${rel} references \`expect.soft\` without calling it directly (an alias or a destructure). ` +
        'The budget above counts call sites textually, so an aliased soft assertion is invisible to ' +
        'it — call `expect.soft(...)` inline, or the budget silently over-reports headroom.'
    );
  }
}

/**
 * TEARDOWN-PREFIX-UNIQUENESS GUARD.
 *
 * `runTeardownAsserted` (`tests/tests/setup/shared/assertTeardown.ts`) turned the before/after row-count accounting into a HARD assertion. That assertion is only valid if each `*.teardown.ts` project owns an `external_id` prefix that no other project can touch concurrently — two data-teardown projects sharing (or substring-overlapping) a prefix race on the same before/after counts, and Playwright does not order data-teardown projects relative to each other unless an explicit `dependencies` edge forces it (most don't — see the perm family's `extraTeardownPrefix`-based cross-chain isolation instead of hard ordering).
 *
 * The guard scans every `*.teardown.ts` file's `const PREFIX = '...'` declaration and throws at config-load time if any two are equal OR one is a string-prefix of another, because a `LIKE '<prefix>%'` scan of the shorter prefix also matches the longer one's rows. A shared prefix is otherwise invisible: the two counts race rather than failing on a fixed value. A comment asking future authors to pick a distinct prefix would be the same non-guard this file's other two checks exist to remove.
 *
 * Deliberately excludes files with no `const PREFIX = '...'` declaration AND no call of `runTeardownAsserted(` or of `teardownBrandedDataset(`, which wraps it (e.g. `contestant-journey.teardown.ts`, which performs no prefix-scoped delete — see `assertTeardown.ts`'s docblock). A file that DOES call either one but whose `const PREFIX` this guard fails to parse is a completeness failure, not a legitimate exclusion — see the `unparsed` check below (an enumeration guard with no completeness check fails the same way the orphan-probe guard above prevents).
 *
 * ENUMERATION SCOPE. Scans all of `TESTS_DIR`, not `TESTS_DIR/setup`, even though all 28 `*.teardown.ts` files live under `setup/` today. The teardown projects' `testMatch` patterns are unanchored regexes (e.g. `/base\.teardown\.ts/`) evaluated against the inherited `testDir` — which is `TESTS_DIR` — so a `*.teardown.ts` added anywhere under it would be PICKED UP AND RUN by Playwright. Scoping the scan to `setup/` would leave exactly that file invisible to the uniqueness check: the same enumeration drift the orphan-probe guard above prevents. Matching the scan to the runner's own scope keeps the two from drifting apart, which a convention ("put teardowns in setup/") would not.
 */
const teardownDir = TESTS_DIR;
// Named precondition, mirroring the ORPHAN-PROBE guard's `fs.existsSync` check above. Without it, a missing/renamed tests directory would die on a raw `readdirSync` ENOENT — the opposite of the "fails immediately and by name" property this guard claims for itself.
if (!fs.existsSync(teardownDir)) {
  throw new Error(
    `Teardown prefix guard: expected directory '${teardownDir}' does not exist. The ` +
      'teardown-prefix-uniqueness guard cannot enumerate *.teardown.ts ' +
      'files without it.'
  );
}
const teardownPrefixDeclarations: Array<{ file: string; prefix: string }> = [];
const unparsedTeardownPrefixFiles: Array<string> = [];
for (const rel of fs
  .readdirSync(teardownDir, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith('.teardown.ts'))) {
  const abs = path.join(teardownDir, rel);
  const source = fs.readFileSync(abs, 'utf8');
  const match = /^\s*(?:export\s+)?const PREFIX(?:\s*:\s*string)?\s*=\s*['"]([^'"]+)['"]/m.exec(source);
  if (match) {
    teardownPrefixDeclarations.push({ file: rel, prefix: match[1] });
  } else if (/\b(?:runTeardownAsserted|teardownBrandedDataset)\(/.test(source)) {
    unparsedTeardownPrefixFiles.push(rel);
  }
}
if (unparsedTeardownPrefixFiles.length > 0) {
  throw new Error(
    "Teardown prefix guard could not parse a `const PREFIX = '...'` declaration in " +
      `${unparsedTeardownPrefixFiles.join(', ')}, but the file calls runTeardownAsserted or ` +
      'teardownBrandedDataset — so its prefix is NOT covered by the uniqueness/overlap check below and a collision could reappear ' +
      'silently. Make ' +
      "the declaration match `const PREFIX = '...'` (a plain top-level string literal), or widen the " +
      'regex above to cover the new shape.'
  );
}
for (let i = 0; i < teardownPrefixDeclarations.length; i++) {
  for (let j = i + 1; j < teardownPrefixDeclarations.length; j++) {
    const a = teardownPrefixDeclarations[i];
    const b = teardownPrefixDeclarations[j];
    if (a.prefix === b.prefix) {
      throw new Error(
        `Teardown prefix collision: '${a.file}' and '${b.file}' both declare PREFIX = '${a.prefix}'. ` +
          `The two data-teardown projects are not guaranteed to be ordered relative to each other, so ` +
          `their runTeardownAsserted before/after row counts can race nondeterministically. ` +
          `Give one of them its own dedicated prefix — and, if it reuses a shared dev-seed ` +
          `template, its own dedicated template registration too, whose nested external_id references ` +
          `are written against that prefix.`
      );
    }
    if (a.prefix.startsWith(b.prefix) || b.prefix.startsWith(a.prefix)) {
      const [shorter, longer] = a.prefix.length <= b.prefix.length ? [a, b] : [b, a];
      throw new Error(
        `Teardown prefix overlap: '${shorter.file}' declares PREFIX = '${shorter.prefix}', which is a ` +
          `string-prefix of '${longer.file}'s PREFIX = '${longer.prefix}'. Both are matched by the SAME ` +
          `\`external_id LIKE '${shorter.prefix}%'\` scan, so the shorter prefix's teardown/count also ` +
          `touches the longer prefix's rows. Choose non-overlapping prefixes.`
      );
    }
  }
}

/**
 * The setup and teardown projects of one dataset: `setupName`, which seeds it, and `teardownName`, which removes it. An opt-in family that uses a perm dataset without the perm chain points a pair of its own at the perm pair's files, so the dataset, its prefix and its teardown accounting stay the perm project's.
 *
 * The teardown runs with `retries: 0`: the accounting assertion in `runTeardownAsserted` is state-mutating, so a retry always observes an already-cleared prefix (0/0/0) and passes. CI's `retries: 3` would mask exactly the partial-delete class the assertion exists to catch, while a local run would still fail on the same defect.
 *
 * @param dataset - The base name of the dataset's `<dataset>.setup.ts` and `<dataset>.teardown.ts` files.
 * @param setupFile - The setup file, when it is not the dataset's own.
 * @param after - The projects the setup waits for.
 */
function datasetPair({
  dataset,
  setupName,
  teardownName,
  setupFile = `${dataset}.setup.ts`,
  after = []
}: {
  dataset: string;
  setupName: string;
  teardownName: string;
  setupFile?: string;
  after?: Array<string>;
}): Array<Project> {
  return [
    { name: setupName, testMatch: fileMatch(setupFile), teardown: teardownName, dependencies: after },
    { name: teardownName, testMatch: fileMatch(`${dataset}.teardown.ts`), retries: 0 }
  ];
}

interface DataTriadOptions {
  /** The spec project's name, and the base name of its `<name>.setup.ts` and `<name>.teardown.ts` files. */
  name: string;
  /** The spec project's `testMatch` under `tests/specs/perm`: by default the file `<name>.spec.ts`. */
  specMatch?: RegExp;
  /** The most workers the spec project uses: one when its specs share state that two files must not change at once. */
  workers?: number;
  /** The project or projects the setup waits for. */
  after: string | Array<string>;
  storageState?: string;
  use?: Project['use'];
}

/**
 * The three projects of one perm dataset: `data-setup-<name>`, which seeds it, `data-teardown-<name>`, which removes it, and the spec project `<name>`, which runs the specs `specMatch` matches under `tests/specs/perm`, each file's tests one at a time, in Desktop Chrome after the setup.
 */
function dataTriad({
  name,
  specMatch = fileMatch(`${name}.spec.ts`),
  workers,
  after,
  storageState,
  use
}: DataTriadOptions): Array<Project> {
  const setupName = `data-setup-${name}`;
  return [
    ...datasetPair({
      dataset: name,
      setupName,
      teardownName: `data-teardown-${name}`,
      after: typeof after === 'string' ? [after] : after
    }),
    {
      name,
      testDir: './tests/specs/perm',
      testMatch: specMatch,
      fullyParallel: false,
      ...(workers === undefined ? {} : { workers }),
      use: { ...devices['Desktop Chrome'], ...(storageState ? { storageState } : {}), ...use },
      dependencies: [setupName]
    }
  ];
}

/**
 * A `testMatch` that matches a file of exactly this name in any directory.
 */
function fileMatch(fileName: string) {
  const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[\\\\/])${escaped}$`);
}

/** The specs that run on the `perm-org-matching` dataset. */
const ORG_MATCHING_SPECS = /[\\/](perm-org-matching|perm-results-preview|perm-voter-tools)\.spec\.ts$/;

/**
 * What the first perm setup waits for: the journey leaves, and every base leaf that reads the `app_settings` row as `data-setup-base` stores it.
 *
 * Waiting on the journey LEAF specs makes the entire perm family run strictly AFTER base + both journeys have completed. base + perm share the `app_settings` JSONB singleton AND have mutually-destructive preclears (the first perm setup's `extraTeardownPrefix: 'test-'` deletes base `test-e2e-base-%` rows; base setup's `e2e-perm-` preclear deletes perm rows), so without this serialization edge they would interleave and leak elections across datasets. The perm→journey direction (NOT base→perm) keeps opt-in `--project` runs (visual/perf/a11y/bank-auth) pulling only `data-setup-base` (+ auth-setup), never the perm family — base still seeds standalone.
 *
 * `eperm07-term-trigger` is in the anchor too. Several other base leaves sit OUTSIDE it and are fine there because they do not hard-assert settings-dependent UI; this one does, twice — the category-intro page it walks through exists only while `questions.categoryIntros.show` is true, and `voterQuestionsPage.clickStart()` only while `questionsIntro.show` is. A perm setup clobbering the `app_settings` singleton mid-walk would therefore surface inside this suite's permanent regression guard for the shared navigation settle, where it would read as a settle regression rather than as `app_settings` contamination.
 *
 * `voter-pageview-only` is in the anchor too. It asserts that only pageviews are sent and that no consent prompt is shown, both of which hold only while the settings row leaves `analytics.trackEvents` off, as `data-setup-base` stores it; a perm setup REPLACEs that row, and the analytics-tracking one turns the setting on. The spec must therefore finish before the first perm setup starts.
 *
 * `client-error-reporting` is in the anchor too. Its voter and contestant pages must render while it runs: every perm setup REPLACEs the settings row, some of them with a row that turns an app off, and the head's `test-` pre-clear deletes the candidate whose stored session opens the Contestant App. The spec must therefore finish before the first perm setup starts.
 * `voter-locale-prefix` is in the anchor too. It asserts that each route answers 200 without a redirect and carries the expected `html[lang]`, which holds only while the settings row serves the voter and Contestant apps as `data-setup-base` stores it; every perm setup REPLACEs that row, and some turn an app off or the site into maintenance. The spec must therefore finish before the first perm setup starts.
 *
 * `contestant-a11y-scan` is in the anchor too. It scans authenticated candidate surfaces against the `app_settings` singleton as `data-setup-base` left it, so it must finish before the first perm setup REPLACEs that singleton. Without the edge it would still precede the perm family — but only INCIDENTALLY, because the anchor happens to name `contestant-journey`, which happens to share the scan's phase. Naming the scan directly means a later edit that moves `contestant-journey` cannot silently move the perm family ahead of it.
 *
 * The entry is conditional on the same `PLAYWRIGHT_NO_A11Y` opt-out that declares the project: Playwright rejects a dependency on a project that was never declared, so an unconditional entry would make `PLAYWRIGHT_NO_A11Y=1` fail at config load. That interaction is resolved here with the file's own existing opt-out convention rather than a new mechanism.
 *
 * `contestant-entity-selection` is in the anchor too. It asserts UI that depends on the served entity types: the base dataset serves candidates and organizations, so its user is listed three entities, in two groups, and reaches an organization's home, while every perm setup REPLACEs the settings row, all but one of them with a row that serves candidates alone, and the head's `test-` pre-clear deletes the rows the user edits. The spec must therefore finish before the first perm setup starts.
 *
 * `contestant-terms-gate-phone` is in the anchor too. The view it opens is served only while the Contestant App is on and the row its user edits exists: every perm setup REPLACEs the settings row, and the head's `test-` pre-clear deletes that row. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `contestant-email-registration` is in the anchor too. Its walk needs the candidate the base dataset reserves for it, a settings row that serves candidates and lets them register by email, and the Contestant App on: every perm setup REPLACEs the settings row, and the head's `test-` pre-clear deletes the candidate. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `contestant-code-registration` is in the anchor too. Its tests need the organization the base dataset reserves for it, a settings row that serves organizations and lets them register with a code, and the Contestant App on: every perm setup REPLACEs the settings row, and the head's `test-` pre-clear deletes the organization. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `contestant-password-recovery` is in the anchor too. Its tests need the candidate the base dataset reserves for it, a settings row that serves candidates and honours an email invitation for one, and the Contestant App on: every perm setup REPLACEs the settings row, and the head's `test-` pre-clear deletes the candidate. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `contestant-entry-phone` is in the anchor too. Its screens need the two candidates the base dataset reserves for the entry scans, a settings row that serves candidates, lists the email and the code mode for them and leaves answers unlocked, and the Contestant App on: every perm setup REPLACEs the settings row, and the head's `test-` pre-clear deletes the candidates. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `contestant-entry-scan` is in the anchor too. Its scans need the two candidates the base dataset reserves for them, a settings row that serves candidates, lists the email and the code mode for them and leaves answers unlocked, and the Contestant App on: every perm setup REPLACEs the settings row, and the head's `test-` pre-clear deletes the candidates. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `admin-account-flows` is in the anchor too. Its walk reads the settings row `data-setup-base` stores, and every perm setup REPLACEs that row. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `admin-contestants` is in the anchor too. It writes on the rows the base dataset reserves for it, which the head's `test-` pre-clear deletes, and its pages read the settings row `data-setup-base` stores, which every perm setup REPLACEs. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `admin-nomination-review` is in the anchor too. It writes on the rows the base dataset reserves for it, which the head's `test-` pre-clear deletes, its queue is project-wide, so no perm setup may write rows into it while its tests filter to their own, and its pages read the settings row `data-setup-base` stores, which every perm setup REPLACEs. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `admin-questions` is in the anchor too. It writes question rows in the suite's project and reads the settings row every perm setup REPLACEs, its owned rows carry a `test-` external id the head's pre-clear deletes, and it renumbers and restores the display order of the base dataset's categories and questions, which the voter journeys read. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `voter-portrait-cache` is in the anchor too. It loads the results page of the base dataset twice and asserts that the second load takes every portrait the first one fetched from the browser cache: the head's `test-` pre-clear deletes the base candidates and their portraits, which would change the set of portraits between the two loads. The spec must therefore finish before the first perm setup starts. Its own dependencies place it in a phase that ends before then; naming it here states the order instead of leaving it to follow from another project's edges.
 *
 * `admin-a11y-scan` is in the anchor too. Its pages read the settings row `data-setup-base` stores, which every perm setup REPLACEs, and the contestant page it scans is that of a base candidate, which the head's `test-` pre-clear deletes. The spec must therefore finish before the first perm setup starts. Its entry is conditional on `PLAYWRIGHT_NO_A11Y` for the same reason as that of `contestant-a11y-scan`.
 *
 * `candidate-mail` is in the anchor too. Its users and candidates live in the base dataset's project, whose settings row every perm setup REPLACEs and whose rows the head's `test-` pre-clear deletes. The spec must therefore finish before the first perm setup starts.
 *
 * `contestant-commands` is in the anchor too. Its candidate is nominated in the base dataset's elections and answers its questions, under the settings row every perm setup REPLACEs. The spec must therefore finish before the first perm setup starts.
 *
 * `support-fallback` is in the anchor too. Its email link goes to the contact the settings row publishes, which every perm setup REPLACEs, and it shares the suite project's support throttle rows with the other support projects, so the support projects run one after another through their dependency chain, with `support-fallback` first. The spec must therefore finish before the first perm setup starts.
 *
 * `support-tickets` is in the anchor too. Its email link and its leak scan read the contact the settings row publishes, which every perm setup REPLACEs; its contestant test signs in as the editor of a candidate in the suite's project, whose candidates the head's `test-` pre-clear deletes; and it shares the suite project's support throttle rows and opt-ins with the other support projects, after `support-fallback` in their chain. The spec must therefore finish before the first perm setup starts.
 *
 * `support-notify` is in the anchor too. It opts in admins of the suite project and spends the suite project's mail ceiling, which the other support projects share, so it runs last in their chain, after `support-tickets`; its admins are users the head's `test-` pre-clear does not touch, but the settings row every perm setup REPLACEs decides its mail's locale and sender name. The spec must therefore finish before the first perm setup starts.
 */
const PERM_CHAIN_ANCHOR = [
  'voter-journey',
  'contestant-journey',
  'contestant-entity-selection',
  'contestant-terms-gate-phone',
  'contestant-email-registration',
  'contestant-code-registration',
  'contestant-password-recovery',
  'contestant-entry-scan',
  'contestant-entry-phone',
  'admin-account-flows',
  'admin-contestants',
  'admin-nomination-review',
  'admin-questions',
  'candidate-mail',
  'contestant-commands',
  'eperm07-term-trigger',
  'voter-pageview-only',
  'client-error-reporting',
  'voter-locale-prefix',
  'voter-portrait-cache',
  'support-fallback',
  'support-tickets',
  'support-notify',
  ...(process.env.PLAYWRIGHT_NO_A11Y ? [] : ['contestant-a11y-scan', 'admin-a11y-scan'])
];

/**
 * The perm serial chain, in run order.
 *
 * Perm specs live under `tests/specs/perm/`; the voter-app project's testDir is `./tests/specs/voter`, so perm specs are categorically outside its discovery surface.
 *
 * Every perm setup overwrites the single global `app_settings` row (setupFromTemplate → Writer Pass-5), so a perm setup must never run while a journey or another perm spec reads it. The family is therefore one linear sequence: the first setup waits for `PERM_CHAIN_ANCHOR`, and each later setup waits for the previous entry's SPEC project, not its setup. Playwright forbids a setup to depend on a teardown project, so this is the strictest ordering it can declare. Cross-chain row isolation is enforced inside `setupFromTemplate` via `extraTeardownPrefix` (each setup clears the whole `test-perm-` / `e2e-perm-` family before seeding its template), so no setup depends on the previous teardown having finished. Each dataset uses a distinct `externalIdPrefix` and its teardown removes only that prefix.
 *
 * The chain is what makes a `--project=<perm spec>` run pull in the journeys and every earlier perm entry. To verify one entry in isolation, run the REAL setup project then the spec, both with `--no-deps`:
 *   yarn test:e2e --project=data-setup-perm-per-app-notifications --no-deps
 *   yarn test:e2e --project=perm-per-app-notifications --no-deps
 * (`--no-deps` reproduces the exact full-suite setup state without the chain; run `yarn db:reset` afterwards to drop the standalone seed.)
 *
 * After the last entry, `data-setup-perm-analytics-tracking` waits for `PERM_CHAIN_TAIL`, `voter-research-hooks` follows `voter-prefs-tracking`, and the identity-provider and Admin App projects follow `voter-research-hooks`.
 */
const PERM_CHAIN: Array<Omit<DataTriadOptions, 'after'>> = [
  // Draft questions and a draft category kept from an anonymous voter, a candidate and an admin viewing the voter app, beside their published siblings, and an Admin App publish and unpublish reaching the voter. First in the chain, so a targeted run of it pulls only `PERM_CHAIN_ANCHOR`. Its setup stores one session for the candidate's editor and one for a project admin; no other project reads them.
  { name: 'perm-question-drafts' },
  { name: 'perm-1e1cg1co' },
  // Branded first paint with no script, the brand font from storage, the per-scheme assets and axe in light and dark; its `afterAll` restores an empty customization.
  { name: 'perm-branding' },
  // The Admin App's branding editor as a project admin and a project editor, the voter app on its next load, the refusals of users without the permission and axe in light and dark; each test starts from an empty customization and its `afterAll` restores one.
  { name: 'perm-branding-editor' },
  // The account-access sign-in and recovery mails branded in every supported locale, the SVG logo's app-name fallback, the plain unbranded mail and the project's own mail texts, read in Mailpit; its `afterAll` restores an empty customization.
  { name: 'perm-branding-mail' },
  // The front page's content, steps, intro skip and partner logos, the link-preview tags, the share action and the login posters, with no script and after hydration; its `afterAll` restores the seeded settings and an empty customization.
  { name: 'perm-front-page' },
  { name: 'perm-2e-shared' },
  { name: 'perm-2e-asymmetric' },
  // A voter's walk and a contestant's nomination editor under "start from the constituency"; its setup stores one contestant session.
  { name: 'perm-startfromcg' },
  { name: 'perm-disjoint-1co' },
  { name: 'perm-disable-election-1co' },
  { name: 'perm-disable-election-2co' },
  { name: 'perm-not-located-2e2cg' },
  // The single node covers the voter-app, contestant-app and maintenance modes, re-seeding the app_settings singleton per access mode in-spec.
  { name: 'perm-access-disable' },
  { name: 'perm-per-app-notifications' },
  { name: 'perm-missing-nominations' },
  // Operates against the 3-locale staticSettings base (en/fi/sv) directly — no runtime override.
  { name: 'perm-localisation-positive' },
  // Full 3-surface coverage. Setup mints a per-perm storage state via real forceRegister + UI login, consumed by the authenticated sub-tests in perm-answers-locked.spec.ts.
  { name: 'perm-answers-locked' },
  // Authenticated candidate via real forceRegister + UI login.
  { name: 'perm-hide-hero' },
  // Unauthenticated voter intro + Banner header-feedback assertion + feedback-form open, EXTENDED with the results-view feedback/survey popup-coordination assertions (placement, timing/once, no-double-pop, dismiss-persistence) + the survey.showIn[] per-surface audit.
  { name: 'perm-show-feedback-survey' },
  // Unauthenticated voter intro + Banner header-help button + /en/about URL assertion.
  { name: 'perm-header-show-help' },
  // Unauthenticated; spec asserts on the 307 redirect from /en/nominations to /en.
  { name: 'perm-hide-all-nominations' },
  // Voter walk asserts ONLY on candidate visibility (no org count assertion).
  { name: 'perm-hide-if-missing-answers' },
  // Voter walk → /questions asserts absence of the election-tag testid.
  { name: 'perm-hide-election-tags' },
  // Voter walk → /questions asserts absence of the category-tag testid.
  { name: 'perm-hide-category-tags' },
  // Two describe blocks: candidate-side authenticated (via storage state minted in setup) + voter-side unauthenticated /results walk.
  { name: 'perm-disable-allow-open' },
  // Voter visibility matrix (video on q1/q3/q5 only, none on q2/q4 or any category intro) + candidate hideVideo slice (authenticated via a storage state minted in setup).
  { name: 'perm-question-video' },
  // Voter questions-flow info matrix: popup-modal mode (interactiveInfo.enabled=true, shipped default) vs the static-expander mode (per-question re-seed), plus customData.infoSections and per-type arguments (Likert/Boolean/Categorical). Unauthenticated voter slice → no storage state.
  { name: 'perm-interactive-info' },
  // Voter results-flow organization-match matrix: matching.organizationMatching none / answersOnly / impute, re-seeded per mode. PRIMARY: exact per-mode org match scores (none → no score; answersOnly → org's own answers only, blanks penalised polar-opposite; impute → member-imputed, differs from answersOnly). SECONDARY: About-page org-matching disclosure per mode. Unauthenticated voter slice → no storage state (the results path answers in-test).
  // `perm-results-preview.spec.ts`, the live top results on the question pages, and `perm-voter-tools.spec.ts`, changing answers beside the results, bookmarks and the comparison, run on the same dataset. All three files write the settings row, so they run one at a time.
  {
    name: 'perm-org-matching',
    specMatch: ORG_MATCHING_SPECS,
    workers: 1
  },
  // The page heroes and trimmed sections of About, Info, Intro and the results; each test writes the customization or the settings and restores both. Its setup uploads two poster pairs and its teardown empties the customization.
  { name: 'perm-content-pages' },
  // Question weights and the keyboard model of the answer choices; each test that writes the settings restores them. Its expected scores depend on this dataset's neutral candidate answers.
  { name: 'perm-question-weights' },
  // The voter app's small optional features: the distance metric, the few-nominations warnings, the question number, the arguments in the basic info and a ranking's range labels. Each test restores the settings and the question it wrote. Its expected scores depend on this dataset's candidate answers.
  { name: 'perm-optional-features' },
  // An organization's editor and a candidate's editor on their own entity's pages, and an anonymous voter on what those pages publish. One of the two perm datasets whose settings serve both entity types. Its setup seeds a confirmed organization, an unconfirmed organization and an unconfirmed candidate and stores one session for each one's editor; the spec selects a session per describe, so the project carries no `storageState` of its own. The three sessions are this dataset's own and no other project reads them.
  { name: 'perm-organization-editing' },
  // The editor of a candidate and of an organization on their own entity's pages, with and without a nomination. Its settings serve both entity types. Its setup seeds a candidate and an organization with no nomination row and a candidate with one, and stores one session for each one's editor; the spec selects a session per describe, so the project carries no `storageState` of its own. The three sessions are this dataset's own and no other project reads them.
  { name: 'perm-unnominated-entities' },
  // The editor of a candidate and of a party on the entity's nominations. Its settings serve both entity types. Its setup seeds three elections of three nomination shapes, a candidate and a party with no nomination row, a candidate and a party with nominations and the parties and alliances a nomination can stand under, and stores one session for each of its four editors; each spec selects a session per describe, so the project carries no `storageState` of its own. The four sessions are this dataset's own and no other project reads them. One spec per surface in `perm-contestant-nominations/`; the specs change the project's locks and its elections' nomination shapes, so they run one at a time in one worker.
  { name: 'perm-contestant-nominations', specMatch: /perm-contestant-nominations\/.+\.spec\.ts/, workers: 1 },
  // A candidate's editor on the profile and the opinion questions, and a project admin acting as the candidate while it is locked out. Its setup seeds one candidate with one nomination under no parent and no answers, two info and two opinion categories, a long-text, an ordered multiple-choice and an open-answer question, and stores one session for the candidate's editor and one for the act-as admin, signed in through the Admin App; no other project reads them. One spec per surface in `perm-candidate-editing/`, the act-as spec among them; the specs change the candidate's answers, nomination and image, the project's lock and whether the Contestant App is open, so they run one at a time in one worker.
  { name: 'perm-candidate-editing', specMatch: /perm-candidate-editing\/.+\.spec\.ts/, workers: 1 }
];

const PERM_CHAIN_PROJECTS = PERM_CHAIN.flatMap((entry, i) =>
  dataTriad({ ...entry, after: i === 0 ? PERM_CHAIN_ANCHOR : PERM_CHAIN[i - 1].name })
);

/** The spec project of the chain's last entry. */
const PERM_CHAIN_TAIL = PERM_CHAIN[PERM_CHAIN.length - 1].name;

/** The tag of the two describes of `contestant-identity-provider.spec.ts` that write the project's one settings row: `contestant-identity-provider-matrix` runs them, and `contestant-identity-provider` runs the rest. `tests/tests/utils/identityProviderMatrixTag.test.ts` holds the tagged describes to the settings-row writers. */
const IDENTITY_PROVIDER_MATRIX_TAG = /(?:^|\s)@identity-provider-matrix(?:\s|$)/;

/**
 * Every project of the gate suite EXCEPT the terminal closed-project trio, which is appended in `defineConfig` below.
 *
 * Hoisted out of `defineConfig` so the terminal node can DERIVE its dependency list from this array at config load (see `CLOSED_PROJECT_DEPENDENCIES`) instead of restating it by hand.
 */
const BASE_PROJECTS: Array<Project> = [
  // === Shared base auth setup (DEFAULT-ON) ===
  //
  // The specialized projects below depend on `data-setup-base` for their seed.
  // performance / a11y-smoke / contestant-a11y-scan run by default (opt-OUT via PLAYWRIGHT_NO_*); visual-regression (PLAYWRIGHT_VISUAL), translation-review-shots (PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS), the WebKit and Firefox projects (PLAYWRIGHT_OTHER_BROWSERS) and the voiceover family (PLAYWRIGHT_VOICEOVER) are opt-IN and are excluded from the default run -- see the OPT-IN list in the docblock of the config object below and the gate expressions on each project below. The identity-provider projects (`bank-auth`, and `contestant-identity-provider` with its setup and teardown) are declared unconditionally and run by default; `tests/scripts/e2e-run.sh` prepares their environment. `auth-setup` (candidate storageState) also depends on `data-setup-base`, and is declared UNCONDITIONALLY, so the default `yarn test:e2e` DOES run the candidate-login storageState step.
  //
  // SOURCE OF TRUTH: the `...(process.env.X ? [...] : [])` gate expression on each project below decides whether it runs, not any prose in this file.
  // If a comment and a gate disagree, the gate is right and the comment is a bug.
  //
  // The registered-base-candidate contract: the candidates table carries no email column, so the seed cannot ship a *registered* candidate. `auth-setup` therefore force-registers base CA-AA-1 itself via SupabaseAdminClient before its UI login — the same mechanism every perm-* setup uses. See tests/tests/utils/testCredentials.ts.
  //
  // visual-regression stays opt-in for a snapshot-portability reason, NOT a blocker: its PNG baselines are Linux/x86_64 captures and only reproduce on the CI runner image (re-baseline procedure in the visual spec's docblock).
  // The CI job that runs it is blocking.
  //
  // THREE projects consume the candidate storageState: `visual-regression` (opt-in), and `contestant-a11y-scan` and `contestant-entry-phone` (default-on). The default-on readers are why `auth-setup` is not gated behind PLAYWRIGHT_VISUAL. `performance`, `a11y-smoke` and `bank-auth` still depend on `data-setup-base` directly, not on auth-setup.
  //
  // WHY THIS WIRING AND NOT THE TWO THIS FILE ALREADY WARNS ABOUT. Reaching the candidate `(protected)` routes forces a dependency-graph change, and the comment at the `data-setup-identity-provider` project below shows how easily this graph is reasoned about wrongly. The scan runs in the third scheduling phase, alongside `contestant-journey` alone; the two rejected shapes fail as follows:
  //   · adding `auth-setup` to `a11y-smoke.dependencies` would make the 18 voter a11y scans depend on a candidate login and cost `a11y-smoke` its 1-setup isolation; · appending the scan to the tail of the perm serial chain would enter as the 55th scheduling phase, after 25 `test-` pre-clears, with the last `app_settings` REPLACE being a perm setup rather than `data-setup-base`.
  //
  // Auth setup - registers two users on the base dataset, logs each in and saves one storageState file per user (depends on the merged base dataset being seeded): the base candidate's user at `STORAGE_STATE`, and a user who has not accepted the terms of use at `TERMS_PENDING_STORAGE_STATE` (declared in `tests/utils/testCredentials.ts`). Declared UNCONDITIONALLY: the default-on `contestant-a11y-scan` project below consumes both stored sessions, `contestant-entry-phone`, which no variable gates, reads the base candidate's session for the password-reset page, and `contestant-terms-gate-phone`, which no variable gates either, is a second reader of the session of the user who has not accepted.
  {
    name: 'auth-setup',
    // ANCHORED, and it has to be. `testMatch` is an unanchored regex tested against the whole path, so an unanchored `/auth\.setup\.ts/` also matches `setup/admin/admin-auth.setup.ts` — MEASURED, not hypothesised: `--list` then collects the admin setup under BOTH this project and `data-setup-admin-auth`, which would write the admin stored session twice, from two projects, at two different points in the schedule (once here, before the perm chain, and once at the chain's tail). Two projects writing one session file is the race this config's own comments warn about, and it has no symptom until it produces a confident wrong answer. The `[\\/]` prefix is what makes `-auth.setup.ts` stop matching while `shared/auth.setup.ts` still does.
    testMatch: /[\\/]auth\.setup\.ts$/,
    dependencies: ['data-setup-base']
  },

  // === Specialized Projects ===
  //
  // performance / a11y-smoke run BY DEFAULT in `yarn test:e2e`; opt OUT of either with the matching PLAYWRIGHT_NO_* env: `PLAYWRIGHT_NO_PERF=1 yarn test:e2e`, `PLAYWRIGHT_NO_A11Y=1 yarn test:e2e`. visual-regression stays OPT-IN (see the notes above): `PLAYWRIGHT_VISUAL=1 npx playwright test -c tests/playwright.config.ts --project=visual-regression`.

  // Visual regression: screenshot comparison for key pages (OPT-IN — see the snapshot-portability note above; the CI job itself is blocking).
  ...(process.env.PLAYWRIGHT_VISUAL
    ? [
        {
          name: 'visual-regression',
          testDir: './tests/specs/visual',
          use: { ...devices['Desktop Chrome'] },
          dependencies: ['data-setup-base', 'auth-setup']
        }
      ]
    : []),

  // Translation review screenshots (OPT-IN, PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS): phone-width PNGs of the Contestant App's entry flow in Finnish and Swedish, and the label widths the review sheet's width limits are computed from. They are artefacts for the native reviewers, not baselines, and the spec asserts only that each screen was reached. No default project's `testDir` reaches `tests/specs/review/`. It writes on the two candidates `contestant-entry-scan` and `contestant-entry-phone` reserve, so it is run alone: `PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project translation-review-shots`. The same variable makes the `locales:` tests of `perm-contestant-nominations` capture the nomination editor's steps. Its tests run in order in one worker, so that the hooks seed once, hence `fullyParallel: false`.
  ...(process.env.PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS
    ? [
        {
          name: 'translation-review-shots',
          testDir: './tests/specs/review',
          testMatch: /translation-review-shots\.spec\.ts/,
          fullyParallel: false,
          use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
          dependencies: ['data-setup-base', 'auth-setup', 'data-setup-passwordless-session']
        }
      ]
    : []),

  // Performance budgets: page load timing assertions (default-on; disable with PLAYWRIGHT_NO_PERF).
  //
  // Tracing is OFF for this project only. Trace recording runs in the browser while the measured window is open, so its cost lands inside `timeToMatches`. Measured on the same results reload, idle dev server, 3 runs each (2026-10-03): Playwright 1.63 traced 584–611 ms, untraced 241–244 ms; Playwright 1.58 traced 213–243 ms. The budget is calibrated on a window that carries no such overhead. A failing run still prints the spec's own `Results performance:` diagnostics (time to matches, fetch count, ttfb).
  ...(process.env.PLAYWRIGHT_NO_PERF
    ? []
    : [
        {
          name: 'performance',
          testDir: './tests/specs/perf',
          use: { ...devices['Desktop Chrome'], trace: 'off' },
          dependencies: ['data-setup-base']
        }
      ]),

  // Accessibility smoke: WCAG 2.1 AA scan via @axe-core/playwright (default-on; disable with PLAYWRIGHT_NO_A11Y).
  //
  // The a11y scan family is TWO projects over ONE shared scan core (`tests/tests/utils/axeScan.ts`), split because they need different browser state: `a11y-smoke` runs the public voter routes unauthenticated, while `contestant-a11y-scan` runs the candidate `(protected)` routes with the stored candidate session. One `describe` of its spec swaps in the other session `auth-setup` stores, that of a user who has not accepted the terms of use, to scan the terms-of-use view; the project's own `storageState` stays `STORAGE_STATE`. Two more `describe`s swap in the two sessions `data-setup-entity-selection` stores, that of a user who edits several entities and that of a user who edits none, to scan the profile selection screen, the menu's switch item and the "nothing to edit" view; the dependency on that setup exists for those two files alone, and the scans only read them. A Playwright project selects by directory and filename, so each carries an EXPLICIT `testMatch`.
  //
  // The explicit `testMatch` on `a11y-smoke` is not bookkeeping. It declares `testDir: './tests/specs/a11y'` and would otherwise collect the sibling candidate spec and run it WITHOUT the stored session — every candidate route would 307 to the login form, and the scan would report a clean zero about a login page. That is the one direction in which this wiring can be silently wrong AND green.
  ...(process.env.PLAYWRIGHT_NO_A11Y
    ? []
    : [
        {
          name: 'a11y-smoke',
          testDir: './tests/specs/a11y',
          testMatch: /a11y-smoke\.spec\.ts/,
          use: { ...devices['Desktop Chrome'] },
          dependencies: ['data-setup-base']
        },
        {
          name: 'contestant-a11y-scan',
          testDir: './tests/specs/a11y',
          testMatch: /contestant-a11y\.spec\.ts/,
          use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE },
          dependencies: [
            'data-setup-base',
            'auth-setup',
            'data-setup-entity-selection',
            'data-setup-passwordless-session'
          ]
        },
        // admin-a11y-scan — LEAF. The accessibility scans of the Admin App's protected pages, as they load, in the light theme and in a browser context created dark; the 320 px check of the collection pages; and every page in every supported locale but English, checked for English catalogue strings. It writes nothing on the dataset. It signs in as an admin of its own, which its own hooks make under an address prefix of its own and remove after the last test, asserting that none is left, so it has no teardown project. Every visitor starts signed out, hence the empty stored session. It depends on `data-setup-base` alone, for the candidate and the question it scans and for the project's settings, and not on the stored admin session, whose setup waits for the perm chain. `testMatch` names the one spec file: the project shares its `testDir` with the other admin projects, each of which matches its own file alone. Its tests share the admin the hooks make and run in order in one worker, hence `fullyParallel: false`. It is in `PERM_CHAIN_ANCHOR`, so it finishes before the first perm setup starts; the reason is given there.
        {
          name: 'admin-a11y-scan',
          testDir: './tests/specs/admin',
          testMatch: /admin-a11y-scan\.spec\.ts/,
          fullyParallel: false,
          use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
          dependencies: ['data-setup-base']
        }
      ]),

  // Bank auth (Idura): the identity-callback Edge Function, called directly.
  // DEFAULT-ON. Its tests need `identity-callback` served with the identity provider's test environment, which `tests/scripts/e2e-run.sh` serves for every run; against a stack without that environment they fail on their own assertions.
  {
    name: 'bank-auth',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-bank-auth\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // The identity-provider specs: the provider's flow walked in a browser against the mock issuer, each test with an identity of its own, from the registration screen through the provider and the callback to the view the account lands on.
  //
  // DEFAULT-ON. The setup JOINS THE TAIL OF THE PERM SERIAL CHAIN (see `dependencies` below): it seeds its own dataset, under the `e2e-bankauth-idp-` prefix, whose settings REPLACE the stored row whole, and states the candidates' registration modes as the identity provider, email and code. `voter-research-hooks` is the chain's last leaf, so that REPLACE cannot overlap any other project's. Ordering edges express ORDER, not MUTUAL EXCLUSION, and the `app_settings` JSONB singleton needs the latter — which in this config is spelled "be in the serial chain". The two cheaper-looking alternatives are both measured unsound:
  //   · `['data-setup-base']` puts this project in the SAME phase as `voter-journey` / `performance` /
  //     `a11y-smoke` (identical dependency set → identical phase, see
  //     playwright/lib/runner/tasks.js createPhasesTask), so the REPLACE lands mid-spec in a full run.
  //   · `['voter-journey', 'contestant-journey']` merely RELOCATES the race: it lands this project in the same phase as `data-setup-perm-question-drafts`, the first perm setup, which does the same REPLACE. Do not "fix" it that way.
  //
  // An isolated `--project=contestant-identity-provider` run therefore pulls the whole chain transitively and takes full-suite time rather than seconds. `data-setup-base` is ordered before this project transitively, so `base.setup`'s sweep of an orphaned `e2e-bankauth-` dataset from an aborted prior run still runs first.
  //
  // The teardown removes the dataset, the entities the application made for the users the specs made, and those users. The spec's browser context ignores HTTPS errors: its authorize leg navigates the browser to the mock issuer at `https://127.0.0.1:9443/oauth2/authorize`, served with a committed self-signed localhost cert, and Chrome would otherwise reject the cert and never follow the issuer's redirect back to `/api/oidc/callback`. TEST-ONLY: the browser context of this project alone. `tests/scripts/e2e-run.sh` starts the mock OIDC issuer in every run, and the dev server trusts its cert through `NODE_EXTRA_CA_CERTS`, which the wrapper sets.
  {
    name: 'data-setup-identity-provider',
    testMatch: /identity-provider\.setup\.ts/,
    teardown: 'data-teardown-identity-provider',
    // APPEND TO THE TAIL OF THE PERM SERIAL CHAIN.
    dependencies: ['voter-research-hooks']
  },
  {
    name: 'data-teardown-identity-provider',
    testMatch: /identity-provider\.teardown\.ts/,
    // reason: as for every `datasetPair` teardown.
    retries: 0
  },
  // The spec's describes other than the two that write the settings row. Each mints its own identities and addresses and reads mail, accounts and entities by them alone, so the describes run side by side; the spec keeps each describe's tests in order in one worker.
  {
    name: 'contestant-identity-provider',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-identity-provider\.spec\.ts/,
    grepInvert: IDENTITY_PROVIDER_MATRIX_TAG,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] },
      ignoreHTTPSErrors: true
    },
    dependencies: ['data-setup-identity-provider']
  },
  // The spec's two describes that write the project's one settings row: which entity types register with the provider, and the provider's mode switched off. They run after every other test of the spec, in one worker, so no other test sees the matrix they write. `grep` and the other project's `grepInvert` are complementary over the describes' tag, so every test of the file belongs to exactly one project.
  {
    name: 'contestant-identity-provider-matrix',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-identity-provider\.spec\.ts/,
    grep: IDENTITY_PROVIDER_MATRIX_TAG,
    workers: 1,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] },
      ignoreHTTPSErrors: true
    },
    dependencies: ['contestant-identity-provider']
  },

  // === base / voter-journey chain ===
  //
  // Project graph (independent — no cross-chain dependency):
  //   data-setup-base → voter-journey
  //   data-setup-base ↦ data-teardown-base (via teardown: key)
  //
  // The base chain seeds standalone (no perm dependency). The base setup retains a defensive `extraTeardownPrefix: 'e2e-perm-'` pre-clear (shared/base.setup.ts) — an idempotent wipe of the SEPARATE `e2e-perm-` namespace, never the base `test-` rows — so a perm chain that ran earlier in the same DB session cannot leak rows into the base dataset.
  {
    name: 'data-setup-base',
    testMatch: /base\.setup\.ts/,
    teardown: 'data-teardown-base'
    // reason: base seeds with NO perm dependency so opt-in `--project` runs (visual/perf/a11y/bank-auth) pull only base + auth and work standalone.
    // Cross-namespace isolation for the DEFAULT full-suite run is enforced in the OPPOSITE direction: the perm family depends on the journey leaves (see `data-setup-perm-question-drafts` below), so perm runs strictly AFTER base
    // + journeys and never interleaves with base on the shared single DB / `app_settings` singleton. The base setup's `extraTeardownPrefix: 'e2e-perm-'` pre-clear is a belt-and-braces guard for any residual perm rows from a prior DB session.
  },
  {
    name: 'data-teardown-base',
    testMatch: /base\.teardown\.ts/,
    // reason: as for every `datasetPair` teardown.
    retries: 0
  },
  // `video: 'retain-on-failure'`. This project owns the term-trigger step, whose failure is a LATENCY signal, not an absence signal: the recorded occurrence's own page snapshot showed the trigger present. A trace records what the test asserted; only a video records what the page was DOING across the Base-2 → Base-3 hop while the budget expired. Bounded by construction — this project runs ONE test, and a green run produces zero video bytes.
  {
    name: 'voter-journey',
    testDir: './tests/specs/voter',
    testMatch: /voter-journey\.spec\.ts/,
    fullyParallel: false, // single-test serial journey
    use: { ...devices['Desktop Chrome'], video: 'retain-on-failure' },
    dependencies: ['data-setup-base']
  },

  // eperm07-term-trigger — LEAF. Isolated hunt spec for the intermittent term-trigger failure: drives ONLY Base-1 → Base-2 → Base-3 and asserts the in-text <Term> affordance, so the ~1-in-8 event can be forced and observed in seconds instead of in a 648 s full-suite run. Reads the base dataset read-only (no teardown of its own). `video: 'on'` rather than retain-on-failure — this project runs one short test, so keeping the near-miss recordings (a run that passed at 1.9 s of a 2 s budget) is cheap and is exactly the latency evidence the hunt needs. `testMatch` is scoped to the hunt spec; `voter-journey`'s `testMatch` (/voter-journey\.spec\.ts/) does not match this filename, so neither project picks up the other's specs. NOT under `_probes`: that project is excluded from the gate suite by the root `test:e2e` script's `--grep-invert @probe`, which would make this spec invisible to the 16-run determinism gate.
  {
    name: 'eperm07-term-trigger',
    testDir: './tests/specs/voter',
    testMatch: /eperm07-term-trigger\.spec\.ts/,
    use: { ...devices['Desktop Chrome'], video: 'on' },
    dependencies: ['data-setup-base']
  },

  // voter-pageview-only — LEAF. With `analytics.trackEvents` off, the voter app sends the pageview and nothing else, and shows no consent prompt. Reads the base dataset read-only, whose stored settings leave `trackEvents` at its shipped default, off (no teardown of its own). The settings row is what the spec asserts against, so the project is named in the dependencies of the first perm setup, and no perm setup replaces the row while it runs. Needs the server to run with `ANALYTICS_PROVIDER=log`. `testMatch` is scoped to its one spec; sibling voter-* projects' exact testMatch excludes it.
  {
    name: 'voter-pageview-only',
    testDir: './tests/specs/voter',
    testMatch: /voter-pageview-only\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // client-error-reporting — LEAF. A thrown error and an unhandled rejection in the Voter App and the Contestant App reach the dev server's log as `Client error` lines with the build id and route id, and nothing personal reaches the request or the log. Reads the base dataset read-only, with the candidate's stored session (no teardown of its own). Its pages must render while it runs, so it is in `PERM_CHAIN_ANCHOR`. Reads the dev server's log through the wrapper's `E2E_DEVSERVER_LOG` and fails by name without it.
  {
    name: 'client-error-reporting',
    testDir: './tests/specs/ops',
    testMatch: /client-error-reporting\.spec\.ts/,
    use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE },
    dependencies: ['data-setup-base', 'auth-setup']
  },

  // support-fallback — LEAF. A typed support message is never lost: with the filing aborted, answered 500 or held past the form's timeout, the text stays in its field and can be selected, Retry files it once, Copy copies exactly the text, the email link goes to the published contact with the text first, a reload keeps the draft and a message too long for an email link is announced as shortened. It files three tickets in the suite's project, each marked, and deletes them through the admin RPC with an admin of its own, which its hooks make and remove under an address prefix of its own, asserting that nothing is left, so it has no teardown project. Every visitor starts signed out, hence the empty stored session. Its tests share that admin and the per-run budget its header states, so they run in order in one worker, hence `fullyParallel: false`. It is first in the support chain (`support-fallback` → `support-tickets` → `support-notify`), whose projects share the suite project's support throttle rows and so never run beside each other, and it is in `PERM_CHAIN_ANCHOR`; the reason is given there.
  {
    name: 'support-fallback',
    testDir: './tests/specs/support',
    testMatch: /support-fallback\.spec\.ts/,
    fullyParallel: false,
    use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    dependencies: ['data-setup-base']
  },

  // support-tickets — LEAF. Support tickets filed, queued, resolved and never leaking an opted-in address: an anonymous voter files from the Voter App's menu and a signed-in contestant from the Help page with the entity in the query; an admin finds both on the Support page, opens their details and resolves them in bulk, each resolve audited without an address; a contestant gets no Support page; every support entry point opens the form; six surfaces pass the axe gate in the light and the dark theme, an opened request on the Support page, the error page's form, and the support form and the feedback form in their default and error states, and the support form's sent state passes it in the light theme; sending feedback keeps the page's address; and with two admins opted in, no address of theirs is in the settings, the form's answer, four pages' HTML, as served and once hydrated, or any `mailto:` link. It files three tickets in the suite's project, each marked, one of them mailed to the two opted-in admins, and sends one marked feedback row. Its hooks make its users under an address prefix of its own (an admin, two admins who opt in for the leak test alone, and a contestant with a candidate of its own), end their opt-ins, delete the marked tickets through the admin RPC and the marked feedback, remove the candidate and the users, and assert that nothing is left, so it has no teardown project. Every visitor starts signed out, hence the empty stored session. Its tests build on each other's tickets in one serial walk, hence `fullyParallel: false`. It follows `support-fallback` in the support chain, whose projects share the suite project's support throttle rows and opt-ins, and it is in `PERM_CHAIN_ANCHOR`; the reason is given there.
  {
    name: 'support-tickets',
    testDir: './tests/specs/support',
    testMatch: /support-tickets\.spec\.ts/,
    fullyParallel: false,
    use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    dependencies: ['data-setup-base', 'support-fallback']
  },

  // support-notify — LEAF. A filed ticket mails each opted-in admin once, and nobody else: through the trigger, `pg_net` and the `support-notify` Edge Function alone, a ticket in the suite's project reaches exactly its two opted-in admins, one message each with that admin alone in `To`, no Cc or Bcc and the ticket's details, an admin who is not opted in or lost their grant gets nothing, a verified reporter's address is the Reply-To, a second delivery attempt sends nothing, and a ticket in a project with no recipient stays open with nothing sent. API-only. It files two marked tickets in the suite's project and one in a second project of its own, and its hooks make its users under an address prefix of its own, end their opt-ins, delete the marked tickets through the admin RPC and the second project through the service role, remove the users and assert that nothing is left, so it has no teardown project. No browser session is used, hence the empty stored session. Its tests build on each other's tickets in one serial walk, hence `fullyParallel: false`. It is last in the support chain, after `support-tickets`, whose projects share the suite project's support throttle rows and opt-ins, and it is in `PERM_CHAIN_ANCHOR`; the reason is given there.
  {
    name: 'support-notify',
    testDir: './tests/specs/support',
    testMatch: /support-notify\.spec\.ts/,
    fullyParallel: false,
    use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    dependencies: ['data-setup-base', 'support-tickets']
  },

  // voter-locale-prefix — LEAF. The locale routing the hooks decide: the default locale at unprefixed addresses, every other offered locale under its prefix, and a request for the default locale's prefix landing on the unprefixed address through a 307. Reads the base dataset read-only as an anonymous visitor (no teardown of its own). Its expected locales come from the built `@openvaa/app-shared` settings, so the same spec also runs against a build whose instance overlay sets another default. `testMatch` is scoped to its one spec; sibling voter-* projects' exact testMatch excludes it.
  {
    name: 'voter-locale-prefix',
    testDir: './tests/specs/voter',
    testMatch: /voter-locale-prefix\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // cold-entry-dataroot — LEAF. Read-only cold/direct-URL entry regression for the dataRoot #version-bridge alias-indirection staleness. Reads the base dataset read-only (no teardown of its own). `testMatch` is scoped to the cold-entry spec; `voter-journey`'s `testMatch` (/voter-journey\.spec\.ts/) excludes this file, so neither project picks up the other's specs.
  //
  // The spec is split across TWO projects on the `@contestant-session` tag. Its voter cases must run UNAUTHENTICATED — that is what makes them a public-route cold entry — while the candidate case cannot reach `/contestant/questions` at all without a stored session. One project cannot be both, and a `test.use({ storageState })` inside the spec would have to spell the session path a third time, which `STORAGE_STATE`'s own declaration comment above rules out. This is the same split, for the same reason, that the a11y family already makes between `a11y-smoke` and `contestant-a11y-scan`. `grep`/`grepInvert` are complementary over the one tag, so every test in the file belongs to exactly one project and none can be silently orphaned.
  {
    name: 'cold-entry-dataroot',
    testDir: './tests/specs/voter',
    testMatch: /cold-entry-dataroot\.spec\.ts/,
    grepInvert: /@contestant-session/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },
  {
    name: 'cold-entry-dataroot-contestant',
    testDir: './tests/specs/voter',
    testMatch: /cold-entry-dataroot\.spec\.ts/,
    grep: /@contestant-session/,
    use: { ...devices['Desktop Chrome'], storageState: STORAGE_STATE },
    dependencies: ['data-setup-base', 'auth-setup']
  },

  // voter-dark-mode — LEAF. Read-only dark-scheme regression on the base dataset. Theme is driven via emulateMedia (prefers-color-scheme) — there is NO toggle and NO localStorage write (the app's theme follows the prefers-color-scheme media query in CSS and in <picture>). `testMatch` is scoped to the dark-mode spec; sibling voter-* projects' exact testMatch excludes it.
  {
    name: 'voter-dark-mode',
    testDir: './tests/specs/voter',
    testMatch: /voter-dark-mode\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // voter-commands — LEAF. The walk from the front page to the results through the Voter App's Commands alone, with no click. Reads the base dataset only.
  {
    name: 'voter-commands',
    testDir: './tests/specs/voter',
    testMatch: /voter-commands\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // voter-short-ids — LEAF. The short ids of the Voter App's addresses: written by its links, read on arrival. Reads the base dataset only.
  {
    name: 'voter-short-ids',
    testDir: './tests/specs/voter',
    testMatch: /voter-short-ids\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // voter-journey-mobile — LEAF. The viewport-agnostic 'max' voter walk under a mobile descriptor. The descriptor lives here at project scope (explicit 390×844 isMobile/hasTouch, matching visual-regression — NOT devices['Pixel 5']); the walk itself is unchanged.
  // Read-only on the base dataset.
  {
    name: 'voter-journey-mobile',
    testDir: './tests/specs/voter',
    testMatch: /voter-journey-mobile\.spec\.ts/,
    use: {
      ...devices['Desktop Chrome'],
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true
    },
    fullyParallel: false,
    dependencies: ['data-setup-base']
  },

  // voter-alliance — LEAF. Read-only alliance results-surface DEPTH on the base dataset (Alliance A card, clickable member-org subcards, member-orgs drawer, ['info','children'] tab control). Consumes the shared 'max' voter walk (answeredVoterPage) under a Desktop descriptor; assert-only (no own setup/teardown — Alliance A + members already in e2e/base). `testMatch` is scoped to this spec; sibling voter-* projects' exact testMatch excludes it.
  {
    name: 'voter-alliance',
    testDir: './tests/specs/voter',
    testMatch: /voter-alliance\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // voter-nominations — LEAF. Read-only render check for the UNSCOPED all-nominations route (dedicated spec, NOT a journey step). assert-only (showAllNominations already true in e2e/base — no own setup/teardown). `testMatch` is scoped to this spec; sibling voter-* projects' exact testMatch excludes it.
  {
    name: 'voter-nominations',
    testDir: './tests/specs/voter',
    testMatch: /voter-nominations\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // voter-results-redraw — LEAF. Read-only navigation-BEHAVIOUR regression on the base dataset: scroll position survives entity open / close / entity-tab switch measured from a scrolled start, overlay navigations run no document View Transition at all, any transition running under an open modal dialog carries no named groups, and the subtrees that must not remount are proven by DOM node identity. assert-only — it opens and closes the results drawer and switches tabs, and mutates no seed, no app_settings and no product file (no own setup/teardown). `testMatch` is scoped to this spec alone (`voter-results-redraw.spec.ts`); sibling voter-* projects' exact testMatch excludes it.
  //
  // The block is not optional bookkeeping: see the ORPHAN-PROBE GUARD docblock at the top of this file. A spec file with no project matches no project and runs from NO command while still sitting in `specs/` looking like coverage — which is exactly what happened to four probe files. No `SOFT_ASSERTION_BUDGETS` entry either: this spec is hard-assertions-only by its own rigidity contract.
  {
    name: 'voter-results-redraw',
    testDir: './tests/specs/voter',
    testMatch: /voter-results-redraw\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // voter-portrait-cache — LEAF. The results page's portraits are renditions from Storage's render endpoint with a one-year lifetime, and a second load takes them from the browser cache. Read-only on the base dataset (no own setup/teardown). Chromium only, because it reads the network log and the cache flags through a CDP session; no route may be installed in its context, since a routed request bypasses the HTTP cache. It is in `PERM_CHAIN_ANCHOR`; the reason is given there. `testMatch` is scoped to this spec alone; sibling voter-* projects' exact testMatch excludes it.
  {
    name: 'voter-portrait-cache',
    testDir: './tests/specs/voter',
    testMatch: /voter-portrait-cache\.spec\.ts/,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-base']
  },

  // === _probes (fixtures-first isolation probes) — LEAF, no data-setup ===
  //
  // Probe specs live under ./tests/specs/_probes. There are two: `defaultTemplateResults` measures the `default` template, which no gate project seeds, and `coldStartBurst` measures the first-load latency of the entry routes on a freshly cleaned dev server under concurrent requests. A probe is DELIBERATELY OUTSIDE the gate suite: it runs ONE-AT-A-TIME, seeded as its header says (out of band, or by the probe itself), as a single-file run (`npx playwright test <probe> --project=_probes`). There is intentionally NO data-setup dependency: the isolation contract lives in the RUN discipline, not in a setup project.
  //
  // Because they need out-of-band per-probe seeding, these probes are EXCLUDED from the default green-suite / CI gate: the root `test:e2e` script runs `--grep-invert @probe`. Run them via `yarn test:e2e:probes <probe-file>` (one at a time, after the seed each probe's header names). Every probe test is tagged `@probe` for this filter.
  //
  // `testMatch` lists the probe files EXPLICITLY, and every `*.probe.spec.ts` in this directory must appear in it. That is the invariant: a probe file not named here matches NO project and is reachable from NO command.
  //
  // The ORPHAN-PROBE GUARD at the top of this file enforces it at config load.
  {
    name: '_probes',
    testDir: './tests/specs/_probes',
    testMatch: PROBE_TEST_MATCH,
    fullyParallel: false,
    use: { ...devices['Desktop Chrome'] }
  },

  // storage-cleanup — LEAF. Proves in COMMITTED state that the storage cleanup triggers actually delete: an old object must stop being served once its row stops referencing it. It owns a dedicated scratch project (`SCRATCH_PROJECT_ID` in the spec), creates and removes only its own rows and objects there, and so cannot touch the E2E project's rows; that is why it has no data-setup dependency and no teardown project. It drives no browser (API-only, hence no `use` block). It POLLS rather than waiting a fixed time, because pg_net sends a trigger's request only after the writing transaction commits, and the worker's delay is not a constant.
  {
    name: 'storage-cleanup',
    testDir: './tests/specs/storage',
    testMatch: /storage-cleanup\.spec\.ts/,
    fullyParallel: false
  },

  // auth-service-contract — LEAF. It talks to the auth service only: the two requests by which an unauthenticated caller could bring a user into existence, each of which the service must refuse, and the admin API to confirm that neither created one; and the service's redirect check, asked whether it would send a sign-in link to the confirm page of a tenant subdomain of `localhost` and to near misses of it. It opens no page, reads no seeded row and stores no session (API-only, hence no `use` block), so it has no data-setup dependency and no teardown project. It stands alone because what it observes is the running service's configuration, which no dataset changes and which the service reads only when the stack starts.
  {
    name: 'auth-service-contract',
    testDir: './tests/specs/auth',
    testMatch: /(public-signup-closed|tenant-redirect-wildcard)\.spec\.ts/
  },

  // invitation-contract — LEAF. The server contract of invitations, observed on the running stack with no screen: what the `account-access` Edge Function answers, the mail it sends, the session a mailed token verifies to, and what `claim_invitations` grants and refuses. It opens no page and stores no session (API-only, hence no `use` block). It writes only on the two rows the base dataset reserves for it and on users it creates, and it removes every invitation and user it created, so it has no teardown project. It depends on `data-setup-base` for those two rows and on nothing else: that dependency set places it in the scheduling phase of the other base leaves, which ends before the first setup that clears the base dataset starts. One serial walk, hence `fullyParallel: false`.
  {
    name: 'invitation-contract',
    testDir: './tests/specs/contestant',
    testMatch: /invitation-contract\.spec\.ts/,
    fullyParallel: false,
    dependencies: ['data-setup-base']
  },

  // candidate-mail — LEAF. A candidate's mail in the candidate's language, observed in the mail catcher: the language a signed-in candidate uses is stored with the account, a mass mail sends each candidate the text of their stored language or of the project's default locale. It creates its own users, unnominated candidates and one project admin under an address prefix of its own and removes everything it created, asserting nothing is left, so it has no teardown project. It depends on `data-setup-base` for the suite's project and its settings, which places it in the scheduling phase of the other base leaves; it is in `PERM_CHAIN_ANCHOR`, so it finishes before the first perm setup REPLACEs the settings row. Its first test signs in from scratch, hence the empty stored session. `testMatch` names the one spec file it shares a `testDir` with others for. One serial walk, hence `fullyParallel: false`.
  {
    name: 'candidate-mail',
    testDir: './tests/specs/contestant',
    testMatch: /candidate-mail\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // contestant-commands — LEAF. The walk from the sign-in screen to the preview through the Contestant App's Commands alone, with no click. It makes its own candidate and editor in the base dataset's project and removes them, so it has no teardown project; it is in `PERM_CHAIN_ANCHOR`, because every perm setup REPLACEs the settings row and the questions it answers.
  {
    name: 'contestant-commands',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-commands\.spec\.ts/,
    use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    dependencies: ['data-setup-base']
  },

  // invitation-landing — LEAF. Where a claimed invitation lands its user in the browser: a mailed sign-in link, opened on the confirm page and confirmed with Continue, through the Contestant App's root to the Admin App's contestant list for a promised project editor, and the Admin App's login for an invited project admin. It creates and removes its own users, under an address prefix of its own, and writes project-scope grants for them only, through the application's own claim: it seeds no invitation on an entity and writes on no row of the dataset, so it has no teardown project and changes nothing a voter reads. Every test signs in from scratch, hence the empty stored session. It depends on `data-setup-base` for the suite's project and its settings, which places it in the scheduling phase of the other base leaves. `testMatch` names the one spec file: the project shares its `testDir` with `contestant-journey` and `invitation-contract`, each of which matches its own file alone. One serial walk, hence `fullyParallel: false`.
  {
    name: 'invitation-landing',
    testDir: './tests/specs/contestant',
    testMatch: /invitation-landing\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // contestant-email-registration — LEAF. An invited candidate with no account, followed to the candidate's home twice, once from the sign-in screen and once from the registration screen's email option: the link asked for, the screen that says an email was sent, the mailed link opened on the confirm page and confirmed with Continue, the set-password view the protected layout shows a user with no password in place of every page, the terms of use, and the home. Beside the two walks: the oracle of the link request and of the sign-in, the link for a user without a password, to the forgot-password page, the count and "Send again", a request repeated inside the count, a reload of the "email sent" screen, what the registration screen does not send, and the login screen's entries and notice. It writes one invitation on the candidate the base dataset reserves for registration tests, the user the mailed link creates and the grant that user's claim writes, every address under a prefix of its own. Its own hooks remove all of it and make the candidate unconfirmed again, before the walk, after it and whether or not it passed, and assert that nothing is left, so it has no teardown project; the candidate has no nomination, so nothing it writes is read by a voter. The user signs in from scratch, hence the empty stored session. It depends on `data-setup-base` for the reserved candidate and for the project's settings, which serve candidates and let them register by email. `testMatch` names the one spec file: the project shares its `testDir` with `contestant-journey` and the two invitation projects, each of which matches its own file alone. Its tests share the reserved candidate and run in order, hence `fullyParallel: false`. It is named in the dependencies of the first perm setup; the reason is given there.
  {
    name: 'contestant-email-registration',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-email-registration\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // contestant-code-registration — LEAF. An organization invited with a registration code, followed from the registration screen to the organization's home: the code checked there, the screen that asks for the address to register it with, the screen that says an email was sent, the mailed link opened on the confirm page and confirmed with Continue, the set-password view, the terms of use, and the home. Then the same screens for a code that is already used — the password sign-in it leads to, and that screen's link for a user without a password, which leads to the forgot-password page with its field empty and sends nothing — and for a code that names nothing. It writes code invitations on the organization the base dataset reserves for registration tests, the users its link requests and mailed links create and the grants their claims write, every address under a prefix of its own. Its own hooks remove all of it and make the organization unconfirmed again, before the first test, after each and whether or not it passed, and assert that nothing is left, so it has no teardown project; the organization has no nomination, so nothing it writes is read by a voter. It shares no row and no address prefix with `contestant-email-registration`, which writes on the reserved candidate, so the two run side by side. Every visitor starts signed out, hence the empty stored session. It depends on `data-setup-base` for the reserved organization and for the project's settings, which serve organizations and let them register with a code. `testMatch` names the one spec file: the project shares its `testDir` with `contestant-journey`, `contestant-email-registration` and the two invitation projects, each of which matches its own file alone. Its journeys run in order in one worker, hence `fullyParallel: false`; its scans are a group of their own, which may run beside them in another worker, and invent their addresses under a prefix of their own. It is named in the dependencies of the first perm setup; the reason is given there.
  {
    name: 'contestant-code-registration',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-code-registration\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // contestant-password-recovery — LEAF. A user who has forgotten their password, followed from the sign-in screen to the home of the candidate they edit: the forgot-password page, the screen that says an email was sent, the mailed recovery link, opened on the confirm page and confirmed with Continue, in a browser context that never asked for it, the password-reset page, and the home; then a sign-in that the old password is refused and the new one admitted. Beside it: the same screen for an address nobody holds, which is mailed nothing; an invited address with no account, which is mailed the sign-in link and asked to choose a password; and the password-reset page opened with no session, which ends on the login screen. It writes users made with a password as the editor of the candidate the base dataset reserves for password-recovery tests, one invitation on that candidate with the user its mailed link creates and the grant that user's claim writes, every address under a prefix of its own. Its own hooks remove all of it and make the candidate unconfirmed again, before the first test, after each and whether or not it passed, and assert that nothing is left, so it has no teardown project; the candidate has no nomination, so nothing it writes is read by a voter. It shares no row and no address prefix with `contestant-email-registration` or `contestant-code-registration`, so the three run side by side. Every visitor starts signed out, hence the empty stored session. It depends on `data-setup-base` for the reserved candidate and for the project's settings, which serve candidates and let them register by email. `testMatch` names the one spec file: the project shares its `testDir` with `contestant-journey`, the two registration projects and the two invitation projects, each of which matches its own file alone. Its journeys run in order in one worker, hence `fullyParallel: false`; its scans are a group of their own, which may run beside them in another worker, and invent their addresses under a prefix of their own. It is named in the dependencies of the first perm setup; the reason is given there.
  {
    name: 'contestant-password-recovery',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-password-recovery\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // admin-account-flows — LEAF. An invited admin followed through the Admin App's own account screens: an admin with no account asks for a sign-in link, opens it, is shown the Admin App's set-password view in place of the Admin home, chooses a password there and reaches the Admin home; a recovery request made for the Admin App, and one made from its login page's "I have not set a password yet", mail a link that lands in the Admin App. It also scans the Admin App's entry screens in the light and the dark theme. It creates and removes its own users, under an address prefix of its own, and writes project-scope invitations and the grants their claims write for them only: it writes on no row of the dataset but one app setting, `access.contestantSecondFactor`, which one journey sets to `optional` and puts back to `off`, and which asks a code only of a contestant account that has a second factor; so it has no teardown project and changes nothing a voter reads. Its own hooks remove what it wrote before the first test, after each and whether or not it passed, and assert that nothing is left. Every visitor starts signed out, hence the empty stored session. It depends on `data-setup-base` for the suite's project and its settings. `testMatch` names the one spec file: the project shares its `testDir` with `admin-access`, which matches its own file alone and runs under the admin's stored session. Its journeys run in order in one worker, hence `fullyParallel: false`; its scans are a group of their own, which may run beside them in another worker, and invent their addresses under a prefix of their own. It is named in the dependencies of the first perm setup; the reason is given there.
  {
    name: 'admin-account-flows',
    testDir: './tests/specs/admin',
    testMatch: /admin-account-flows\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // admin-contestants — LEAF. The Admin App's contestant management: an admin of the project finds, reads and fixes the project's contestants. It reads and writes the five candidates and the organization the base dataset reserves for it, all unconfirmed, with unconfirmed nominations, so nothing it writes is read by a voter; it creates its own users under an address prefix of its own, and an identity-provider account at its placeholder address. Its own hooks remove its users with their grants and invitations, remove every invitation and editor grant on the reserved rows and put the rows' names, images, confirmation and answers back as the dataset seeds them, with every portrait stored under them removed and their nominations' symbols, parents and confirmation restored, before the first test and after the last, and assert that nothing is left, so it has no teardown project. Every visitor starts signed out, hence the empty stored session. It depends on `data-setup-base` for the reserved rows and for the project's settings. `testMatch` names the one spec file: the project shares its `testDir` with `admin-access` and `admin-account-flows`, each of which matches its own file alone. Its tests share the reserved rows and the users the hooks make, and run in order in one worker, hence `fullyParallel: false`. It is in `PERM_CHAIN_ANCHOR`, so it finishes before the first perm setup starts; the reason is given there.
  {
    name: 'admin-contestants',
    testDir: './tests/specs/admin',
    testMatch: /admin-contestants\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // admin-nomination-review — LEAF. The Admin App's Pending tasks queue: an admin of the project resolves the parties contestants asked for or made and the nominations that wait for a confirmation, and the contestant sees and is mailed the outcome. It reads and writes the six candidates and the party the base dataset reserves for it, which stay unconfirmed whenever a test confirms one of their nominations, so nothing it writes is read by a voter; a party it creates is confirmed and its nomination is never confirmed. It creates its own users under an address prefix of its own. Its own hooks put the reserved rows back as the dataset seeds them, delete the parties its tests created with their logos, the reserved party's nominations and the outcome notices before each test, and after the last remove its users and assert that nothing is left, so it has no teardown project. Every visitor starts signed out, hence the empty stored session. It depends on `data-setup-base` for the reserved rows and for the project's settings. `testMatch` names the one spec file: the project shares its `testDir` with the other admin projects, each of which matches its own file alone. Its tests share the users the hooks make and run in order in one worker, hence `fullyParallel: false`. It is in `PERM_CHAIN_ANCHOR`, so it finishes before the first perm setup starts; the reason is given there.
  {
    name: 'admin-nomination-review',
    testDir: './tests/specs/admin',
    testMatch: /admin-nomination-review\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // admin-questions — LEAF. The Admin App's question management: an admin of the project lists, filters, publishes, reorders and deletes the project's questions and categories. It writes only rows its own hooks create under `test-e2e-admin-questions-`, every one in a draft category, so nothing it publishes is read by a voter, and the categories it creates through the page, whose names carry the `[admin-questions]` marker. Its one write on base rows is their display order, which a saved reorder renumbers: its hooks restore the base categories' and questions' `sort_order` after every test and again after the last, and assert every value is back. It creates its admin under an address prefix of its own. Its own hooks remove every owned row and its admin before the first test and after the last, and assert that nothing is left, so it has no teardown project. Every visitor starts signed out, hence the empty stored session. It depends on `data-setup-base` for the base rows and for the project's settings. `testMatch` names the one spec file: the project shares its `testDir` with the other admin projects, each of which matches its own file alone. Its tests share the admin the hooks make and run in order in one worker, hence `fullyParallel: false`. It is in `PERM_CHAIN_ANCHOR`, so it finishes before the first perm setup starts; the reason is given there.
  {
    name: 'admin-questions',
    testDir: './tests/specs/admin',
    testMatch: /admin-questions\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // contestant-entry-scan — LEAF. The accessibility scans of the Contestant App's entry screens that a visitor with no session meets: eighteen states of the login screen, the sign-in screen, the registration screen, the two screens a registration code leads to, the screen that says an email was sent, the forgot-password page, the identity provider's error screen in its three classes and the confirm page a mailed sign-in link opens, each scanned in the light theme and in a browser context created dark through the shared scan core; beside them, one test of the menu such a visitor is offered. They are a spec and a project of their own because `contestant-a11y-scan` runs under a stored session and its declarer refuses the login routes. Its own hooks seed one open and one used code invitation, on the two candidates the base dataset reserves for these scans, through the invitation flow's steps; before the first test and after the last they remove every user under the spec's address prefix with their grants and invitations, and every invitation on both candidates, make both unconfirmed again and assert that nothing is left, so it has no teardown project. The codes are held in memory and written to no file, which is also why the spec has no setup project of its own. Neither candidate has a nomination, so nothing it writes is read by a voter. It shares no row and no address prefix with the registration and recovery projects, so they run side by side. Every visitor starts signed out, hence the empty stored session. It depends on `data-setup-base` for the two candidates and for the project's settings, which serve candidates and let them register by email or with a code. `testMatch` names the one spec file: the project shares its `testDir` with the other projects of the directory, each of which matches its own file alone. Its tests run in order in one worker, so that the hooks seed once, hence `fullyParallel: false`. It is named in the dependencies of the first perm setup; the reason is given there.
  {
    name: 'contestant-entry-scan',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-entry-scan\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-base']
  },

  // data-setup-passwordless-session — the stored session of a user whose account has no password, at `PASSWORDLESS_STORAGE_STATE` (declared in `tests/utils/testCredentials.ts`). The account is made through the application's own pipeline and never with a password: a project-scope invitation is seeded for the address, a sign-in link is asked for through the `account-access` function, the invitation is withdrawn and the mailed link is opened as received, so the account holds no grant and the session meets the Contestant App's set-password view at every protected URL. The promise names no entity, so no dataset row is written on. Two projects read the session, `contestant-a11y-scan` and `contestant-entry-phone`, and both treat it as read-only: no reader saves a password under it or signs it out. It depends on `data-setup-base` for the project and its settings row, which keep the Contestant App on, and `data-teardown-passwordless-session` removes the user and the invitation once both readers are done.
  {
    name: 'data-setup-passwordless-session',
    testMatch: /passwordless-session\.setup\.ts/,
    teardown: 'data-teardown-passwordless-session',
    dependencies: ['data-setup-base']
  },
  {
    name: 'data-teardown-passwordless-session',
    testMatch: /passwordless-session\.teardown\.ts/,
    // reason: the teardown performs no runTeardownAsserted accounting, so there is nothing for a retry to mask; set to 0 for consistency with every other data-teardown-* project.
    retries: 0
  },

  // contestant-terms-gate-phone — LEAF. The terms-of-use view at two phone widths: the document does not overflow sideways, the view's checkbox lies wholly inside the viewport, it can be ticked, and ticking it enables Continue. It reads the stored session of the user who has not accepted the terms of use and never accepts for them: that file is also what the axe scans of the same view load, so the spec presses nothing but the checkbox, signs nobody out and writes nothing, and it has no teardown project. The phone descriptor is set in the spec, one `describe` per width, because there are two widths and a project carries one viewport. `testMatch` names the one spec file: the project shares its `testDir` with `contestant-journey`, `contestant-entity-selection` and the two invitation projects, each of which matches its own file alone. It is named in the dependencies of the first perm setup; the reason is given there.
  {
    name: 'contestant-terms-gate-phone',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-terms-gate-phone\.spec\.ts/,
    use: { ...devices['Desktop Chrome'], storageState: TERMS_PENDING_STORAGE_STATE },
    dependencies: ['data-setup-base', 'auth-setup']
  },

  // contestant-entry-phone — LEAF. The screens of the entry flow at phone widths, asserted to be no wider than the viewport and to clip no text. In English at 320 and 390 pixels: the login screen, the sign-in screen, the registration screen with the email and with the code option open, the two screens a registration code leads to, the "email sent" screen with the longest address, the forgot-password page, the identity provider's error screen in its no-retry class, the set-password view, alone and with the error of a password that fails the rules, the password-reset page and the base candidate's profile, also with a question's translations shown; in English at 320 pixels, the base candidate's questions overview, the page of the question with the longest text and the preview; and every one of those at 320 pixels again in Finnish and in Swedish, where the seed's question texts fall back to English. Two checks of the layout those screens share with the Admin App's login page: at 390 pixels, the email and password labels of the sign-in screen and of the Admin App's login page each on one line, the password label replaced in the page by the multi-word French one, and at 320 pixels the illustration the header paints on the Admin App's login page clear of the header's logo. It runs after `contestant-entry-scan` because it uses that spec's two reserved candidates and its address prefix: that spec's last hook removes everything under them, and this one's own hooks then seed one open and one used code on them, each checked four times, and remove everything again, so the two never hold the rows at once. The set-password view is read under the stored session of `data-setup-passwordless-session` and the other signed-in screens under the base candidate's session of `auth-setup`; no password or answer is saved. A page served in Finnish or Swedish stores that language for its user, so the spec reads both users' stored language first, writes it back after each Finnish and Swedish group and at its end, and asserts that neither is left Finnish or Swedish. The phone descriptor is set in the spec, one `describe` per width, language and session, because a project carries one viewport. Its tests run in order in one worker, so that the hooks seed once, hence `fullyParallel: false`. It is named in the dependencies of the first perm setup; the reason is given there.
  {
    name: 'contestant-entry-phone',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-entry-phone\.spec\.ts/,
    fullyParallel: false,
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['contestant-entry-scan', 'data-setup-passwordless-session', 'auth-setup']
  },

  // The perm serial chain: see `PERM_CHAIN`.
  ...PERM_CHAIN_PROJECTS,

  // === contestant-journey chain ===
  //
  // contestant-journey setup does not re-seed (see tests/tests/setup/contestant/contestant-journey.setup.ts): it consumes the base data already seeded by `data-setup-base` and runs as a PARALLEL LEAF alongside voter-journey, so neither cascade-skips the other on spec failure. Their teardowns are independent: base.teardown owns the 'test-' row prefix; contestant-journey.teardown owns only the auth.users rows created by the spec's registration step.
  //
  // The setup still guarantees that no auth user holds an address under UNREGISTERED_CANDIDATE_ADDRESS_PREFIX, this run's or an interrupted earlier run's, via idempotent `removeRunScopedIdentity`, so the registration-via-email step lands deterministically.
  //
  // Spec project sets `storageState: { cookies: [], origins: [] }` to start UNAUTHENTICATED — required for the registration-via-email flow.
  {
    name: 'data-setup-contestant-journey',
    testMatch: /contestant-journey\.setup\.ts/,
    teardown: 'data-teardown-contestant-journey',
    dependencies: ['data-setup-base']
  },
  {
    name: 'data-teardown-contestant-journey',
    testMatch: /contestant-journey\.teardown\.ts/,
    // reason: contestant-journey.teardown.ts performs no prefix delete (it only calls unregisterUser), so there is no runTeardownAsserted accounting to mask here. Set to 0 anyway for consistency with every other data-teardown-* project, so a future edit that adds a delete + runTeardownAsserted call to this file inherits the non-retrying posture by default rather than needing a new opt-in.
    retries: 0
  },
  {
    name: 'contestant-journey',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-journey\.spec\.ts/,
    fullyParallel: false, // single-test serial journey
    use: {
      ...devices['Desktop Chrome'],
      storageState: { cookies: [], origins: [] }
    },
    dependencies: ['data-setup-contestant-journey']
  },

  // === contestant-entity-selection chain ===
  //
  // The entity-selection setup does not seed (see tests/tests/setup/contestant/entity-selection.setup.ts): it consumes the base data already seeded by `data-setup-base`, registers three users on three unconfirmed rows of it that no other identity edits, and stores two sessions. One edits two candidates and an organization (`MULTI_ENTITY_STORAGE_STATE`); the other has nothing to edit (`NO_ENTITY_STORAGE_STATE`). Its teardown owns only those three auth users; base.teardown owns the 'test-' row prefix.
  //
  // Both stored sessions are READ-ONLY for the run: no spec signs either out. The one spec case that signs out signs a third user in through the login form first.
  //
  // The spec project also depends on `auth-setup`, because one of its cases reads the base candidate's stored session to show that a user with a single entity never sees the selection screen. Its `testMatch` names the one spec file: the project shares its `testDir` with `contestant-journey` and the bank-auth projects, each of which matches its own file alone.
  //
  // The spec saves an answer of one of its own candidates and of nothing else. That row is unconfirmed, so no voter query reads it.
  {
    name: 'data-setup-entity-selection',
    testMatch: /entity-selection\.setup\.ts/,
    teardown: 'data-teardown-entity-selection',
    dependencies: ['data-setup-base']
  },
  {
    name: 'data-teardown-entity-selection',
    testMatch: /entity-selection\.teardown\.ts/,
    // reason: entity-selection.teardown.ts performs no prefix delete (it only calls unregisterUser), so there is no runTeardownAsserted accounting to mask here. Set to 0 anyway for consistency with every other data-teardown-* project, so a future edit that adds a delete + runTeardownAsserted call to this file inherits the non-retrying posture by default rather than needing a new opt-in.
    retries: 0
  },
  {
    name: 'contestant-entity-selection',
    testDir: './tests/specs/contestant',
    testMatch: /contestant-entity-selection\.spec\.ts/,
    fullyParallel: false, // the cases share one user's rows and one stored session
    use: { ...devices['Desktop Chrome'], storageState: MULTI_ENTITY_STORAGE_STATE },
    dependencies: ['data-setup-entity-selection', 'auth-setup']
  },

  // perm-analytics-tracking. The dataset turns analytics.trackEvents on in the shared app_settings row, so the specs of the `voter-prefs-tracking` project, which read usage events in the default consent mode, must not run while another project writes that row; they are hosted HERE, after the perm serial chain's last spec, rather than as base leaves. The setup mints no storage state: the terms-tracking spec registers its two users and stores their sessions itself, and the teardown unregisters them.
  {
    name: 'data-setup-perm-analytics-tracking',
    testMatch: /perm-analytics-tracking\.setup\.ts/,
    teardown: 'data-teardown-perm-analytics-tracking',
    dependencies: [PERM_CHAIN_TAIL]
  },
  {
    name: 'data-teardown-perm-analytics-tracking',
    testMatch: /perm-analytics-tracking\.teardown\.ts/,
    // reason: as for every `datasetPair` teardown.
    retries: 0
  },
  // voter-prefs-tracking — the default consent mode's analytics specs on the tracking dataset: the tracking spec (`voter-prefs-tracking.spec.ts`: the voter app's usage events and the stored preferences) and the privacy journey (`analytics-privacy.spec.ts`: requests and device state across the voter, Contestant and Admin apps, the pageviews of all three, the sends made as a page is left, and that the interface does not wait for the relay), the Global Privacy Control spec (`analytics-gpc.spec.ts`: no prompt, no send and nothing stored under the signal, with a control without it), and the Contestant App's terms-tracking spec (`contestant/contestant-terms-tracking.spec.ts`: the opt-out box of the terms-of-use view, its accessibility, the choice an acceptance stores and what is sent after it, and the consent control of the Contestant privacy page). The name is kept, because other projects depend on it by name. `testDir` is the specs root, because the files live in two directories, and `testMatch` names each file with its directory. The files run one test at a time each (`fullyParallel: false`). The settings row is only read; the terms-tracking spec writes nothing but its own two auth users, their grants and terms-of-use acceptances on the dataset's two member candidates, which no other file of the project reads.
  {
    name: 'voter-prefs-tracking',
    testDir: './tests/specs',
    testMatch:
      /[\\/](voter[\\/](voter-prefs-tracking|analytics-privacy|analytics-gpc)|contestant[\\/]contestant-terms-tracking)\.spec\.ts$/,
    fullyParallel: false,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['data-setup-perm-analytics-tracking']
  },
  // voter-research-hooks — test conditions, the research tracking id and the results preview's events, on the same dataset. A project of its own, because its spec writes the settings row that the specs of `voter-prefs-tracking` read; it therefore waits for them and runs in one worker. It is the last project of the serial chain: the identity-provider and Admin App setups, which replace the row, wait for it.
  {
    name: 'voter-research-hooks',
    testDir: './tests/specs/voter',
    testMatch: /voter-research-hooks\.spec\.ts$/,
    fullyParallel: false,
    workers: 1,
    use: { ...devices['Desktop Chrome'] },
    dependencies: ['voter-prefs-tracking']
  },

  // =========================================================================
  // ADMIN APP.
  //
  // WHY IT JOINS THE TAIL OF THE PERM SERIAL CHAIN. `data-setup-admin-auth` takes the SAME dependency edge `data-setup-identity-provider` takes — `['voter-research-hooks']`, the chain's last project — for the same reason: the `app_settings` row is a singleton that several projects replace, and only the serial chain keeps two of them from overlapping, so a fast isolated gate standing alone would not be safe. The concrete hazard for THIS spec is `perm-access-disable`, which re-seeds the singleton per sub-test through `access.underMaintenance: true` — under which `routes/admin/+layout.svelte` renders `MaintenancePage` instead of the admin shell and every assertion below would be about a maintenance page. The accepted cost is that an isolated `--project=admin-access` run pulls the whole chain and takes full-suite time rather than seconds. The measurement behind this is in the planning record (see phase 158).
  //
  // THE EXPLICIT `testMatch` IS NOT BOOKKEEPING — it is the same invariant spelled out on `a11y-smoke` above. `admin-access` declares `testDir: './tests/specs/admin'` and would otherwise collect any sibling spec added to that directory later and run it under the ADMIN storageState; and, symmetrically, a project without the stored session would run the admin spec unauthenticated, every admin route would redirect to the login form, and the run would report a confident clean nothing about a login page. That is the one direction in which this wiring can be silently wrong AND green.
  // =========================================================================
  {
    name: 'data-setup-admin-auth',
    testMatch: /admin-auth\.setup\.ts/,
    teardown: 'data-teardown-admin-access',
    dependencies: ['voter-research-hooks']
  },
  {
    name: 'data-teardown-admin-access',
    testMatch: /admin-access\.teardown\.ts/,
    // reason: mirrors the sibling data-teardown projects — a retry of a state-mutating teardown always observes an already-cleared state and passes, which would mask a partial removal.
    retries: 0
  },
  {
    name: 'admin-access',
    testDir: './tests/specs/admin',
    testMatch: /admin-access\.spec\.ts/,
    fullyParallel: false,
    use: { ...devices['Desktop Chrome'], storageState: ADMIN_STORAGE_STATE },
    dependencies: ['data-setup-admin-auth']
  }
];

/**
 * The projects queued ahead of every other project, longest first.
 *
 * Playwright runs each scheduling phase's test groups in the order of the config's projects, and a worker takes the first queued group it can run. A project that runs each spec file in one worker therefore finishes its phase last when it is queued last. The names here are such projects, ordered by measured run time. Projects of different phases can share one list, because the reorder changes only the relative order of projects within a phase; dependencies and phase membership are untouched.
 */
const LONG_SERIAL_FIRST: ReadonlyArray<string> = [
  'admin-contestants',
  'admin-nomination-review',
  'admin-account-flows',
  'contestant-entry-scan',
  'voter-journey',
  'contestant-email-registration',
  'contestant-password-recovery',
  'contestant-entity-selection',
  'contestant-entry-phone',
  'contestant-journey',
  'admin-access'
];

const unknownLongSerialFirst = LONG_SERIAL_FIRST.filter(
  (name, index) => !BASE_PROJECTS.some((p) => p.name === name) || LONG_SERIAL_FIRST.indexOf(name) !== index
);
if (unknownLongSerialFirst.length > 0) {
  throw new Error(
    `LONG_SERIAL_FIRST names ${unknownLongSerialFirst.join(', ')}, which is not a declared project or is listed twice. ` +
      'Correct the name or drop the duplicate.'
  );
}

/** `BASE_PROJECTS` with the `LONG_SERIAL_FIRST` projects moved to the front; every other project keeps its relative order. */
const QUEUED_PROJECTS: Array<Project> = [
  ...LONG_SERIAL_FIRST.flatMap((name) => BASE_PROJECTS.filter((p) => p.name === name)),
  ...BASE_PROJECTS.filter((p) => !LONG_SERIAL_FIRST.includes(p.name ?? ''))
];
if (QUEUED_PROJECTS.length !== BASE_PROJECTS.length) {
  throw new Error(
    `QUEUED_PROJECTS holds ${QUEUED_PROJECTS.length} projects and BASE_PROJECTS ${BASE_PROJECTS.length}; ` +
      'the queue order must reorder the projects, never add or drop one.'
  );
}

/**
 * Leaves of `BASE_PROJECTS` that the terminal closed-project node deliberately does NOT wait for, each with its written reason.
 *
 * `_probes` is excluded from every gate run (`test:e2e` and the no-`--project` wrapper run pass `--grep-invert @probe`) and needs out-of-band per-probe seeding. A `--project perm-closed-project` run applies no grep, so depending on it would pull every probe into that run's dependency closure unseeded, where each would fail. It also never runs concurrently with a gate run, so there is nothing to order.
 */
const CLOSED_PROJECT_EXCLUDED_LEAVES: Record<string, string> = {
  _probes: 'excluded from every gate run and seeded out of band; never concurrent with the closed node'
};

/**
 * The terminal closed-project node's dependency list: every leaf of `BASE_PROJECTS`, DERIVED here rather than typed by hand.
 *
 * A leaf is a project that no other project names in `dependencies` and that is not some project's `teardown`. Conditional projects (`PLAYWRIGHT_NO_PERF`, `PLAYWRIGHT_NO_A11Y`, `PLAYWRIGHT_VISUAL`, `PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS`) are in `BASE_PROJECTS` only when their env gate declared them, so the derived list never names an undeclared project, which Playwright rejects at config load.
 */
const closedProjectTeardownNames = new Set(BASE_PROJECTS.map((p) => p.teardown).filter((n): n is string => !!n));
const closedProjectDependedOnNames = new Set(BASE_PROJECTS.flatMap((p) => p.dependencies ?? []));
const baseLeafNames = BASE_PROJECTS.map((p) => p.name).filter(
  (n): n is string => !!n && !closedProjectTeardownNames.has(n) && !closedProjectDependedOnNames.has(n)
);
const CLOSED_PROJECT_DEPENDENCIES = baseLeafNames.filter((n) => !(n in CLOSED_PROJECT_EXCLUDED_LEAVES));

/**
 * TERMINAL-NODE ORDERING GUARD.
 *
 * Closing the one project the dev server serves blanks every voter spec that reads it, so the closed-project node must start only after every other spec has finished. The dependency list above is derived, which keeps a leaf added later ordered before the node automatically; this guard catches the two ways the derivation itself could go wrong. An empty list would schedule the node FIRST, concurrently with everything. A list without `admin-access` means the derivation has lost the perm chain's tail (the admin stored session this node's preview test reads also depends on it). An exclusion naming something that is not a leaf is a stale disposition that would silently stop meaning anything.
 */
if (CLOSED_PROJECT_DEPENDENCIES.length === 0 || !CLOSED_PROJECT_DEPENDENCIES.includes('admin-access')) {
  throw new Error(
    'Terminal closed-project node: the derived leaf dependency list is ' +
      `[${CLOSED_PROJECT_DEPENDENCIES.join(', ')}], which is empty or lacks 'admin-access'. The node closes ` +
      'the served E2E project and must run after every other leaf; fix the derivation in ' +
      'this file rather than hand-typing the list.'
  );
}
const staleClosedProjectExclusions = Object.keys(CLOSED_PROJECT_EXCLUDED_LEAVES).filter(
  (n) => !baseLeafNames.includes(n) && BASE_PROJECTS.some((p) => p.name === n)
);
if (staleClosedProjectExclusions.length > 0) {
  throw new Error(
    `Terminal closed-project node: CLOSED_PROJECT_EXCLUDED_LEAVES names ${staleClosedProjectExclusions.join(', ')}, ` +
      'which is not a leaf. Drop the exclusion or restate its reason.'
  );
}

// perm-closed-project — TERMINAL NODE.
//
// It seeds `perm-closed-project`, whose `openForVoters: false` closes the E2E project, and then drives the application as anon, as a candidate and as an admin grant holder. Closing the one project the dev server serves blanks every concurrent voter spec, which is far more destructive than the `app_settings` singleton the perm chain serializes, so the node runs after EVERY leaf of the suite: its setup's dependencies are `CLOSED_PROJECT_DEPENDENCIES`, derived above rather than listed.
//
// The project is reopened in three layers: the spec's `afterAll`, this node's teardown (`ensureProject()`), and the next run's global setup (`ensureProject()` again), so a crashed run cannot leave the next one closed.
// `perm-project-limits.spec.ts`, a suspended project and one on a plan, runs after it on the same dataset. Both files close and open the project, so they run one at a time.
const CLOSED_PROJECT_TRIO = dataTriad({
  name: 'perm-closed-project',
  specMatch: /[\\/](perm-closed-project|perm-project-limits)\.spec\.ts$/,
  workers: 1,
  after: CLOSED_PROJECT_DEPENDENCIES
});

// perm-locale-subset — AFTER THE TERMINAL NODE.
//
// It changes the E2E project's offered locales and its default, which switches every unprefixed page the dev server serves into another language, so it runs after the closed-project spec, which itself runs after every leaf: nothing else is running while the project is served in Finnish.
//
// Not a triad: the spec seeds its own dataset, registers its own users and sets the subset in `beforeAll`, so a `--project perm-locale-subset --no-deps` run (iteration only, never evidence) needs no other project. The project is restored to `locales = NULL, default_locale = 'en'` in two layers: the spec's `afterAll`, and the next run's global setup.
const LOCALE_SUBSET_PROJECT: Project = {
  name: 'perm-locale-subset',
  testDir: './tests/specs/perm',
  testMatch: fileMatch('perm-locale-subset.spec.ts'),
  fullyParallel: false,
  dependencies: ['perm-closed-project'],
  use: { ...devices['Desktop Chrome'] }
};

// admin-project-setup, then admin-setup-wizard — LAST.
//
// The first empties the E2E project and sets it up again through the Admin App alone, so no other spec may need a row of the project after it starts. It seeds nothing and depends on no row, so a `--project admin-project-setup --no-deps` run (iteration only, never evidence of the whole suite) needs no other project.
const PROJECT_SETUP_PROJECT: Project = {
  name: 'admin-project-setup',
  testDir: './tests/specs/admin',
  testMatch: fileMatch('admin-project-setup.spec.ts'),
  fullyParallel: false,
  dependencies: ['perm-locale-subset'],
  use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } }
};

// It empties the E2E project too, answers the setup wizard and moves the project through its workbook. `--no-deps` runs it alone in the same way.
const SETUP_WIZARD_PROJECT: Project = {
  name: 'admin-setup-wizard',
  testDir: './tests/specs/admin',
  testMatch: fileMatch('admin-setup-wizard.spec.ts'),
  fullyParallel: false,
  dependencies: ['admin-project-setup'],
  use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } }
};

/**
 * The `--project` values of the runner's command line, in both the `--project a b` and the `--project=a` forms.
 */
function projectArguments(argv: ReadonlyArray<string>): Array<string> {
  const values: Array<string> = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--project=')) {
      values.push(arg.slice('--project='.length));
    } else if (arg === '--project') {
      while (i + 1 < argv.length && !argv[i + 1].startsWith('-')) values.push(argv[++i]);
    }
  }
  return values;
}

/**
 * Stop the run, before any spec and by name, when an opt-in variable is set and the command line does not name exactly one project, a wildcard not counting as a name. In the runner only: Playwright loads this file again in every worker process, whose command line is not the runner's, and a worker has `TEST_WORKER_INDEX` set.
 *
 * @param variable - The opt-in variable.
 * @param advice - Why its projects run alone, and how to run one.
 */
function requireSingleProject(variable: string, advice: string): void {
  if (!process.env[variable] || process.env.TEST_WORKER_INDEX !== undefined) return;
  const projects = projectArguments(process.argv);
  if (projects.length === 1 && !projects[0].includes('*')) return;
  throw new Error(
    `${variable} is set, but the command line does not name exactly one project ` +
      `(--project: [${projects.join(', ')}]). ${advice} Unset the variable for a full-suite run.`
  );
}

/**
 * STANDALONE-ANALYTICS GUARD.
 *
 * The standalone analytics projects below seed a template whose setup REPLACES the `app_settings` singleton, outside the perm serial chain that otherwise keeps every such replace from overlapping another spec. They are safe only when nothing else runs: a single-project run. So when `PLAYWRIGHT_ANALYTICS_STANDALONE` is set, the command line must name its projects, and none of them by a wildcard; otherwise the run stops here, before any spec, by name.
 *
 * Playwright loads this file again in every worker process, whose command line is not the runner's, so the guard applies in the runner only: a worker has `TEST_WORKER_INDEX` set.
 */
if (process.env.PLAYWRIGHT_ANALYTICS_STANDALONE && process.env.TEST_WORKER_INDEX === undefined) {
  const projects = projectArguments(process.argv);
  if (projects.length === 0 || projects.some((name) => name.includes('*'))) {
    throw new Error(
      'PLAYWRIGHT_ANALYTICS_STANDALONE is set, but the command line does not name its projects ' +
        `(--project: [${projects.join(', ')}]). The standalone analytics projects replace the app_settings ` +
        'row outside the perm serial chain and may run only as a single-project run, e.g. ' +
        '`--project analytics-default-standalone`. Unset the variable for a full-suite run.'
    );
  }
}

/** The variables that put the wrapper's run into a mode of its own, which the default run's projects do not expect. */
const MODE_VARIABLES = [
  'PLAYWRIGHT_EDGE_HOST_MODE',
  'PLAYWRIGHT_DOWNSTREAM_FIXTURE',
  'PLAYWRIGHT_FRONTEND_HOST_MODE'
] as const;

/** A downstream repository's own specs, in its overlay directory. Upstream never adds this directory. */
const DOWNSTREAM_SPECS_DIR = path.join(TESTS_DIR, '../../instance/e2e');

/**
 * The opt-in projects that need a mode, each with the exact list of mode variables it needs. A project is collected, and may be named, only when the variables set are its own list.
 */
const OPT_IN_PROJECT_MODES: Record<string, ReadonlyArray<(typeof MODE_VARIABLES)[number]>> = {
  'edge-host-mode': ['PLAYWRIGHT_EDGE_HOST_MODE'],
  'downstream-fixture': ['PLAYWRIGHT_DOWNSTREAM_FIXTURE'],
  'central-bank-id': ['PLAYWRIGHT_FRONTEND_HOST_MODE'],
  'central-recovery': ['PLAYWRIGHT_EDGE_HOST_MODE', 'PLAYWRIGHT_FRONTEND_HOST_MODE'],
  'admin-across-hosts': ['PLAYWRIGHT_EDGE_HOST_MODE', 'PLAYWRIGHT_FRONTEND_HOST_MODE'],
  'two-project-isolation': ['PLAYWRIGHT_EDGE_HOST_MODE', 'PLAYWRIGHT_FRONTEND_HOST_MODE'],
  ...(fs.existsSync(DOWNSTREAM_SPECS_DIR)
    ? { 'downstream-e2e': ['PLAYWRIGHT_EDGE_HOST_MODE', 'PLAYWRIGHT_FRONTEND_HOST_MODE'] as const }
    : {})
};

const MODES_SET = MODE_VARIABLES.filter((variable) => process.env[variable]);

/**
 * Whether a project is an opt-in one whose list of mode variables equals the variables set.
 */
function needsModesSet(name: string): boolean {
  const needed = OPT_IN_PROJECT_MODES[name];
  return needed?.length === MODES_SET.length && MODES_SET.every((variable) => needed.includes(variable));
}

/**
 * OPT-IN MODE GUARD.
 *
 * Each mode variable makes the wrapper serve something no project of the default run expects: the Edge Functions in host mode, where they refuse the project every other spec drives; the in-repository downstream fixture as the app's overlay; or the frontend in host mode on `*.localhost`. So when one is set, the command line must name its projects, and each must need exactly the variables set; otherwise the run stops here, before any spec, by name. In the runner only, as for the guard above.
 */
if (MODES_SET.length > 0 && process.env.TEST_WORKER_INDEX === undefined) {
  const projects = projectArguments(process.argv);
  const refusals = projects
    .filter((name) => !needsModesSet(name))
    .map((name) => `\`${name}\` needs ${OPT_IN_PROJECT_MODES[name]?.join(' and ') ?? 'none of the mode variables'}`);
  if (projects.length === 0) refusals.push('the command line names no --project');
  if (refusals.length > 0) {
    const allowed = Object.keys(OPT_IN_PROJECT_MODES).filter(needsModesSet);
    throw new Error(
      `${MODES_SET.join(' and ')} set, but ${refusals.join('; ')}. ` +
        (allowed.length > 0
          ? `With exactly these variables only these projects may run, named with --project: ${allowed.join(', ')}. `
          : 'No project needs exactly these variables. ') +
        'Unset the variables for any other run.'
    );
  }
}

// edge-host-mode — OPT-IN (PLAYWRIGHT_EDGE_HOST_MODE). API-only, no dependency, no stored session. It needs the Edge Functions in host mode, which the wrapper serves only under the same variable and which no project of the default run expects. Its first test checks the mode by the functions' own answers and fails by name without it.
const EDGE_HOST_MODE_PROJECT: Project = {
  name: 'edge-host-mode',
  testDir: './tests/specs/ops',
  testMatch: /edge-host-mode\.spec\.ts$/,
  fullyParallel: false
};

// downstream-fixture — OPT-IN (PLAYWRIGHT_DOWNSTREAM_FIXTURE). A canonical project the default run never collects, since the overlay it needs is served only under the same variable; it has a row in the tests README's Opt-in table. It drives the downstream fixture's Admin page as an admin of its own, so it depends on `data-setup-base` alone and starts with an empty stored session. Its first test fails by name when the served app does not carry the fixture.
const DOWNSTREAM_FIXTURE_PROJECT: Project = {
  name: 'downstream-fixture',
  testDir: './tests/specs/admin',
  testMatch: /downstream-fixture\.spec\.ts$/,
  fullyParallel: false,
  use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
  dependencies: ['data-setup-base']
};

// In a frontend host-mode run Node's fetch must reach `e2e.localhost` and `admin.localhost` as the browser does: the preflight in global setup and the setup projects call them. This file loads in the runner and in every worker, so each process installs it.
if (frontendHostMode()) installLocalhostResolution();

/**
 * A project of the frontend in host mode: the spec of the same name under `specs/host-mode`, run by one worker with an empty stored session.
 */
function hostModeProject(
  name: string,
  { ignoreHTTPSErrors = false, dependencies = ['data-setup-base'] } = {}
): Project {
  return {
    name,
    testDir: './tests/specs/host-mode',
    testMatch: fileMatch(`${name}.spec.ts`),
    fullyParallel: false,
    workers: 1,
    use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] }, ignoreHTTPSErrors },
    dependencies
  };
}

// central-bank-id, central-recovery, admin-across-hosts, two-project-isolation — OPT-IN (PLAYWRIGHT_FRONTEND_HOST_MODE, and PLAYWRIGHT_EDGE_HOST_MODE too for all but the first). Canonical projects the default run never collects, since the frontend in host mode they need is served only under the same variable; each has a row in the tests README's Opt-in table. All but the two-project one depend on `data-setup-base` alone, so a scoped run seeds only the base dataset; the bank-ID spec seeds its own identity-provider settings in its hooks. The two-project spec creates the two projects it reads, with their data, settings, hosts and admins, in its own hooks and removes them, so it depends on nothing. Each spec's first test fails by name when the frontend is not served in host mode.
const FRONTEND_HOST_MODE_PROJECTS: Array<Project> = [
  hostModeProject('central-bank-id', { ignoreHTTPSErrors: true }),
  hostModeProject('central-recovery'),
  hostModeProject('admin-across-hosts'),
  hostModeProject('two-project-isolation', { dependencies: [] })
];

// downstream-e2e — OPT-IN (PLAYWRIGHT_FRONTEND_HOST_MODE and PLAYWRIGHT_EDGE_HOST_MODE), and collected only where the specs' directory exists. A downstream's specs create the projects and users they need through `tests/tests/downstream/index.ts`, so it depends on nothing.
const DOWNSTREAM_E2E_PROJECT: Project = {
  ...hostModeProject('downstream-e2e', { dependencies: [] }),
  testDir: DOWNSTREAM_SPECS_DIR,
  testMatch: /\.spec\.ts$/
};

// The opt-in projects of the modes that are set; none in the default run.
const MODE_PROJECTS: Array<Project> = [
  EDGE_HOST_MODE_PROJECT,
  DOWNSTREAM_FIXTURE_PROJECT,
  ...FRONTEND_HOST_MODE_PROJECTS,
  DOWNSTREAM_E2E_PROJECT
].filter(({ name }) => name !== undefined && needsModesSet(name));

// Standalone analytics — OPT-IN (PLAYWRIGHT_ANALYTICS_STANDALONE), and refused without `--project` by the guard above.
//
// A short stand-alone form of the tail of the perm chain: the same dataset, the four spec files the `voter-prefs-tracking` project runs (the tracking spec, the analytics privacy journey, the Global Privacy Control spec and the Contestant terms-tracking spec) and the spec of `voter-research-hooks`, behind a setup that depends on nothing. The project `analytics-consent-free` runs the two consent-free specs behind the same setup. The research-hooks specs write the settings row the other files read, so each project runs one test at a time. A single-project run therefore seeds one dataset and runs its spec files instead of pulling the whole perm chain, which is what makes it usable for a run repeated until it is understood, and for a run with the dev server in another consent mode.
//
// The setup and teardown projects point at the perm pair's own files, so the dataset, its prefix and its teardown accounting are the perm project's. They are kept out of `BASE_PROJECTS`, so the terminal closed-project node never waits for them.
const ANALYTICS_STANDALONE_PROJECTS: Array<Project> = process.env.PLAYWRIGHT_ANALYTICS_STANDALONE
  ? [
      ...datasetPair({
        dataset: 'perm-analytics-tracking',
        setupName: 'data-setup-analytics-standalone',
        teardownName: 'data-teardown-analytics-standalone'
      }),
      {
        name: 'analytics-default-standalone',
        testDir: './tests/specs',
        testMatch:
          /[\\/](voter[\\/](analytics-privacy|voter-prefs-tracking|analytics-gpc|voter-research-hooks)|contestant[\\/]contestant-terms-tracking)\.spec\.ts$/,
        fullyParallel: false,
        workers: 1,
        use: { ...devices['Desktop Chrome'] },
        dependencies: ['data-setup-analytics-standalone']
      },
      // analytics-consent-free — the consent-free specs, the usage events and the research tracking id, on the same dataset and setup. They need the dev server in consent-free mode, which no other project of any run expects, so they are collected here only and never by the default run. The first test of each file checks the mode on the privacy page and fails by name without the prefix in the opt-in list of the docblock below.
      {
        name: 'analytics-consent-free',
        testDir: './tests/specs/voter',
        testMatch: /(voter-tracking-consent-free|voter-research-hooks-free)\.spec\.ts$/,
        fullyParallel: false,
        workers: 1,
        use: { ...devices['Desktop Chrome'] },
        dependencies: ['data-setup-analytics-standalone']
      }
    ]
  : [];

/**
 * VOICEOVER GUARD.
 *
 * VoiceOver is a single instance that takes over the Mac's keyboard and screen, and `voiceover-video-setup` and `voiceover-tools-setup` REPLACE the `app_settings` singleton outside the perm serial chain. The VoiceOver projects are safe only as a single-project run, so when `PLAYWRIGHT_VOICEOVER` is set the command line must name exactly one project.
 */
requireSingleProject(
  'PLAYWRIGHT_VOICEOVER',
  'The VoiceOver projects share one screen reader, and two walks replace the app_settings row outside the perm serial ' +
    'chain: run `yarn test:e2e:voiceover`, `yarn test:e2e:voiceover:video` or `yarn test:e2e:voiceover:tools`.'
);

// VoiceOver (OPT-IN, PLAYWRIGHT_VOICEOVER, and refused by the guard above unless one project is named): the app walked with the real VoiceOver screen reader in a headed WebKit, asserting what it speaks and where focus lands. macOS only, and VoiceOver must be set up once per machine with `yarn test:e2e:voiceover:setup`, from a process with Full Disk Access. The projects run one test at a time and the Mac must be left alone while they run, through the wrapper.
//
// `voiceover` walks the ranking question on the base dataset, which it only reads. `voiceover-video` walks the video player on the `perm-question-video` dataset, which `voiceover-video-setup` seeds without the perm chain; its teardown project runs the perm pair's own teardown file, so the prefix and its teardown accounting stay the perm project's. `voiceover-tools` walks what a voter can do with the results on the `perm-org-matching` dataset, in the same way. The projects are kept out of `BASE_PROJECTS`, so the terminal closed-project node never waits for them. `scripts/assert-voiceover-wiring.mjs` keeps them behind the variable.
const VOICEOVER_WALK = {
  testDir: './tests/specs/voiceover',
  fullyParallel: false,
  timeout: 5 * 60 * 1000,
  use: { ...devices['Desktop Safari'], headless: false, video: 'retain-on-failure' as const }
};
const VOICEOVER_PROJECTS: Array<Project> = process.env.PLAYWRIGHT_VOICEOVER
  ? [
      {
        name: 'voiceover-warmup',
        testDir: './tests/setup/voiceover',
        testMatch: /voiceover-warmup\.setup\.ts$/,
        dependencies: ['data-setup-base', 'auth-setup']
      },
      {
        ...VOICEOVER_WALK,
        workers: 1,
        name: 'voiceover',
        testMatch: /\.voiceover\.spec\.ts$/,
        testIgnore: /(video|voter-tools)\.voiceover\.spec\.ts$/,
        dependencies: ['voiceover-warmup']
      },
      ...datasetPair({
        dataset: 'perm-question-video',
        setupName: 'voiceover-video-setup',
        teardownName: 'voiceover-video-teardown',
        setupFile: 'voiceover-video.setup.ts',
        after: ['voiceover-warmup']
      }),
      {
        ...VOICEOVER_WALK,
        workers: 1,
        name: 'voiceover-video',
        testMatch: /video\.voiceover\.spec\.ts$/,
        dependencies: ['voiceover-video-setup']
      },
      ...datasetPair({
        dataset: 'perm-org-matching',
        setupName: 'voiceover-tools-setup',
        teardownName: 'voiceover-tools-teardown',
        after: ['voiceover-warmup']
      }),
      {
        ...VOICEOVER_WALK,
        workers: 1,
        name: 'voiceover-tools',
        testMatch: /voter-tools\.voiceover\.spec\.ts$/,
        dependencies: ['voiceover-tools-setup']
      }
    ]
  : [];

/**
 * OTHER BROWSERS GUARD.
 *
 * The setups of the projects below REPLACE the `app_settings` singleton outside the perm serial chain, and two of the projects drive one dataset, so they are safe only as a single-project run.
 */
requireSingleProject(
  'PLAYWRIGHT_OTHER_BROWSERS',
  'The setups of these projects replace the app_settings row outside the perm serial chain: run one alone, with ' +
    '`--project perm-question-video-webkit`, `--project perm-org-matching-webkit` or ' +
    '`--project perm-org-matching-firefox`.'
);

// Perm datasets in the engines of Safari and Firefox (OPT-IN, PLAYWRIGHT_OTHER_BROWSERS, and refused by the guard above unless one project is named), each project named after the Chromium one it repeats. `perm-question-video-webkit` is the evidence for the video player's autoplay rejection, waiting loop and reduced-motion paths. `perm-org-matching-webkit` and `perm-org-matching-firefox` run the voter's results, answers beside them, bookmarks and comparison. CI runs all three; elsewhere they need `yarn playwright install webkit firefox`, and WebKit cannot be installed in every development environment. Run one alone: `PLAYWRIGHT_OTHER_BROWSERS=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project perm-org-matching-webkit`.
//
// The setup projects wait for nothing, so a run seeds one dataset instead of pulling the perm chain. The projects are kept out of `BASE_PROJECTS`, so the terminal closed-project node never waits for them. `scripts/assert-video-webkit-wiring.mjs` keeps them behind the variable, and `infra/scripts/main-e2e-workflow.test.ts` keeps the CI job in place.
const OTHER_BROWSERS_PROJECTS: Array<Project> = process.env.PLAYWRIGHT_OTHER_BROWSERS
  ? [
      ...datasetPair({
        dataset: 'perm-question-video',
        setupName: 'data-setup-perm-question-video-webkit',
        teardownName: 'data-teardown-perm-question-video-webkit'
      }),
      {
        name: 'perm-question-video-webkit',
        testDir: './tests/specs/perm',
        testMatch: fileMatch('perm-question-video.spec.ts'),
        fullyParallel: false,
        use: { ...devices['Desktop Safari'] },
        dependencies: ['data-setup-perm-question-video-webkit']
      },
      ...datasetPair({
        dataset: 'perm-org-matching',
        setupName: 'data-setup-perm-org-matching-other-browsers',
        teardownName: 'data-teardown-perm-org-matching-other-browsers'
      }),
      ...[
        { name: 'perm-org-matching-webkit', use: { ...devices['Desktop Safari'] } },
        {
          name: 'perm-org-matching-firefox',
          use: {
            ...devices['Desktop Firefox'],
            // Firefox has no clipboard permission to grant, and reads the clipboard for a page only in testing.
            launchOptions: { firefoxUserPrefs: { 'dom.events.testing.asyncClipboard': true } }
          }
        }
      ].map((project) => ({
        ...project,
        testDir: './tests/specs/perm',
        testMatch: ORG_MATCHING_SPECS,
        fullyParallel: false,
        workers: 1,
        dependencies: ['data-setup-perm-org-matching-other-browsers']
      }))
    ]
  : [];

/**
 * Playwright configuration with project dependencies pattern.
 *
 * The suite is:
 *
 *   - journey chains: data-setup-base -> voter-journey
 *     + data-setup-base -> data-setup-contestant-journey -> contestant-journey
 *     + data-setup-base -> data-setup-entity-selection -> contestant-entity-selection (which also waits for auth-setup)
 *   - perm-* family: a single sequential chain that runs strictly AFTER the journey leaves — its first setup (data-setup-perm-question-drafts) depends on [voter-journey, contestant-journey, contestant-entity-selection] among others, and every later perm setup chains off the previous perm spec. Each perm setup clobbers the app_settings JSONB singleton, so the family runs serially AND must not interleave with the base/journey chains on the shared single DB. The perm→journey dependency direction keeps opt-in --project runs pulling only base, never the perm family. Two links also register three users each and store a session for each user, which no other project reads. perm-organization-editing (after perm-optional-features) edits a confirmed organization, an unconfirmed organization and an unconfirmed candidate under its sessions. perm-unnominated-entities (after perm-organization-editing) edits a candidate and an organization with no nomination and a candidate with one under its own. A third link registers four users: perm-contestant-nominations (after perm-unnominated-entities, before the analytics setup) defines, changes and removes the nominations of a candidate and of a party under its sessions.
 *   - specialized projects that run BY DEFAULT and are opt-OUT via env: performance (disable with PLAYWRIGHT_NO_PERF) and the two-project a11y scan family, a11y-smoke + contestant-a11y-scan (both disabled together with PLAYWRIGHT_NO_A11Y). performance and a11y-smoke depend on `data-setup-base` (e2e/base dataset); contestant-a11y-scan additionally depends on `auth-setup`, because it scans candidate `(protected)` routes, and on `data-setup-entity-selection`, because three of its entries read the two sessions that setup stores.
 *   - OPT-IN projects (excluded from the default run): · visual-regression (PLAYWRIGHT_VISUAL) — opt-in because its PNG baselines are Linux/x86_64 captures that only reproduce on the CI runner image, not because it is broken: it is a BLOCKING job in .github/workflows/main.yaml.
 *       · translation-review-shots (PLAYWRIGHT_TRANSLATION_REVIEW_SHOTS) — phone-width screenshots of the entry flow in Finnish and Swedish and the measured label widths, for the native speakers' translation review; artefacts, not baselines. Run alone with `--project translation-review-shots`; the same variable makes the `locales:` tests of `perm-contestant-nominations` capture the nomination editor's steps.
 *       · voiceover-warmup, voiceover, voiceover-video-setup, voiceover-video-teardown, voiceover-video, voiceover-tools-setup, voiceover-tools-teardown, voiceover-tools (PLAYWRIGHT_VOICEOVER) — the ranking question (`yarn test:e2e:voiceover`), the video player (`yarn test:e2e:voiceover:video`) and the voter's tools in the results (`yarn test:e2e:voiceover:tools`) walked with the real VoiceOver in a headed WebKit, on a Mac set up with `yarn test:e2e:voiceover:setup`; the config refuses them in a run that does not name exactly one project.
 *       · data-setup-perm-question-video-webkit, data-teardown-perm-question-video-webkit, perm-question-video-webkit, data-setup-perm-org-matching-other-browsers, data-teardown-perm-org-matching-other-browsers, perm-org-matching-webkit, perm-org-matching-firefox (PLAYWRIGHT_OTHER_BROWSERS) — the `perm-question-video` spec in the engine of Safari and the specs of `perm-org-matching` in those of Safari and Firefox, on datasets seeded without the perm chain. The `e2e-other-browsers` job in .github/workflows/main.yaml runs the three spec projects, one a run, and it blocks. The config refuses them in a run that does not name exactly one project.
 *       · data-setup-analytics-standalone, data-teardown-analytics-standalone, analytics-default-standalone (PLAYWRIGHT_ANALYTICS_STANDALONE) — a short stand-alone form of the tail of the perm chain, for runs that must be repeated quickly and for runs in another consent mode; the config refuses them in a run that does not name its projects.
 *       · edge-host-mode (PLAYWRIGHT_EDGE_HOST_MODE) — the Edge Functions in host mode for two projects of the spec's own, checked in Mailpit and in the edge log; run alone with the functions in host mode, which the wrapper serves from the same variable: `FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch --project edge-host-mode`. The config refuses the variable in a run that names any other project, or none.
 *       · downstream-fixture (PLAYWRIGHT_DOWNSTREAM_FIXTURE) — the in-repository downstream fixture served as the app's overlay, driven as an admin; see the comment at the project's definition.
 *       · central-bank-id, central-recovery, admin-across-hosts, two-project-isolation (PLAYWRIGHT_FRONTEND_HOST_MODE) — the specs of the frontend in host mode, the suite project on `e2e.localhost`, the central host `admin.localhost` and, for the two-project spec, two projects of its own on `two-project-a.localhost` and `two-project-b.localhost`; run one alone with the frontend in host mode, which the wrapper serves from the same variable: `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch --project central-bank-id` (the other three with `PLAYWRIGHT_EDGE_HOST_MODE=1` too). The config refuses the variables in a run that names a project needing another set of them, or names none.
 *       · analytics-consent-free (PLAYWRIGHT_ANALYTICS_STANDALONE) — the consent-free specs, run alone with the dev server in consent-free mode, which the wrapper starts from the same environment: `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<new run name> --project analytics-consent-free`. The wrapper resets the database first, as it does by default.
 *   - the identity-provider projects, in the default run: bank-auth (depending on `data-setup-base`) calls `identity-callback` directly; data-setup-identity-provider -> contestant-identity-provider (with data-teardown-identity-provider) walks the browser through the mock OIDC issuer, at the tail of the perm chain. `tests/scripts/e2e-run.sh` starts that issuer, serves `identity-callback` with the identity provider's test environment, gives the dev server the same environment and restores the shared stack afterwards; a server started without that environment fails these specs.
 *   - auth-service-contract: an API-only project in the default run, with no dependency and no stored session. It observes the running auth service refuse to create a user for an unauthenticated caller. It also observes the service's redirect check for a tenant subdomain.
 *   - invitation-contract: an API-only project in the default run, depending on `data-setup-base` and with no stored session. It observes the server contract of invitations on the two rows the base dataset reserves for it.
 *   - support-fallback, then support-tickets, then support-notify: a chain in the default run on `data-setup-base`; see the comments at the projects' definitions.
 *   - candidate-mail: a browser project in the default run, depending on `data-setup-base` and with no stored session. It shows in the mail catcher that a candidate's language is stored and used by a mass mail, and that the account-access mails carry the project's app name and overrides; it creates and removes its own users and candidates, restores the override keys it wrote, and finishes before the first perm setup starts.
 *   - invitation-landing: a browser project in the default run, depending on `data-setup-base` and with no stored session. It shows where a claimed project-scope invitation lands its user, creates and removes its own users, and writes on no row of the dataset.
 *   - contestant-email-registration: a browser project in the default run, depending on `data-setup-base` and with no stored session. It follows an invited candidate from the sign-in screen through a mailed link, the set-password view and the terms of use to the candidate's home, writes on the one candidate the base dataset reserves for it, removes what it wrote, and finishes before the first perm setup starts.
 *   - contestant-code-registration: a browser project in the default run, depending on `data-setup-base` and with no stored session. It follows an organization invited with a registration code from the registration screen through a mailed link, the set-password view and the terms of use to the organization's home, and shows what the same screens do with a used code and with a code that names nothing. It writes on the one organization the base dataset reserves for it, removes what it wrote, and finishes before the first perm setup starts.
 *   - contestant-password-recovery: a browser project in the default run, depending on `data-setup-base` and with no stored session. It follows a user who has forgotten their password from the forgot-password page through a mailed recovery link, opened in a browser context that never asked for it, and the password-reset page to the home of the candidate they edit, and shows what the forgot-password page does with an address nobody holds and with an invited address that has no account. It writes on the one candidate the base dataset reserves for it, removes what it wrote, and finishes before the first perm setup starts.
 *   - admin-account-flows: a browser project in the default run, depending on `data-setup-base` and with no stored session. It follows an invited admin with no password from the mailed sign-in link through the Admin App's set-password view to the Admin home, follows the links the Admin App asks for from its login page, scans its entry screens in both themes, creates and removes its own users, writes on no row of the dataset, and finishes before the first perm setup starts.
 *   - admin-contestants: a browser project in the default run, depending on `data-setup-base` and with no stored session. It drives the Admin App's contestant management on the five candidates and the organization the base dataset reserves for it, all unconfirmed, creates and removes its own users, puts the reserved rows back as the dataset seeds them, and finishes before the first perm setup starts.
 *   - admin-nomination-review: a browser project in the default run, depending on `data-setup-base` and with no stored session. It drives the Admin App's Pending tasks queue on the six candidates and the party the base dataset reserves for it, shows the contestant's notice and mail of each outcome, creates and removes its own users, puts the reserved rows back as the dataset seeds them, and finishes before the first perm setup starts.
 *   - admin-questions: a browser project in the default run, depending on `data-setup-base` and with no stored session. It drives the Admin App's question management on categories and questions its hooks create in draft categories, creates and removes its own admin, restores and asserts the base rows' display order after every test, and finishes before the first perm setup starts.
 *   - contestant-entry-scan: a browser project in the default run, depending on `data-setup-base` and with no stored session. It scans eighteen states of the entry screens a visitor with no session meets, each in both themes, and asserts the menu such a visitor is offered. It seeds an open and a used code on the two candidates the base dataset reserves for it, removes what it wrote, and finishes before the first perm setup starts.
 *   - contestant-terms-gate-phone: a browser project in the default run, depending on `data-setup-base` and `auth-setup`. It holds the terms-of-use view to two phone widths under the stored session of the user who has not accepted, which it only reads, and finishes before the first perm setup starts.
 *
 * `auth-setup` runs IN THE DEFAULT RUN (the second scheduling phase, measured 5.0 s), because the default-on `contestant-a11y-scan` project consumes the two sessions it stores. The wiring's derivation is recorded at the `contestant-a11y-scan` project below.
 *
 * See https://playwright.dev/docs/test-global-setup-teardown
 */
export default defineConfig({
  testDir: TESTS_DIR,
  testIgnore: ['**/*.test.ts'],
  outputDir: path.join(TESTS_DIR, '../playwright-results'),

  /* SERVED-APPLICATION GATE.
   * Asserts that whatever is listening on `use.baseURL` below is THIS checkout's Vite dev server — proven by the served application's own response, not by the listener process — and aborts the run with exit 1 before any spec body if it is not. There is no bypass: `FRONTEND_PORT` moves the target, it does not skip the check.
   * The path resolves relative to THIS config file's directory.
   * `--list` deliberately does not run it, so the "no dropped specs" check stays usable without a dev server (tests/README.md); the orphan-probe guard above
   * runs at config-load time and covers that path. */
  globalSetup: './global-setup.ts',

  /* Screenshot baselines stored alongside specs in a git-trackable directory */
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFileName}/{arg}{ext}',

  /* Per-test timeout — 90s locally and 180s on GitHub Actions, required for full-suite render-pressured fixtures.
   * Under --workers=1 full-suite contention the answer-loop + post-loop waitForURL can exceed lower budgets, so the per-test wrapper timeout is the binding constraint.
   * Single source of the ceiling: TIMEOUTS.testMax (tests/tests/helpers/timeouts.ts). */
  timeout: TIMEOUTS.testMax,

  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code.
   * Also keyed on GITHUB_ACTIONS, because `tests/scripts/e2e-run.sh` unsets `CI` and the CI E2E jobs run through it. */
  forbidOnly: !!process.env.CI || process.env.GITHUB_ACTIONS === 'true',
  /* Retry tests on CI */
  retries: process.env.CI ? 3 : 0,
  /* Opt out of parallel tests on CI. Under GitHub Actions without CI (the wrapper unsets it), 4 workers match the 4-vCPU runner: on it 6 workers finish no sooner (1415 s against 1382 s at 4) and double the cold-start setup times, past the 10 s readiness budgets. A declared slow host (E2E_SLOW_HOST=1) runs 3: on a 4-CPU cloud container 6 workers pushed the load average past 27 and timed out the 10 s readiness waits, while 3 ran the full suite green. `tests/scripts/e2e-run.sh` mirrors this expression in `config_workers` for the run's env-posture.txt, and `e2eRunPosture.test.ts` keeps the two in step. */
  workers: process.env.CI ? 1 : process.env.GITHUB_ACTIONS === 'true' ? 4 : ON_SLOW_HOST ? 3 : 6,

  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: [['html', { outputFolder: path.join(TESTS_DIR, '../playwright-report') }]],

  /* Visual-diff budget — the ABSOLUTE cap is the primary knob; the ratio is a small-baseline floor.
   * `maxDiffPixels: 200` is the operative budget on all four baselines this suite has today.
   * `maxDiffPixelRatio` is RETAINED, but it is not the budget.
   * playwright-core's screenshot comparator (`comparators.js`) computes `maxDiffPixels2 = width × height × maxDiffPixelRatio` and then takes `Math.min(maxDiffPixels, maxDiffPixels2)`, so adding an absolute cap is monotonically strictness-INCREASING — it can never loosen a baseline — and `min(cap, 0.01 × area)` is bounded by `cap` however tall a fullPage capture grows. That bound is the point: under the ratio alone, a page that grows longer silently buys itself more tolerance (1280×3684 → a 47,155 px budget), enough for ~19,500 px of visible damage to pass at 41 % of budget (0.41 % of the image).
   * Derivation of the 200: `cap = max(observed per-baseline run-to-run noise) × 10`, floored at 200, rounded up, and required to stay strictly < 5,000 so it stays ~4× below that ~19,500 px regression. Read the arithmetic honestly: the measured noise was 0 px in all 40 cells (4 baselines × 10 in-container runs at zero tolerance), so `0 × 10 = 0` and THE FLOOR — a constant fixed in advance, not a quantity these runs produced — set this value. What the measurements contribute is the licence to take the floor: a noise floor of exactly 0 gives any positive cap complete headroom, and 200 sits ~83× below the ~16,650 px the same injected regression measures in this suite today.
   * Where the ratio would bind: only on a capture whose `0.01 × area` falls below the cap, i.e.
   * under ~20,000 px² of area (~140×140). The smallest baseline here, contestant-preview-mobile at 390×924, has a 3,603.6 px ratio budget — still 18× above the cap — so the ratio is DORMANT on all four baselines today and is kept only as a floor for hypothetical very small captures.
   * `threshold` is pixelmatch's per-pixel colour tolerance, not part of the budget. */
  expect: {
    toHaveScreenshot: {
      threshold: 0.2,
      maxDiffPixels: 200,
      maxDiffPixelRatio: 0.01
    }
  },

  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* In CI, record a trace only when a test is retried, so first attempts run untraced. Playwright 1.63's trace recorder adds ~350 ms to a results render (584–611 ms traced vs 241–244 ms untraced), and on the slower CI runner that cost widens every fixed-window race. A test that fails once still leaves the trace of its retry. Locally there are no retries, so tracing stays on and only failures are kept. See
     * https://playwright.dev/docs/trace-viewer
     *
     * `retain-on-failure` records exactly what `'on'` records — same instrumentation, same runtime cost — and then discards the trace when the test passes. What it buys is disk: a full-suite run under `'on'` deposits 260-340 MB of trace zips that nobody opens, because the run was green.
     * Under `retain-on-failure` a green run deposits ~0 bytes and a red one still hands you the trace for the test that actually failed (local `retries: 0` does not weaken this — the retain fires on the final failed attempt either way).
     *
     * When a passing test's trace IS the evidence — e.g. grepping console messages out of GREEN trace zips — flip this to `'on'` for that investigation and flip it back. That is the rare case; paying 300 MB a run for it is not worth it. Note that browser-side forensics (console / pageerror / requestfailed) are captured independently of this setting by the `forensicCapture` fixture, which attaches its transcripts to the result whether the test passed or not.
     *
     * CI is detected through GITHUB_ACTIONS as well, because `tests/scripts/e2e-run.sh` unsets `CI` and the CI E2E jobs run through it. Under the wrapper there are no retries, so a CI run records no trace at all; a failure there is read from its error-context snapshot and the `forensicCapture` transcripts. On the 4-vCPU runner the recorder costs about a third of a full run (2111 s traced against 1415 s untraced at 6 workers), load that pushes cold-load readiness waits past their budgets. */
    trace: process.env.CI || process.env.GITHUB_ACTIONS === 'true' ? 'on-first-retry' : 'retain-on-failure',

    baseURL: runOriginFromEnv()
  },

  projects: [
    ...QUEUED_PROJECTS,
    ...CLOSED_PROJECT_TRIO,
    LOCALE_SUBSET_PROJECT,
    PROJECT_SETUP_PROJECT,
    SETUP_WIZARD_PROJECT,
    ...ANALYTICS_STANDALONE_PROJECTS,
    ...MODE_PROJECTS,
    ...VOICEOVER_PROJECTS,
    ...OTHER_BROWSERS_PROJECTS
  ]
});
