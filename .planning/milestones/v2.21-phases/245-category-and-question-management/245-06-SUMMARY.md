---
phase: 245-category-and-question-management
plan: 06
subsystem: admin-app questions list (load, route, e2e scans)
tags: [admin-app, questions, sveltekit-load, e2e, a11y, red-first]
requires:
  - SupabaseAdminWriter.readQuestionManagement / questionAnswerCounts (245-03)
  - parseQuestionListQuery (245-02)
  - admin-questions project, fixture and spec (245-04)
provides:
  - ROUTE.AdminAppQuestions and its NO_PARAMS pageview entry
  - questions/+page.server.ts load { query, categories, questions, counts, elections, constituencies, error }
  - exported types QuestionListElection, QuestionListConstituency, QuestionListCounts
  - admin-questions-list-states scans (admin-questions) and admin-questions-list entry (admin-a11y-scan), red until 245-07
affects: [245-07, 245-14]
tech-stack:
  added: []
  patterns: [route constant + pageview entry + first page file in one commit]
key-files:
  created:
    - apps/frontend/src/routes/admin/(protected)/questions/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/page.server.test.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-06-e2e.md
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - tests/tests/utils/adminQuestionsData.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/specs/admin/admin-a11y-scan.spec.ts
    - scripts/assert-a11y-scan-wiring.mjs
    - tests/playwright.config.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "If the election or the constituency read fails, both filter lists are empty and the list itself is still returned (error stays false)"
  - "Each election's constituencyIds are the deduplicated union of the constituencyIds of its constituency groups"
  - "createAdminQuestionsList(page, locale = 'en') builds its path once with buildRoute; expectQuery compares against that path"
metrics:
  duration: ~25 min
  completed: 2026-12-14
---

# Phase 245 Plan 06: questions list load, route and red scans Summary

This plan adds the server load for the Admin App's question list. For an admitted admin, the load reads three things in parallel on the admin's own session: the project's categories and questions (drafts included) through `readQuestionManagement`, the answer counts, and the elections and constituencies used by the filters. `ROUTE.AdminAppQuestions` and its pageview entry are added in the same commit as the load. Every browser test of the list now exists, and each one is red because the page itself is missing.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | fda2b07f7 | test(245-06): failing tests for the questions list load |
| 1 GREEN | 15f3990ae | feat(245-06): questions list load |
| 2 | fd7b04721 | test(245-06): list scans and fixture route, red before the page |
| 3 | d81601210 | docs(245-06): plan gates |

All four commits are pushed to `origin/feat/admin-content-editing`. The plan started at `58233fb91`.

## The load

- **Return shape:** `{ query, categories, questions, counts, elections, constituencies, error }`.
- **Not admitted:** empty lists, `counts: null` and `error: false`. No writer is created, no data provider is created, and no read is made.
- **Rows:** passed through untouched, so the microsecond `updated_at` value is byte-identical.
- **Counts:** the `Map` is converted with `Object.fromEntries`. If the counts read fails, the load returns `counts: null` and still returns the list.
- **Rows read fails:** the load returns `error: true` and does not throw.
- **Filters:** elections and constituencies come from `createDataProvider({ fetch, locals })` with `getLocale()`, the same way `loadElectionData` reads them.
- **Not used:** `get_questions` and `getQuestionData` (grep count 0).
- **Tests:** 7 load tests. They cover the not-admitted case with no call, rows passed through untouched, a counts failure that keeps the list, a rows failure that returns error, the query including the hostile `?status=x` case, elections with constituency ids in the request locale, and a failed filter read.
- **Same commit:** `route.ts`, `pageviewRoutes.ts` and the added `+page.server.ts` were all last changed in `15f3990ae`. `routeConsistency.test.ts` is unchanged since the plan started.

## Red runs (details in `evidence/245-06-e2e.md`)

