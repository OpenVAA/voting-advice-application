# Phase 245 — E2E baseline and execution-start state

Checkout: `/home/user/wt-245` (branch `wt/245`, pushed to `origin/feat/admin-content-editing`), HEAD at execution start `c7aafea38`.

## Review-session fixes on HEAD

| Check | Command | Result |
|-------|---------|--------|
| (a) job type file renamed | `git ls-files \| grep -c 'jobStore\.type\.ts'`; `git ls-files apps/frontend/src/lib/server/admin/jobs/jobInfo.type.ts` | `0`; path tracked |
| (b) controller components moved | `test ! -e apps/frontend/src/lib/components/controller`; `git ls-files apps/frontend/src/lib/admin/components/jobs/ \| grep -c '\.svelte$'` | exit 0; `6` |
| (c) `getUUID` deleted | `git grep -c getUUID -- apps packages tests` | no output, exit 1 |
| (d) factor-analysis messages deleted | `git ls-files 'apps/frontend/messages/*/adminApp.factorAnalysis.json'`; `grep -c adminApp.factorAnalysis apps/frontend/project.inlang/settings.json` | no output; `0` |

## Shared files at execution start

- `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` — `e116de0d2 fix(frontend): job widgets moved to the Admin App job components …`. Imports `JobInfo, JobMessage, JobMessageParams, JobStatus` from `#lib/server/admin/jobs/jobInfo.type.ts`. Later plans add writer methods after the existing tail and import nothing from `jobStore.type.ts`. As expected.
- `apps/frontend/src/lib/routes/route.ts` — `7d38a8897 fix(frontend): the unbuilt factor-analysis and job routes and the factor-analysis messages removed …`. The `// Admin App` block has `AdminAppHome`, `AdminAppJobs`, `AdminAppQuestionInfo`, `AdminAppArgumentCondensation`, `AdminAppContestants`, `AdminAppContestant`, `AdminAppPendingTasks` and the auth routes; no `AdminAppFactorAnalysis`, no `AdminAppJob`. As expected.
- `apps/frontend/project.inlang/settings.json` — `7d38a8897` (same commit). `pathPattern` lists no `adminApp.factorAnalysis.json`; the new `adminApp.questions.json` line goes directly after `adminApp.questionInfo.json` (alphabetical order). As expected.
- `apps/frontend/src/lib/types/generated/translationKey.ts` — `7d38a8897` (same commit). Regenerated only, never hand-merged. As expected.
- `apps/frontend/src/lib/routes/routeConsistency.test.ts` has no register of unbuilt routes, so each new ROUTE constant must land in the same commit as its first page file (check C1). One difference from the expectation: its header comment (line 49) still says it reports "the two known unbuilt admin routes"; the test holds no such register. The comment is stale and is not this phase's file; nothing to work around.

## Baseline

Baseline: restack-full

- Run directory: `/home/user/wt-245/tests/e2e-runs/restack-full` (copied with `cp -a` from `/home/user/wt-restack/tests/e2e-runs/restack-full`; git-ignored). Its summary is also committed as `.planning/workstreams/admin-content/restack/restack-full.summary.json`.
- Total 1044: passed 1044, failed 0, flaky 0, skipped 0, didNotRun 0; wrapperExit 0; 54.3 min.
- `project-pins.mjs` defaults to this run directory.

Per-project totals (`summary.json` `byProject[<project>].total`):

