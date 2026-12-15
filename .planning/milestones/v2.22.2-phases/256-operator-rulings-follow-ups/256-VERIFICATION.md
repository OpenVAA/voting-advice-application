---
phase: 256-operator-rulings-follow-ups
verified: 2026-12-15T13:45:00Z
status: passed
score: 6/6 must-haves verified
overrides_applied: 0
---

# Phase 256: Operator Rulings Follow-ups Verification Report

**Phase Goal:** The inlang plugins, the link labels and the demo election name follow the operator's rulings of 2026-12-15, and the operator has measured evidence to decide how the Voter App is embedded.
**Verified:** 2026-12-15T13:45:00Z at HEAD `70ea9c939` (branch `feat/test-speed-and-debt`)
**Status:** passed
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths (ROADMAP success criteria, with CONTEXT D-01c and D-18 to D-23)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1 / D-01c, D-18, D-19, D-23: `settings.json` loads both plugins from vendored, tracked bundles in `apps/frontend/i18n-plugins/`, byte-identical to the CDN, with PROVENANCE.json, a guard test, the tool exclusions, no dependency change from plan 01, offline compile proven, Turbo inputs asserted | VERIFIED | `settings.json` `modules` are `./i18n-plugins/plugin-message-format.js` and `./i18n-plugins/plugin-m-function-matcher.js`, with no URL. `git ls-files` lists both bundles and PROVENANCE.json. `sha256sum` gives `e0759894…d704` (170,540 B) and `0c15be7f…2d65` (846,090 B), equal to PROVENANCE.json. **I fetched both jsDelivr URLs myself and got the same two hashes.** PROVENANCE.json carries `jsdelivr`, `tarball`, `path_in_tarball`, `version`, `bytes` and `sha256` for each bundle. The guard `apps/frontend/scripts/i18n/inlangModules.test.ts` checks that each entry is local, exists, is git-tracked, and matches the recorded size and SHA-256, and that the record names the same set of files. Its red-first commit `126ff7e64` precedes `64f833a20`. The exclusions are in place: the ESLint `ignores` entry `'i18n-plugins/**'`, `.prettierignore` `apps/frontend/i18n-plugins/*.js`, and both files listed in `VENDORED_EXCLUSIONS` of `assert-comment-hygiene.mjs` (the guard run shows 4 vendored files excluded and 0 violations) and in `report-planning-refs.mjs`. `git diff --quiet ceaa24c27 4ba576474 -- yarn.lock package.json apps/frontend/package.json` exits 0. `turboBuildInputsGate.test.ts` has the case "hashes the vendored inlang plugin bundles" (15/15 pass). The instance rebase to `../i18n-plugins/` is covered in `instanceMessages.test.ts` (pass). Retained evidence of the offline proof: `scratchpad/256-01/ctl.log` shows the control failing with `PluginImportError … fetch failed`. |
| 2 | SC2: `getLinkText` uses the heuristic with an in-code two-part suffix list and `punycode`; `tldts` is not a frontend dependency; InfoAnswer imports it eagerly so a link list is in the SSR HTML; the bundle is checked | VERIFIED | `linkText.ts` imports `punycode/punycode.js` and defines an 11-entry `TWO_PART_SUFFIXES` set, with no `tldts`. `apps/frontend/package.json` has no `tldts`, and `src` and `scripts` have no `tldts` references. `InfoAnswer.svelte:26` has `import { getLinkText } from '#lib/utils/linkText.ts';` with no dynamic `import(`. `InfoAnswer.ssr.test.ts` (`@vitest-environment node`) renders through `svelte/server` and asserts the anchors' hrefs and texts. No file under `build/client` contains `zachpomor`. I re-measured the client JS+CSS at gzip -9: **799,129 B**, under the D-22 bar of 910,815 − 112,735 + 10,000 = 808,080 B. This matches the SUMMARY and the retained `scratchpad/256-02/bundle-base.env`. The tests were red first (`e4e114c90` before `52306b92e`, `8750e84ae` before `563d167c0`). |
| 3 | SC3: the default template's election `name` and `short_name` end with the year of `SEED_ELECTION_DATE`, pinned by a unit test that was red first | VERIFIED | `default.ts:40` has `const ELECTION_YEAR = SEED_ELECTION_DATE.slice(0, 4)`, and lines 52–53 use it in both names. `tests/templates/defaultElectionName.test.ts` checks the template row and every locale after `runPipeline` and `fanOutLocales`; 2/2 pass. Red first: `8908e4adb` before `19e82ad14`. |
| 4 | SC4: the spike note records the Chromium measurements, documents Firefox and Safari as not measured, gives the operator's measurement list and a recommendation; the todo stays `needs_decision: yes`; no product file changes | VERIFIED | `256-SPIKE-EMBEDDING.md` (252 lines) has 12 "not measured" markers and a §7 Recommendation (iframe on voter routes only, with a `frame-ancestors` allowlist). The note states that the decision is the operator's. In the frontmatter of `.planning/todos/pending/2026-11-28-voter-app-embeddable.md`, `triage.needs_decision: yes` and `resolves_phase: null` are set, and the todo links the note. Commit `cf5ea00d1` touches only `.planning/` files. |
| 5 | SC5: tests red first; targeted runs green; `256-final` green against `255-final` with the summed deltas; the three resolved todos closed | VERIFIED | In `tests/e2e-runs/256-final`: `wrapper-exit` 0, `exit` 0, no `VOID-*` file, `head` = `cf5ea00d11660ba3c5facebd9228526dfd4d4194`, and an empty `worktree-status.txt`. The wrapper's own command line (`wrapper-stdout.log:16`) is `npx playwright test … --grep-invert @probe --reporter=html,json` with no `--project`, and the log contains 0 occurrences of `--project`. Counts are 1034 total, 1034 passed, 0 failed, flaky, skipped or did-not-run. The run has 139 projects, with every per-project total equal to `255-final`. A test-identity comparison of the two `results.json` files (project, file, title path) gives 0 missing and 0 added. The sum of `e2e_test_delta` over 256-01..05 is 0, so the expected total is 1034. The 256-05 SUMMARY gives `judged_run: tests/e2e-runs/256-final`, and no other `256-final*` or `x-` directory exists. The only commits after `cf5ea00d1` touch `.planning/` alone. Targeted runs: `256-01-voter-locale-prefix` (5/5) and `256-02-perm-closed-project` (1034/1034), each with exit 0 and no void marker. Plan 03 recorded no run, with the reason that no gate project seeds `default`. The todos `inlang-plugins-without-the-cdn`, `getlinktext-heuristic-without-suffix-list` and `demo-election-name-derives-its-year` moved to `.planning/todos/completed/`, each with `resolves_phase: 256`. |
| 6 | SC6: each plan records its overlap with v2.20, v2.21 and multi-tenant, plus a restack note | VERIFIED | The 256-01, 02, 03 and 05 SUMMARYs carry restack and overlap sections. The 256-05 `## Restack note` collects 256-01..03 for v2.20, v2.21 and `feat/multi-tenant-foundations`, and says that 256-04 and 256-05 change no product file. |