- **`245-06-red-admin-questions`** (HEAD `15f3990ae`, applied versions `verdict=OK`, wrapper exit 1, not void, preflight ok, restore ok):
  - admin-questions: total 4, failed 4, didNotRun 0.
  - `list:` and `filters:` fail on `getByTestId('admin-questions-total')` not found.
  - Both list-states scans fail in `proveReach`: the `cat-a` section is not found.
  - The route answers `200 GET /admin/questions`. Every hook passed, and each failing test has exactly one error.
- **`245-06-red-admin-a11y-scan`** (same conditions):
  - admin-a11y-scan: total 16, passed 14, failed 2, didNotRun 0.
  - Only the two `admin-questions-list` scans failed, both on `admin-questions-total` not found.
  - The total of 16 is `A11Y + 2`, where `A11Y` = 14 + a recorded review-session delta of 0.

## Planned deltas (they become actual in 245-07)

- admin-questions: +4 against the baseline (a new project).
- admin-a11y-scan: +2 (14 → 16).
- Every other project: 0.

## Gates

| Gate | Exit |
|------|------|
| `vitest run` questions load + pageviewRoutes + routeConsistency | 0 (108 tests) |
| `yarn typecheck:tests` / `yarn assert:a11y-scan-wiring` / `yarn eslint tests` | 0 / 0 / 0 |
| `yarn lint:check` | 0 |
| `yarn workspace @openvaa/frontend check` | 0 (4115 files, 0 errors, 0 warnings) |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 (473 files; 12751 tests: 12718 passed, 33 skipped) |
| staged-path guard (every commit) | printed nothing |

## Deviations from Plan

1. **[Environment] Worktree.** Every command ran in `/home/user/wt-245`, not `/home/user/voting-advice-application`, as in 245-01 deviation 1.
2. **[Rule 2] A failed election or constituency read.** The plan does not specify this case. The load returns both filter lists empty with `error: false` and keeps the list, the same way it treats a counts failure. A unit test covers it.
3. **[Rule 3] `expectQuery` used `ADMIN_QUESTIONS_PATH` too.** 245-04 noted this. The page object now computes `listPath = buildRoute({ route: 'AdminAppQuestions', locale })` once, and both `goto` and `expectQuery` use it. `createAdminQuestionsList` gained an optional `locale` parameter, default `'en'`. The change is additive.
4. **Additive exports from `+page.server.ts`:** the types `QuestionListElection`, `QuestionListConstituency` and `QuestionListCounts`, which 245-07 can use for its props.
5. **List-states scan details.** The scans pass the fixture's extended `test` as `on`, so they run in the same worker as the spec's hooks, after `list:` and `filters:`. `reach` is `createAdminQuestionsList(page).goto()`, because a scan's callbacks receive only `page` and not the test-scoped `adminQuestionsList` fixture.
6. The red runs were made with Task 2's test edits uncommitted in the working tree at HEAD `15f3990ae` (as in 245-04). The edits were then committed unchanged.

## Known Stubs

None. The questions directory intentionally holds no `+page.svelte` until 245-07.

## Threat Flags

None. T-245-21 to T-245-24 are mitigated as planned:
- Admission comes through `parent()`, and the unit test asserts that no writer or data-provider call is made for a user who is not admitted.
- Only counts are returned.
- The query is parsed by `parseQuestionListQuery`.
- `assert:no-session-in-loads` reports 0 violations.

## Notes for the operator

- The lint warnings in `tests/tests/fixtures/shared/headerLogout.fixture.ts` were already there before this plan (exit 0).
- `scripts/assert-a11y-scan-wiring.mjs` reports two ESLint errors (`func-style`, `no-console`) when linted directly. The project's lint does not lint that file, and the errors are on lines this plan did not change.

## Self-Check: PASSED

- The created files exist: `+page.server.ts`, `page.server.test.ts` and `evidence/245-06-e2e.md`. Both run directories contain `summary.json`.
- Commits fda2b07f7, 15f3990ae, fd7b04721 and d81601210 are in `git log` and on `origin/feat/admin-content-editing`.
