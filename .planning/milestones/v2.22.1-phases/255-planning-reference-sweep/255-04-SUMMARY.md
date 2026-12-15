---
phase: 255-planning-reference-sweep
plan: 04
subsystem: frontend comments (the rest of apps/frontend)
tags: [comment-hygiene, sweep, ledger, comments-only]
requires:
  - phase: 255
    plan: 01
    provides: "tools/census.mjs, tools/comments-only.mjs"
  - phase: 255
    plan: 02
    provides: "tools/ledger.mjs"
  - phase: 255
    plan: 03
    provides: "the rewrite patterns and the pre-sweep simulate column"
provides:
  - "zero canonical-row comment references anywhere under apps/frontend"
  - "ledger/255-04.json: 84 entries in 30 files, verified against bcfc599cc..HEAD"
  - "the whole-tree todo's eight files done, ready to move in plan 10"
affects: [255-09, 255-10]
tech-stack:
  added: []
  patterns:
    - "every rewrite keeps the block's line count (86 lines in, 86 out), so no line citation moved"
    - "a `bind: keep` markup marker keeps its reason and loses its pattern number"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/ledger/255-04.json
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-04-milestone-base.txt
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-04-reading.txt
  modified:
    - 30 source files under apps/frontend (comments only)
    - .planning/todos/pending/comment-hygiene-whole-tree-pass.md (progress note)
key-decisions:
  - "No census allowlist entry was needed: `item 4` in appGates.test.ts pointed at the comment's own numbered list and was reworded to `point 4` rather than allowlisted"
  - "The CLAUDE.md section names stay, written without the section sign (`the Context Destructuring Rule of CLAUDE.md`)"
requirements-completed: [SC-1, SC-2]
metrics:
  duration: "about 30 min"
  completed: 2026-12-15
---

# Phase 255 Plan 04: the rest of the frontend Summary

**The 35 gate-row occurrences and 47 escape-row hits (26 lines) in 29 files, plus the `(located)` server load's `v2.15` tag, are rewritten as the constraints they stood for. The three whole-tree todo files were read in full and their narrative restated in the present tense. All 30 changed files compare equal under `comments-only.mjs`, the eight `.svelte` files among them compile equal client and server, the census is zero for the whole of `apps/frontend`, and the ledger verifies. No E2E run was needed.**

- **Base:** `bcfc599cc` (`BASE`, the commit before the first `style(255-04)` commit)
- **Head of the sweep:** `e238ee482`

## Tasks

| # | Task | Commit | Evidence |
|---|------|--------|----------|
| 1 | Rewrite the batch's comments | `e238ee482` | `comments-only.mjs --base bcfc599cc --nonempty --expect-files 30 -- apps/frontend`: 30 equal. `census.mjs --assert-zero -- apps/frontend`: 0. `--citations --check`: 4 citations checked, 0 broken. Milestone artefact non-empty, no `v2.N` left in `(located)/+layout.server.ts` |
| 2 | Gates, ledger and overlap | the docs commit | See below |

## The work queue and the result

`census.mjs --list -- apps/frontend` at the base (run on a `git archive` export of `bcfc599cc`) returned 82 genuine comment hits: 35 from the gate rows and 47 from the escape rows, the escape hits on 26 distinct lines. They fall in 29 files; the 30th is `(located)/+layout.server.ts`, carried for its milestone tag (D-01, D-31). These are exactly RESEARCH's 30 files. No file was added and none dropped out. After the sweep: 0.

