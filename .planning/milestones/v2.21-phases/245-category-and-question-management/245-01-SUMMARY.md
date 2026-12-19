---
phase: 245-category-and-question-management
plan: 01
subsystem: frontend-i18n, phase-tooling
tags: [i18n, paraglide, admin-app, e2e-baseline]
requires: []
provides:
  - adminApp.questions catalogue (140 keys x 7 locales) and typed TranslationKey entries
  - phase scripts e2e-hold.sh / applied-gate.sh / project-pins.mjs bound to /home/user/wt-245
  - evidence/245-baseline.md (restack-full baseline, review-session deltas, shared-file state, 245-01 gates)
affects: [245-02 .. 245-14]
tech-stack:
  added: []
  patterns: [inlang multi-selector plural ("count=1, categories=1")]
key-files:
  created:
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.questions.json
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/scripts/e2e-hold.sh
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/scripts/applied-gate.sh
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/scripts/project-pins.mjs
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-baseline.md
  modified:
    - apps/frontend/project.inlang/settings.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "Phase scripts and the baseline copy bound to /home/user/wt-245 (the orchestrator's worktree), not the main checkout"
  - "list.total selects on count and categories; list.shown selects on total, so singular counts read correctly"
  - "Non-English labels chosen so that none equals the English string (no allowlist entries needed)"
metrics:
  duration: ~45 min
  completed: 2026-12-14
---

# Phase 245 Plan 01: Catalogue, phase scripts and baseline Summary

This plan adds every Phase 245 string under `adminApp.questions`: 140 keys in da, en, et, fi, fr, lb and sv, plus the `pathPattern` line and the regenerated `TranslationKey`. It also adds the phase's E2E hold, applied-version gate and project-pins scripts, and records the `restack-full` baseline (1044/1044).

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | 43a8bba58 | chore(245-01): phase scripts and E2E baseline |
| 2 | a04175c95 | feat(245-01): adminApp.questions catalogue in seven locales |
| 3 | 54fa862d6 | docs(245-01): plan gates |

All three are on `origin/feat/admin-content-editing`.

## Baseline

- `Baseline: restack-full`: `/home/user/wt-245/tests/e2e-runs/restack-full`, copied with `cp -a` from `/home/user/wt-restack/...` and git-ignored. It has 1044 tests, all passed. `245-baseline.md` gives one line for each of the 139 projects.
- Review-session deltas, checked against `summary.json`, are 0 for all four projects: admin-access (17), admin-contestants (47), a11y-smoke (26) and admin-a11y-scan (14). For admin-access the 0 rests on `git diff --stat 7d38a8897^ e116de0d2 -- tests/tests/specs/admin/admin-access.spec.ts tests/tests/fixtures`, which printed nothing.
- Review-session fixes on HEAD: checks (a) to (d) all hold. `jobStore.type.ts` is gone and `jobInfo.type.ts` is tracked. `lib/components/controller` is absent, and `lib/admin/components/jobs/` holds 6 tracked `.svelte` files. `getUUID` is gone. No factor-analysis message files remain.

## Shared files at execution start

- `supabaseAdminWriter.ts` (e116de0d2) imports its job types from `#lib/server/admin/jobs/jobInfo.type.ts`.
- `route.ts` (7d38a8897) has no `AdminAppFactorAnalysis` and no `AdminAppJob`.
- `settings.json` (7d38a8897) has no factor-analysis line in `pathPattern`.
- `translationKey.ts` (7d38a8897) is regenerated only.
- `routeConsistency.test.ts` has no register of unbuilt routes, so each new ROUTE constant must land with its first page file. One difference from what the plan expected: the test's header comment (line 49) still mentions "the two known unbuilt admin routes". The comment is stale, the file is not this phase's, and nothing has to work around it.

## Catalogue

