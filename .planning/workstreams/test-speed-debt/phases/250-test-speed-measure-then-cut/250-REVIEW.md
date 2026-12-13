---
phase: 250-test-speed-measure-then-cut
reviewed: 2026-12-13T00:00:00Z
depth: standard
files_reviewed: 19
files_reviewed_list:
  - apps/frontend/vitest.config.ts
  - tests/IDURA-TEST-RUNBOOK.md
  - tests/README.md
  - tests/playwright.config.ts
  - tests/scripts/e2e-project-graph.mjs
  - tests/scripts/e2e-report.mjs
  - tests/scripts/e2e-run.sh
  - tests/scripts/e2e-timing.mjs
  - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
  - tests/tests/fixtures/voter/organizationDetail.fixture.ts
  - tests/tests/fixtures/voter/resultsPage.fixture.ts
  - tests/tests/fixtures/voter/voter-journey.fixture.ts
  - tests/tests/specs/contestant/contestant-identity-provider.spec.ts
  - tests/tests/specs/perm/perm-show-feedback-survey.spec.ts
  - tests/tests/specs/voter/voter-results-redraw.spec.ts
  - tests/tests/utils/e2eReport.test.ts
  - tests/tests/utils/e2eRunPosture.test.ts
  - tests/tests/utils/e2eTiming.test.ts
  - tests/tests/utils/selectElection.ts
findings:
  critical: 0
  warning: 4
  info: 5
  total: 9
status: issues_found
---

# Phase 250: Code Review Report

**Reviewed:** 2026-12-13
**Depth:** standard (plus targeted cross-checks against Playwright 1.63 and Vitest 5.1.1 internals in `node_modules`)
**Files Reviewed:** 19
**Status:** issues_found

## Summary

Scope: `git diff 30234d9c7 HEAD -- . ':!.planning'`.

These were checked and hold:

- **Vitest jsdom/node split.** I rebuilt both projects' file sets the way Vitest 5.1.1 does (`tinyglobby`, `dot: true`, `expandDirectories: false`, with `ignore: exclude`). Of 451 test files, 328 land in jsdom and 123 in node. No file is in both projects and none is in neither. No `*.svelte.test.ts` file reaches node, and every one of the 47 globs matches at least one file. None of the 123 node files contains a DOM token unless it also declares `@vitest-environment node`. The `!(*.svelte)` extglob and the escaped `\(protected\)` and `\[param\]` segments resolve correctly.
- **Identity-provider isolation.**
  - `mintIdentity` scopes the mock issuer's scenario to the test's own browser context by cookie, and mail, accounts and entities are read by the minted sub or address. Describes running side by side therefore do not select for each other.
  - Project-level `grep`/`grepInvert` are applied in `createProjectSuite`, separately from the CLI `--grep-invert @probe`, so the CLI filter does not override the split.
  - No test title outside the two matrix describes matches the regex.
  - With global `fullyParallel: true`, `mode: 'default'` on each describe makes each describe one test group.
  - `data-teardown-identity-provider` waits for the matrix project, because Playwright's `buildDependentProjects` is transitive.
  - The closed-project trio's derived leaf list now names `contestant-identity-provider-matrix`.
- **`LONG_SERIAL_FIRST`.** It names only unconditional projects, so `PLAYWRIGHT_NO_*` cannot make config load throw.
- **`e2e-run.sh`.** `config_workers` and `expected_workers` are correct under `set -u`. `WORKERS` is initialised at line 100. The posture test holds the mirror to the config's `workers` line.

## Narrative Findings (AI reviewer)

## Warnings

### WR-01: The shared open step tightens the drawer-visibility budget from 10 s to the 5 s default; the spec's own `slowPage` wait is now dead code

**File:** `tests/tests/fixtures/voter/resultsPage.fixture.ts:170`, `tests/tests/specs/voter/voter-results-redraw.spec.ts:129-130` and `:423`

**Issue:** `openEntityDetailsForCard` ends with `await expect(page.getByTestId(...entityDetails)).toBeVisible()`, which uses the default expect timeout. The config sets no `expect.timeout`, so that default is 5 s. `voter-results-redraw` used to click the title itself and then wait `TIMEOUTS.slowPage` (10 s). It now calls the fixture, so the fixture's 5 s assertion fails before the spec's 10 s wait on line 130 is reached. That line can no longer change an outcome.

The same applies at line 423: the drawer now has to appear within 5 s before the `toHaveURL` check. This is a timing budget halved on a results drawer that opens after a long walk, on the 3-worker slow host this environment runs. That is a new flake source, and under CLAUDE.md a flaky test counts as a defect.