| File (under `apps/frontend/src/`) | Rows hit at the base | Overlap |
|---|---|---|
| `lib/contexts/tests/noDataRootDerivedAlias.test.ts` | G1 ×2, G2 ×2, G5, G6, G8 | |
| `lib/server/admin/features/adminJobLifetime.test.ts` | G10 ×4, E1, E2, E5 ×4, E6 ×2, E8 ×2 | |
| `lib/contexts/utils/questionRollup.ts` | G2, G5, G6 | |
| `routes/admin/(protected)/argument-condensation/+layout.ts` | G1 ×2, E5, E7 | |
| `routes/admin/(protected)/question-info/+layout.ts` | G1 ×2, E5, E7 | |
| `lib/admin/components/jobs/FeatureJobs.svelte.test.ts` | G5, G8 | A |
| `lib/components/input/Input.svelte.test.ts` | G1, G9, E5 | |
| `lib/auth/getUserData.ts` | G1, E5 ×2, E6 ×2 | |
| `lib/routes/appGates.test.ts` | G8, E5 ×2, E6 | A |
| `routes/+layout.ts` | G1, E5, E7 | |
| `hooks.client.ts` | E5 ×4, E6 | |
| `lib/utils/settings.test.ts` | E5 ×4, E8 | |
| `lib/supabase/job.test.ts` | E2, E5 ×2, E6 ×2 | |
| `lib/server/admin/requireAdminIdentity.ts` | G8, E1 | |
| `lib/admin/components/jobs/FeatureJobs.svelte` | G5 | V, A |
| `lib/contexts/contestant/contestantContext.svelte.ts` | G5 | |
| `lib/routes/routeConsistency.test.ts` | G8 | A, M |
| `lib/server/admin/requireAdminAction.ts` | G8 | |
| `lib/supabase/server.test.ts` | G8 | |
| `routes/(voters)/(located)/+layout.svelte` | G2 | V |
| `routes/admin/(protected)/jobs/+page.svelte` | G5 | A |
| `routes/admin/(protected)/jobs/jobsPage.svelte.test.ts` | G8 | A |
| `routes/api/admin/jobs/adminJobsAuthorization.test.ts` | G8 | |
| `lib/components/constituencySelector/ConstituencySelector.svelte` | E5 ×2 | |
| `lib/admin/components/languageFeatures/LanguageSelector.svelte` | E5 | A |
| `lib/components/constituencySelector/SingleGroupConstituencySelector.svelte` | E5 | |
| `lib/dynamic-components/feedback/popup/FeedbackPopup.svelte` | E5 | |
| `lib/dynamic-components/survey/banner/SurveyBanner.svelte` | E5 | |
| `lib/contexts/utils/settingsOverlay.svelte.ts` | E5 (`Pattern 3`; `L-2` beside it, left to reading) | |
| `routes/(voters)/(located)/+layout.server.ts` | R1 `v2.15` (milestone tag) | |
| **Total** | **35 gate, 47 escape (26 lines), 1 milestone tag** | |

30 files changed: 86 lines in, 86 out.

## Rewrite patterns

Plan 03's patterns held. What this batch added:

1. **A Svelte markup marker keeps its reason and loses its number.**
   - Before: `<!-- bind: keep — Pattern 2: Select.selected is $bindable('') -->`
   - After: `<!-- bind: keep — Select.selected is $bindable('') -->`
   - `ConstituencySelector.svelte`'s `Pattern 1 ($state target ...)` lost the number and the parentheses. All five markup files compile equal, because `svelte/compiler` drops HTML comments in production output.
2. **A regression test's history becomes the guard it is.**
   - Before (`FeatureJobs.svelte.test.ts`, `jobsPage.svelte.test.ts`): `REGRESSION (157 review, Lot C CR-03). The component nested-destructured ...`
   - After: `REGRESSION GUARD. The component must not nested-destructure ...`. What follows is the same mechanism in the conditional.
3. **A CLAUDE.md pointer keeps its section name without the sign (D-03 i).**
   - Before: `per CLAUDE.md § Context Destructuring Rule`
   - After: `per the Context Destructuring Rule of CLAUDE.md`
   - Before (`(located)/+layout.svelte`): `(spike 024, CLAUDE.md carve-out)`
   - After: `(the `dataRoot` carve-out of the Context Destructuring Rule in CLAUDE.md)`
   - `noDataRootDerivedAlias.test.ts` and `questionRollup.ts` lost their `.planning/spikes/024-...` paths and kept the rule's name. The `describe` title `(REVIEW-CMP-05, spike 024)` is a string and is unchanged.
4. **The milestone tag (D-01, D-31).**
   - Before: `The cost the operator accepted for that: ... and is filed as a spike for v2.15 close rather than attempted here.`
   - After: `The accepted cost: ... Streaming the root load's datasets would preserve BOTH single construction and parallelism; this loader does not attempt it.`
5. **The identical admin docblocks** (`argument-condensation/+layout.ts`, `question-info/+layout.ts`) got one rewrite, applied to both; `diff` between them is still empty.
   - Before: `which is the divergence obligation `OB-1` exists to prevent`, then `This load used to take its Supabase client from `await parent()` ... a serialisation phase 157.2 introduced ... belongs to phase 158.`
   - After: `the two must never diverge.`, then ``parent()` does not resolve until the ROOT load has finished ... so a client taken from `await parent()` would SERIALISE the read below behind them.`