**Score:** 6/6 truths verified

### Plan 05 close-out checks

| Check | Result |
|-------|--------|
| `origin/akita-ship-wip` | `8eff31162b4d12800bab83e16454c2a944e739d0` (`git ls-remote`) |
| Ancestor of HEAD | yes (`git merge-base --is-ancestor origin/akita-ship-wip HEAD`) |
| Todos moved | 3 to `completed/` (inlang, getLinkText, demo name); `voter-app-embeddable` remains in `pending/` |

### Note on "no lockfile or package.json diff since `ceaa24c27`"

The phase-wide `git diff ceaa24c27 HEAD -- yarn.lock package.json apps/frontend/package.json` is **not** empty. It holds two deleted lines: `"tldts": "^7.0.5"` in `apps/frontend/package.json` and the matching `tldts` descriptor line in the frontend's `yarn.lock` workspace entry. That is plan 02's required removal (SC2; D-13 says "plan 02 only removes the frontend's `tldts` line"), made in commit `52306b92e`, the only commit since `ceaa24c27` that touches these files. Plan 01's own range (`ceaa24c27..4ba576474`) has no diff in them, which is what D-01c requires. The root `package.json` is unchanged, and no `resolutions` entry and no new descriptor were added. This is not a gap.

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/frontend/i18n-plugins/plugin-message-format.js` | VERIFIED | tracked, 170,540 B, SHA-256 matches PROVENANCE.json and jsDelivr |
| `apps/frontend/i18n-plugins/plugin-m-function-matcher.js` | VERIFIED | tracked, 846,090 B, SHA-256 matches PROVENANCE.json and jsDelivr |
| `apps/frontend/i18n-plugins/PROVENANCE.json` | VERIFIED | all D-19 fields present for both bundles |
| `apps/frontend/scripts/i18n/inlangModules.test.ts` | VERIFIED | 5 cases, passing |
| `apps/frontend/project.inlang/settings.json` | VERIFIED | `modules` local |
| `apps/frontend/src/lib/utils/linkText.ts` | VERIFIED | heuristic plus punycode |
| `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.ssr.test.ts` | VERIFIED | server render, passing |
| `packages/dev-seed/tests/templates/defaultElectionName.test.ts` | VERIFIED | passing |
| `256-SPIKE-EMBEDDING.md` | VERIFIED | contains "not measured" and a recommendation |
| `256-05-SUMMARY.md` | VERIFIED | `judged_run`, ledger, restack note |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `project.inlang/settings.json` | `i18n-plugins/*.js` | SDK local-module resolution against `apps/frontend/` | WIRED (path pattern present; the guard resolves and hashes; the full run's dev server compiled from it) |
| `inlangModules.test.ts` | `PROVENANCE.json` | reads the recorded hashes | WIRED |
| `InfoAnswer.svelte` | `#lib/utils/linkText.ts` | static import | WIRED |
| `default.ts` | `SEED_ELECTION_DATE` | `slice(0, 4)` | WIRED |
| embeddable todo | `256-SPIKE-EMBEDDING.md` | `## Spike findings` link | WIRED |
| `tests/e2e-runs/256-final` | `tests/e2e-runs/255-final` | per-project totals and test identities | WIRED (0 differences) |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| i18n guard, instance, assertCompiled, InfoAnswer, linkText unit tests | `npx vitest run scripts/i18n/{inlangModules,instanceMessages,assertCompiledMessages}.test.ts src/lib/components/infoAnswer src/lib/utils/linkText` (apps/frontend) | 6 files, 69 tests passed | PASS |
| demo name pin | `npx vitest run tests/templates/defaultElectionName.test.ts` (dev-seed) | 2/2 | PASS |
| Turbo inputs gate | `npx vitest run tests/turboBuildInputsGate.test.ts` (dev-seed) | 15/15 | PASS |
| CDN byte identity | `curl` the two jsDelivr URLs, then `sha256sum` | both equal PROVENANCE.json | PASS |
| comment hygiene | `node scripts/assert-comment-hygiene.mjs` | 0 violations; bundles excluded by name | PASS |
| formatting | `npx prettier --check` on the phase's source files | clean | PASS |
| client bundle bar | gzip -9 sum over `build/client` JS+CSS | 799,129 B ≤ 808,080 B; no `zachpomor` | PASS |

No E2E run, `yarn dev` or stack command was made; the E2E evidence is the retained run directory.

### Probe Execution

Step 7c: not applicable. The phase declares no `probe-*.sh`.

### Requirements Coverage

No REQ IDs. The phase is driven by the four operator-ruling todos: three are closed with `resolves_phase: 256`, and one (embedding) remains pending with `needs_decision: yes`, as ruled.

### Anti-Patterns Found

The lines this phase added to the source files under `apps/`, `packages/`, `scripts/` and `.prettierignore` were scanned for TBD, FIXME, XXX, TODO, HACK, `.planning/` paths, `D-NN` ids and "Previously". None was found. The vendored bundles are excluded by ruling D-23.

### Human Verification Required

None for this phase's contract. The Firefox and Safari embedding measurements and the iframe-versus-script decision are the operator's, explicitly outside this phase (SC4: "documented, not measured"; the todo stays `needs_decision: yes`).

### Gaps Summary

None. All six success criteria hold in the codebase and in the retained run evidence. `256-final` is a complete, non-void, unscoped run at `cf5ea00d1`: 1034/1034, with every project total and test identity equal to `255-final`. `origin/akita-ship-wip` is at `8eff31162`, an ancestor of HEAD.

---

_Verified: 2026-12-15T13:45:00Z_
_Verifier: Claude (gsd-verifier)_