**Fix:** Let the caller pass the budget through the fixture:

```ts
async openEntityDetailsForCard(target: Target, options: { timeout?: number } = {}): Promise<void> {
  const card = await this.getEntityCard(target);
  await card.getByTestId(testIds.voter.results.cardTitle).first().click();
  await expect(page.getByTestId(testIds.voter.results.entityDetails)).toBeVisible({ timeout: options.timeout ?? TIMEOUTS.slowPage });
}
```

Then delete the redundant assertion at `voter-results-redraw.spec.ts:130`.

### WR-02: The matrix split depends on two describe titles as free text; a rename silently moves the settings-row writers into the parallel project

**File:** `tests/playwright.config.ts:376-378`, used at lines 524 and 537

**Issue:** `IDENTITY_PROVIDER_MATRIX_DESCRIBES` is an unanchored regex over two describe titles in the spec. If someone edits either title, three things happen together:

- The describe no longer matches `grepInvert`, so it runs inside `contestant-identity-provider`, side by side with every other describe. There its `beforeAll`/`afterAll` write `setIdentityProviderMatrix(['candidate','organization'])` to the project's one settings row while other describes are mid-flow. This is exactly the race the split exists to prevent.
- The matrix project silently matches zero tests.
- Nothing fails at config load.

**Fix:** Select by tag rather than by title, and guard the tag.

1. Tag the two describes, for example `test.describe('both entity types registered with the provider', { tag: '@identity-provider-matrix' }, () => {...})`.
2. Use `grep: /@identity-provider-matrix/` in the matrix project and `grepInvert: /@identity-provider-matrix/` in the other project.
3. Add a unit test under `tests/tests/utils/` that reads the spec and asserts exactly two describes carry the tag.

### WR-03: The documented single-project commands no longer run the matrix tests

**File:** `tests/IDURA-TEST-RUNBOOK.md:443` and `:454`, `tests/README.md:716`

**Issue:**

- **Runbook.** It still says `tests/scripts/e2e-run.sh ... --project contestant-identity-provider`. That project now excludes the two matrix describes (party registration, the type-cookie and mode-off refusals, and their scans). The matrix project depends on the other project, not the reverse, so that run never schedules them.
- **README.** The project table (line 716) does not list `contestant-identity-provider-matrix` at all.
- **Consequence.** CLAUDE.md's targeted-run rule requires one run per project whose spec changed, and the wrapper keeps only its last `--project`. A plan following these docs would record the identity-provider spec as covered while its matrix tests did not run.

**Fix:**

- Point the runbook command at `--project contestant-identity-provider-matrix`. Its dependency pulls in `contestant-identity-provider`, so one run covers both.
- Add a README table row for the matrix project that states its `grep` and its dependency.

### WR-04: `e2e-timing.mjs` ignores describe-level serial/default groups, so phase lower bounds and slack are wrong for the shapes this phase introduced

**File:** `tests/scripts/e2e-timing.mjs` (`serialGroupOf`, roughly lines 400-407; the header at line 16)

**Issue:**

- **The rule as coded.** For a `fullyParallel` project, every test is treated as its own serial group (`project + file + title`).
- **What Playwright does.** It keeps every test of a `describe.configure({ mode: 'default' | 'serial' })` describe in one group. That is now every describe of `contestant-identity-provider`, and it was already the case for `perm-show-feedback-survey` (`mode: 'serial'`) and other perm specs.
- **Effect.** For those phases `longestSerialS` and `lowerBoundS` are understated and `slackS` is overstated. A future "measure, then cut" decision could therefore chase slack that does not exist.
- **Documentation.** The header calls the group "what Playwright never splits over two workers", which is not true for these projects.

**Fix:**

- Either reconstruct groups from the report, treating results of one `(project, specFile, top-level describe)` that ran back to back on one `parallelIndex` as one group,
- or have `e2e-project-graph.mjs` record which describes are serial or default (for example from the loaded suite),
- or at minimum document the limitation in the header and mark affected phases in the output, so the lower bound is not quoted as tight.

## Info

### IN-01: The node-glob header overstates the default for new files

**File:** `apps/frontend/vitest.config.ts:15`

**Issue:** "A test file matched by none of these globs, including every new one, runs in jsdom" is easy to read as "new files run in jsdom". In fact, a new plain `*.test.ts` file added anywhere under a `/**` node glob runs in node with no review. Examples are `src/lib/layouts/**`, `src/lib/contexts/voter/**` and `src/lib/server/api/**`. A DOM access there fails loudly, but source that branches on `typeof window` or `browser` silently takes the server branch. The partition is correct today (verified, see Summary).