6. **Root `+layout.ts`'s count history goes.** `This sentence said FIVE and "once rather than six times" until phase 158 plan 14; it was already stale by one when `157.2` converted ...` was deleted. `obligation `OB-1` and the operator's `a+` ruling cover why` was deleted too; the sentence keeps the reason itself (the serialisation) and the accepted cost.

## Citations handled (D-04, D-26)

- `census.mjs --citations --check bcfc599cc` found 4 citations into changed files and none broken. Among them are `isValidResult.test.ts:12`'s `+layout.svelte:72-77`, which resolves to many files of that name, and `hooks.client.ts:10`'s citation of `logger.ts:67`, which is a citation out of this batch, not into it.
- Every block kept its line count, so no citation needed an update.

## Found by reading (D-35)

Every item below sits in a file already in the batch, so `artefacts/255-04-reading.txt` is empty and N stays 30.

- **Planning references no row flags:**
  - `settings.test.ts`: `research **C-2**` (a one-letter-prefix id) and `CONTEXT's own citation for this block was already off by one`.
  - `adminJobLifetime.test.ts`: `Research measured that NO spec ...`, `facts 11 and 12`, `because the plan's acceptance criterion is a grep for them`.
  - `questionRollup.ts`: `an acceptance scan asserts this file contains no rune`. No committed scan exists; it was a plan criterion. Now: `the module is rune-free, and a doc comment that spells one would defeat a text search that checks it`.
  - `FeatureJobs.svelte.test.ts`, `jobsPage.svelte.test.ts`: `157 review, Lot C`.
  - `settingsOverlay.svelte.ts`: `L-2`, beside the flagged `Pattern 3`.
  - Root and admin `+layout.ts`: `the operator's `a+` ruling` / `the shape the operator ruled (option `a+`)`.
  - `appGates.test.ts`: `the duplication this phase exists to remove`.
  - `routeConsistency.test.ts`: `the construction half of that requirement`.
  - `requireAdminAction.ts`: `confirmed live against this checkout`.
- **Historical narrative in the blocks read:**
  - `hooks.client.ts`: `the new `error` channel`, `Reporting both at `error` meant every existing deployment ...`.
  - `getUserData.ts`: `session` was typed `unknown`, `is unchanged and still`, `It used to ride on the source`, `appeared to work only because ...`.
  - `server.test.ts`: `until this spec neither was checked anywhere`, `That was a transitive dependency ... now pins`.
  - `adminJobsAuthorization.test.ts`: `The endpoints used to gate on ...`, `the unchanged 403`.
  - `(located)/+layout.svelte`: `The original sync read raced ...`, `The spec that originally caught that regression no longer exists`.
  - `(located)/+layout.server.ts`: `used to be issued in parallel`, `restores the parallelism`.
  - Root `+layout.ts`: the `locale` comment's `Before it was forwarded, `this.locale` was permanently `''` ...`.
  - Admin `+layout.ts` pair: `The parent protected load is deliberately UNCHANGED: it already awaited ...`.
  - `jobs/+page.svelte`, `FeatureJobs.svelte`: `as this file did`.
  - `noDataRootDerivedAlias.test.ts`: `reintroduced`. `Phase 117 paid for that lesson` was flagged and deleted.