- a11y-smoke: 26
- admin-a11y-scan: 14
- admin-access: 17
- admin-account-flows: 25
- admin-contestants: 47
- admin-nomination-review: 47
- auth-service-contract: 2
- auth-setup: 2
- bank-auth: 14
- candidate-mail: 3
- client-error-reporting: 5
- cold-entry-dataroot: 3
- cold-entry-dataroot-contestant: 1
- contestant-a11y-scan: 46
- contestant-code-registration: 6
- contestant-email-registration: 17
- contestant-entity-selection: 48
- contestant-entry-phone: 67
- contestant-entry-scan: 45
- contestant-identity-provider: 48
- contestant-journey: 3
- contestant-password-recovery: 6
- contestant-terms-gate-phone: 2
- data-setup-admin-auth: 1
- data-setup-base: 1
- data-setup-contestant-journey: 1
- data-setup-entity-selection: 3
- data-setup-identity-provider: 1
- data-setup-passwordless-session: 1
- data-setup-perm-1e1cg1co: 1
- data-setup-perm-2e-asymmetric: 1
- data-setup-perm-2e-shared: 1
- data-setup-perm-access-disable: 1
- data-setup-perm-analytics-tracking: 1
- data-setup-perm-answers-locked: 1
- data-setup-perm-candidate-editing: 1
- data-setup-perm-closed-project: 1
- data-setup-perm-contestant-nominations: 1
- data-setup-perm-disable-allow-open: 1
- data-setup-perm-disable-election-1co: 1
- data-setup-perm-disable-election-2co: 1
- data-setup-perm-disjoint-1co: 1
- data-setup-perm-header-show-help: 1
- data-setup-perm-hide-all-nominations: 1
- data-setup-perm-hide-category-tags: 1
- data-setup-perm-hide-election-tags: 1
- data-setup-perm-hide-hero: 1
- data-setup-perm-hide-if-missing-answers: 1
- data-setup-perm-interactive-info: 1
- data-setup-perm-localisation-positive: 1
- data-setup-perm-missing-nominations: 1
- data-setup-perm-not-located-2e2cg: 1
- data-setup-perm-org-matching: 1
- data-setup-perm-organization-editing: 1
- data-setup-perm-per-app-notifications: 1
- data-setup-perm-question-video: 1
- data-setup-perm-show-feedback-survey: 1
- data-setup-perm-startfromcg: 1
- data-setup-perm-unnominated-entities: 1
- data-teardown-admin-access: 1
- data-teardown-base: 1
- data-teardown-contestant-journey: 1
- data-teardown-entity-selection: 1
- data-teardown-identity-provider: 1
- data-teardown-passwordless-session: 1
- data-teardown-perm-1e1cg1co: 1
- data-teardown-perm-2e-asymmetric: 1
- data-teardown-perm-2e-shared: 1
- data-teardown-perm-access-disable: 1
- data-teardown-perm-analytics-tracking: 1
- data-teardown-perm-answers-locked: 1
- data-teardown-perm-candidate-editing: 1
- data-teardown-perm-closed-project: 1
- data-teardown-perm-contestant-nominations: 1
- data-teardown-perm-disable-allow-open: 1
- data-teardown-perm-disable-election-1co: 1
- data-teardown-perm-disable-election-2co: 1
- data-teardown-perm-disjoint-1co: 1
- data-teardown-perm-header-show-help: 1
- data-teardown-perm-hide-all-nominations: 1
- data-teardown-perm-hide-category-tags: 1
- data-teardown-perm-hide-election-tags: 1
- data-teardown-perm-hide-hero: 1
- data-teardown-perm-hide-if-missing-answers: 1
- data-teardown-perm-interactive-info: 1
- data-teardown-perm-localisation-positive: 1
- data-teardown-perm-missing-nominations: 1
- data-teardown-perm-not-located-2e2cg: 1
- data-teardown-perm-org-matching: 1
- data-teardown-perm-organization-editing: 1
- data-teardown-perm-per-app-notifications: 1
- data-teardown-perm-question-video: 1
- data-teardown-perm-show-feedback-survey: 1
- data-teardown-perm-startfromcg: 1
- data-teardown-perm-unnominated-entities: 1
- eperm07-term-trigger: 1
- invitation-contract: 16
- invitation-landing: 8
- performance: 1
- perm-1e1cg1co: 1
- perm-2e-asymmetric: 1
- perm-2e-shared: 2
- perm-access-disable: 2
- perm-answers-locked: 6
- perm-candidate-editing: 37
- perm-closed-project: 22
- perm-contestant-nominations: 164
- perm-disable-allow-open: 3
- perm-disable-election-1co: 1
- perm-disable-election-2co: 1
- perm-disjoint-1co: 2
- perm-header-show-help: 1
- perm-hide-all-nominations: 1
- perm-hide-category-tags: 1
- perm-hide-election-tags: 1
- perm-hide-hero: 1
- perm-hide-if-missing-answers: 1
- perm-interactive-info: 4
- perm-localisation-positive: 2
- perm-missing-nominations: 1
- perm-not-located-2e2cg: 5
- perm-org-matching: 3
- perm-organization-editing: 47
- perm-per-app-notifications: 2
- perm-question-video: 4
- perm-show-feedback-survey: 6
- perm-startfromcg: 6
- perm-unnominated-entities: 76
- storage-cleanup: 3
- voter-alliance: 1
- voter-dark-mode: 1
- voter-journey: 3
- voter-journey-mobile: 1
- voter-locale-prefix: 3
- voter-nominations: 1
- voter-pageview-only: 1
- voter-portrait-cache: 1
- voter-prefs-tracking: 26
- voter-results-redraw: 5

## Review-session deltas

Source: review-session report, runs `review-fix-admin3-<project>` at e116de0d2, not available in this container (relayed by the orchestrator). All green, 0 failed / skipped / flaky.

| Project | Review run (run total / without setup-teardown) | restack-full `byProject` total | Delta |
|---------|-------------------------------------------------|--------------------------------|-------|
| admin-access | 887 / 885 | 17 | 0 |
| admin-contestants | 49 / 47 | 47 | 0 |
| a11y-smoke | 28 / 26 | 26 | 0 |
| admin-a11y-scan | 16 / 14 | 14 | 0 |

Each restack-full column was read from `tests/e2e-runs/restack-full/summary.json` in this step and equals the value above. For admin-contestants, a11y-smoke and admin-a11y-scan the delta is the review count without setup / teardown minus that total.

admin-access: 885 is the size of the whole review run (it included other projects), not the admin-access project's count, so it cannot be compared with 17. Its delta 0 rests on the review commits changing no file that project runs:

```
$ git diff --stat 7d38a8897^ e116de0d2 -- tests/tests/specs/admin/admin-access.spec.ts tests/tests/fixtures
$ echo $?
0
```

(empty output). The baseline is not switched to any other run; these deltas are added to the restack-full per-project counts when this phase computes expectations.

## 245-01 gates

Run at `a04175c95` (the catalogue commit) in `/home/user/wt-245`, each backgrounded with its exit captured.

| Command | Exit | Result |
|---------|------|--------|
| `yarn lint:check` | 0 | turbo lint, eslint tests, typecheck and every `assert:*` in the chain green |
| `yarn workspace @openvaa/frontend check` | 0 | svelte-check: 4095 files, 0 errors, 0 warnings |
| `yarn workspace @openvaa/frontend test:unit` | 0 | 465 files (464 passed, 1 skipped); 12606 tests (12573 passed, 33 skipped, 0 failed) |
| `yarn workspace @openvaa/frontend vitest run src/lib/i18n` | 0 | 8 files, 3382 tests passed (after `paraglide:compile`) |
| `yarn assert:i18n-catalog-namespaces` | 0 | total keys 1345; adminApp.* 622; 0 violations |

E2E: 245-01 changes no route, spec or fixture, so it makes no E2E run. Every project delta of this plan is 0 against restack-full.