**Fix:** Reword to "a new test file outside these directories runs in jsdom; one inside them runs in node unless it declares `@vitest-environment jsdom`". Optionally add a cheap unit test that greps the node set for the DOM tokens listed in the header.

### IN-02: The `LONG_SERIAL_FIRST` docblock calls its entries "single-worker projects"

**File:** `tests/playwright.config.ts:1009-1013`

**Issue:** The listed projects are `fullyParallel: false`, not `workers: 1`. Several of them run their scans as a separate group that "may run beside them in another worker": `contestant-password-recovery` and `admin-account-flows`, according to their own comments. The ordering rationale still holds, but the description is inaccurate.

**Fix:** Say "projects that run each spec file in one worker".

### IN-03: The redraw spec resolves the mid-list card twice

**File:** `tests/tests/specs/voter/voter-results-redraw.spec.ts:113-129`

**Issue:** The `card` and `target` locators are built only to drive `scrollIntoViewIfNeeded`. `openEntityDetailsForCard(midList)` then calls `cards.count()` again and builds its own locator. The two only agree while the card count is stable between the reads.

**Fix:** Either click `target` directly and keep the spec's own `slowPage` wait, or add a fixture method that takes an already-resolved card locator.

### IN-04: `--graph` phases are computed over the full graph, not the run's filtered project set

**File:** `tests/scripts/e2e-timing.mjs` (`phasesOf`)

**Issue:** In a `--project` run, Playwright computes each teardown's waiting closure over the filtered projects only. The emitted phase grouping, though not the indices, can therefore differ from what the run actually did. The header says the indices are kept, but not that grouping may differ.

**Fix:** Note this in the header, or filter the graph to the projects present in the report before calling `phasesOf`.

### IN-05: Historical narrative in a docblock the phase edited

**File:** `tests/tests/utils/selectElection.ts:11`

**Issue:** "A third copy once lived in `numberScale.probe.spec.ts`; that probe was deleted ..." is history narrative, which CLAUDE.md's comment hygiene forbids. The line predates this phase, but it is in the docblock this phase rewrote.

**Fix:** Drop the sentence and keep only the current duplication note.

## Fixes

| Finding | Commit      | Applied fix                                                                                                                                                                                                                                                                                                                                                                       |
| ------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WR-01   | `a8d0ae194` | `openEntityDetailsForCard` takes an optional `{ timeout }`, defaulting to the expect timeout for its other callers. The redraw spec passes `TIMEOUTS.slowPage` at both open sites; its duplicate visibility assertion (same locator, same budget) is removed.                                                                                                                    |
| WR-02   | `4a3d004e3` | The two describes carry `{ tag: '@identity-provider-matrix' }`; both projects select on `IDENTITY_PROVIDER_MATRIX_TAG`. Titles are byte-identical: Playwright 1.63's JSON reporter writes `title: test.title` and tags in a separate `tags` field, and `--list` gives the same tests under the same titles for both projects before and after. New `tests/tests/utils/identityProviderMatrixTag.test.ts` holds the tagged describes to exactly the `setIdentityProviderMatrix` writers (two) and the config's `grep`/`grepInvert` to the tag; it fails when one tag is removed. |
| WR-03   | `4402d76f8` | Runbook command and the "not fast on its own" note name `contestant-identity-provider-matrix`, with a paragraph on the two-project split; README gains the matrix project's row.                                                                                                                                                                                                  |
| WR-04   | `222cafdc2` | Not derivable: `results.json` records neither a describe's mode nor its `beforeAll`/`afterAll` hooks (both drive Playwright's `createTestGroups`). The limitation is documented in the `e2e-timing.mjs` header and in `250-MEASUREMENT.md` (lower bound a floor, slack overstated for such phases).                                                                              |
| IN-01   | `0d172c1b5` | Header reworded as suggested.                                                                                                                                                                                                                                                                                                                                                     |
| IN-02   | `852d367fd` | "projects that run each spec file in one worker".                                                                                                                                                                                                                                                                                                                                 |
| IN-03   | `de314b800` | New `openEntityDetailsOfCard(card, options)`; `openEntityDetailsForCard` delegates to it, and the redraw spec opens the card it scrolled.                                                                                                                                                                                                                                         |
| IN-04   | `0b5250d1d` | Header notes the phase grouping follows the full graph and can differ from a `--project` run's.                                                                                                                                                                                                                                                                                   |
| IN-05   | `29ee2db02` | Sentence dropped.                                                                                                                                                                                                                                                                                                                                                                 |

---

_Reviewed: 2026-12-13_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