- **The three whole-tree todo files, read in full (D-30):**
  - `Input.svelte.test.ts`: 2 blocks, 6 lines. The header described an absorption "being" done and cases "RED on unmodified source"; the header and the `mountSubject` docblock now describe the finished part.
  - `adminJobLifetime.test.ts`: 7 blocks, 12 lines (see the todo's progress note).
  - `routeConsistency.test.ts`: 2 blocks, 6 lines.

## Gates (D-10)

| Gate | Result |
|---|---|
| `yarn build` | exit 0 (14 tasks, 13 cached) |
| `yarn workspace @openvaa/frontend check` | exit 0: 3935 files, 0 errors, 0 warnings |
| `yarn workspace @openvaa/frontend lint` | exit 0. One warning, which is out of scope: it is in `IdentityProviderGate.svelte.test.ts:612`, as in plan 03 |
| `yarn format:check` | exit 0 |
| `yarn workspace @openvaa/frontend test:unit` | exit 0: 459 files passed and 1 skipped; 12259 tests passed and 33 skipped (equal to plan 03) |
| `yarn assert:comment-hygiene` | exit 0: 2967 files, 0 violations |
| `census.mjs --assert-zero -- apps/frontend` | 0 |
| `comments-only.mjs --base e238ee482^ --nonempty --expect-files 30 -- apps/frontend` | 30 equal |
| `ledger.mjs verify --ledger ledger/255-04.json --base e238ee482^ --head HEAD` | `verify: OK`: 84 applied, 30 identical |

## E2E position

The served files that changed are listed below. Each compared equal. For TypeScript that is the printer, comment-free. For Svelte it is the client and server compile plus CSS.
- three Svelte files with script comments: `FeatureJobs.svelte`, `(located)/+layout.svelte`, `jobs/+page.svelte`;
- five Svelte files with markup comments: `LanguageSelector.svelte`, `ConstituencySelector.svelte`, `SingleGroupConstituencySelector.svelte`, `FeedbackPopup.svelte`, `SurveyBanner.svelte`;
- `hooks.client.ts`, `getUserData.ts`, `contestantContext.svelte.ts`, `questionRollup.ts`, `settingsOverlay.svelte.ts`, `requireAdminAction.ts`, `requireAdminIdentity.ts`, the root, `(located)` and two admin route loads.

Under D-06 and D-15, no targeted run was needed and none was made.

Against `254-final` the expectations are:
- per-project deltas 0;
- 1034 tests in 139 projects;
- the title multiset unchanged, because no string or title was edited.

## Overlap (simulate)

`git fetch` of the three branches (V `6d773006b`, A `93b14db25`, M `4a95dcd7c`), then `ledger.mjs simulate --ledger ledger/255-04.json --branch ...` at `e238ee482`. "Pre-sweep raw" is the same `git merge-file` count with `bcfc599cc`, this plan's base, as the HEAD side. A recount with HEAD as that side reproduced simulate's raw column in every row.

| Branch | Path | Raw | Normalised | Pre-sweep raw |
|---|---|---|---|---|
| V | `lib/admin/components/jobs/FeatureJobs.svelte` | 0 | 0 | 0 |
| V | `routes/(voters)/(located)/+layout.svelte` | 1 | 1 | 1 |
| A | `lib/admin/components/jobs/FeatureJobs.svelte` | 0 | 0 | 0 |
| A | `lib/admin/components/jobs/FeatureJobs.svelte.test.ts` | 0 | 0 | 0 |
| A | `lib/admin/components/languageFeatures/LanguageSelector.svelte` | 1 | 1 | 0 |
| A | `lib/routes/appGates.test.ts` | 0 | 0 | 0 |
| A | `lib/routes/routeConsistency.test.ts` | 0 | 0 | 0 |
| A | `routes/admin/(protected)/jobs/+page.svelte` | 1 | 1 | 0 |
| A | `routes/admin/(protected)/jobs/jobsPage.svelte.test.ts` | 0 | 0 | 0 |
| M | `lib/routes/routeConsistency.test.ts` | 0 | 0 | 0 |

The paths and totals per branch are:
- V: 2 of the 30 ledger paths, raw 1, normalised 1, pre-sweep 1.
- A: 7 paths, raw 2, normalised 2, pre-sweep 0.
- M: 1 path, raw 0, normalised 0, pre-sweep 0.

The sweep adds two genuine conflict hunks, both on the admin branch. In each, the branch changed the same comment line itself:
- `LanguageSelector.svelte`: the branch deleted the `<!-- bind: keep — Pattern 2: ... -->` line, so the sweep's edit meets a deletion.
- `jobs/+page.svelte`: the branch rewrote the destructuring comment in its own words, with no planning reference.

In both cases the ledger entry drifts on the branch, so the conflict stays marked, as designed. The resolution is the branch's text.

The voter branch's one hunk in `(located)/+layout.svelte` predates the sweep.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Completeness, D-35] Unflagged references and narrative rewritten**
- **Found during:** Task 1
- **Issue:** The canonical rows do not flag `research **C-2**`, `facts 11 and 12`, `Lot C`, `L-2`, `the operator's `a+` ruling`, `an acceptance scan`, `CONTEXT's own citation`, or narrative such as "used to", "as this file did" and "until this spec".
- **Fix:** Each one was rewritten within the blocks read. See "Found by reading" above.
- **Files:** already in the batch, so N is unchanged (30)
- **Commit:** `e238ee482`

### Notes

- No census allowlist entry was added. The one census-only hit that was not a planning reference, `item 4` in `appGates.test.ts`, points at the comment's own numbered list. It was reworded to `point 4`.
- The pre-commit hook was not installed. No `.env` or `tests/e2e-runs` file was committed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: ledger/255-04.json (84 entries), artefacts/255-04-milestone-base.txt (1 line), artefacts/255-04-reading.txt (empty, by design)
- FOUND: commit `e238ee482`