- Key count: 140 flattened keys, with variant messages counted as leaves. en and fi have identical key sets, and so do all seven locales. A scratch parity script also checked that every locale has the same declarations, selectors, variant keys and placeholder set, that every variant message ends in an all-`*` variant, and that no non-en string equals the en string.
- There are 10 plural messages: `list.total`, `list.shown`, `category.meta`, `category.typeChangeBody`, `publish.categoryBody`, `publish.categoryDraftsStay`, `publish.categoryDone`, `unpublish.categoryBody`, `delete.questionAnswers` and `delete.categoryBlockedBody`.
- `translationKey.ts` diff: 140 added lines, all `'adminApp.questions.*'`, and no removals.
- `adminApp.common.json` is untouched.

## Gates

| Gate | Exit | Result |
|------|------|--------|
| `yarn lint:check` | 0 | passed |
| `yarn workspace @openvaa/frontend check` | 0 | 0 errors, 0 warnings |
| `yarn workspace @openvaa/frontend test:unit` | 0 | 465 files (464 passed, 1 skipped); 12606 tests (12573 passed, 33 skipped) |
| `vitest run src/lib/i18n` | 0 | 3382 passed |
| `assert:i18n-catalog-namespaces`, `assert:admin-kit-markup`, `assert:comment-hygiene` | 0 | 0 violations |

E2E: this plan changes no route, spec or fixture, so it made no run. All project deltas are 0.

## Deviations from Plan

1. **[Environment] The checkout is the worktree, not the main checkout.** The plan binds the scripts to `/home/user/voting-advice-application`. The orchestrator's instructions limit all work to `/home/user/wt-245` and forbid touching the main checkout. So `e2e-hold.sh` has `WT=/home/user/wt-245`, and `project-pins.mjs` has `DEFAULT_BASELINE='/home/user/wt-245/tests/e2e-runs/restack-full'`. The baseline was copied to `/home/user/wt-245/tests/e2e-runs/restack-full`. This follows the 241 precedent (`WT=/home/user/wt-241`). As a result, the plan's own `<automated>` verify line, which runs `cd /home/user/voting-advice-application` and greps for `WT=/home/user/voting-advice-application`, does not apply literally. Every equivalent check passed in the worktree. If later plans run in the main checkout, update `WT` and `DEFAULT_BASELINE` and copy the baseline there.
2. **[Rule 1 - Bug] `list.total` selects on two inputs.** The plan says to select on `count` only, which would render "5 questions in 1 categories". The message now selects on `["count", "categories"]`, using the README rule 6 multi-selector form. Its last variant is `"count=*, categories=*"`.
3. **[Rule 1 - Bug] `list.shown` is a plural on `total`.** As a plain string it would render "Showing 1 of 1 questions".
4. **Acceptance heuristics that differ from the plan's numbers:**
   - The plan expects at least 150 keys. Its own key list adds up to 140, and the catalogue has exactly that list.
   - `grep -c '"count=\*"\|"total=\*"\|"drafts=\*"'` prints 9, not ≥10. The 10th catch-all is `list.total`'s `"count=*, categories=*"`, which the pattern does not match. The parity script confirmed that all 10 plural messages end in a catch-all.
5. **[Rule 3 - Blocking] `paraglide:compile` was run before the i18n tests.** `compiledMessages.test.ts` reads the compiled output, which is git-ignored. Without a compile, the 140 new keys show as 280 failures.
6. **French `category.meta`** reads `{type} · Question : 1 · {status}` / `Questions : {count}`. The literal "1 question" / "{count} questions" equals the English text and would fail the no-same-as-base check without an allowlist edit in the test file.

## Known Stubs

None. The plan ships only catalogue entries, which later plans render.

## Notes for the operator

- The six non-English catalogues are drafts and need the usual native review.
- `routeConsistency.test.ts` line 49 has a stale comment ("two known unbuilt admin routes"). That file belongs to the review session.

## Self-Check: PASSED

- The seven `adminApp.questions.json` files, the three scripts and `evidence/245-baseline.md` exist.
- Commits 43a8bba58, a04175c95 and 54fa862d6 are on `origin/feat/admin-content-editing`.
