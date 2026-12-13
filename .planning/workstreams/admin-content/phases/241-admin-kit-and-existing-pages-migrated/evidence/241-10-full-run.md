# 241-10 — phase 241 full E2E run (`241-full`)

## Before the run (committed before `241-full` started)

- **HEAD at the time the expectation was fixed:** `8602d60b6` (branch `wt/241`, synced with `origin/feat/admin-content-editing`).
- **Baseline:** `244-full` — `/home/user/wt-244/tests/e2e-runs/244-full`, HEAD `bc2547025`, wrapper exit 0, 1028/1028 (failed 0, flaky 0, skipped 0, did not run 0), 138 projects. It is the newest complete green full run on record (`P244/evidence/244-05-full-run.md`, committed `42c5859ac`), newer than `243-full` (`15645c79d`) and `242-full`.
- **`243-full` comparison:** `/home/user/wt-243/tests/e2e-runs/243-full` is 1028/1028 with the same 138 projects and an equal count in every project as `244-full` (0 projects differ), so every expected count below holds against `243-full` as well.

### Static gates on this tree (HEAD `8602d60b6`)

| Gate | Exit |
|------|------|
| `yarn lint:check` (includes the markup guard) | 0 |
| `yarn workspace @openvaa/frontend check` | 0 (3926 files, 0 errors, 0 warnings) |
| `yarn test:unit` | 0 (frontend: 440 files passed, 1 skipped; 12349 tests passed, 33 skipped) |
| `yarn typecheck:tests` | 0 |
| `yarn assert:admin-kit-markup` | 0 |
| `yarn assert:a11y-scan-wiring` | 0 |

### Deltas since the baseline

Commits after `bc2547025` that touch anything outside `.planning/` are 241-09's alone (`db3edc892`, `f63c3cc83`, `68df53905`, `b44e7e789`); phases 243 and 244 committed only planning files after it. 241-01..08 are already contained in `244-full`.

| Plan | Project | Delta | Source |
|------|---------|-------|--------|
| 241-01 | — (no E2E change) | 0 | `241-01-SUMMARY.md` |
| 241-02 | — (no E2E change) | 0 | `241-02-SUMMARY.md` |
| 241-03 | — (no E2E change) | 0 | `241-03-SUMMARY.md` |
| 241-04 | admin-contestants, admin-nomination-review, invitation-landing | +0 each | `241-04-SUMMARY.md`, `evidence/241-04-e2e.md` |
| 241-05 | admin-contestants, invitation-landing, admin-nomination-review | +0 each | `241-05-SUMMARY.md`, `evidence/241-05-e2e.md` |
| 241-06 | admin-nomination-review | +0 | `241-06-SUMMARY.md`, `evidence/241-06-e2e.md` |
| 241-07 | admin-contestants, admin-access (+ 118 chain projects) | +0 each | `241-07-SUMMARY.md`, `evidence/241-07-e2e.md` |
| 241-08 | admin-contestants, admin-nomination-review | +0 each | `241-08-SUMMARY.md`, `evidence/241-08-e2e.md` |
| 241-09 | **admin-a11y-scan (new project)** | **+14** | `241-09-SUMMARY.md`, `evidence/241-09-e2e.md` |
| 243-*, 244-* after `bc2547025` | — (planning files only) | 0 | `git log bc2547025..HEAD -- . ':!.planning'` |

Σ deltas = **+14**. Expected ADDED titles: the 14 `axe accessibility scan — admin-<name>` and `… (dark)` titles of `admin-a11y-scan` (seven names × light/dark). Expected REMOVED: none.

**Expected total: 1042** (1028 + 14), 139 projects. Expected failed 0, flaky 0, did not run 0, skipped 0 (the baseline has 0 skipped).

### Expected per-project counts

| Project | Baseline (`244-full`) | Delta | Expected |
|---------|-----------------------|-------|----------|
| a11y-smoke | 24 | +0 | 24 |
| admin-a11y-scan | 0 | +14 | 14 |
| admin-access | 17 | +0 | 17 |
| admin-account-flows | 25 | +0 | 25 |
| admin-contestants | 47 | +0 | 47 |
| admin-nomination-review | 47 | +0 | 47 |
| auth-service-contract | 2 | +0 | 2 |
| auth-setup | 2 | +0 | 2 |
| bank-auth | 14 | +0 | 14 |
| candidate-mail | 3 | +0 | 3 |
| client-error-reporting | 5 | +0 | 5 |
| cold-entry-dataroot | 3 | +0 | 3 |
| cold-entry-dataroot-contestant | 1 | +0 | 1 |
| contestant-a11y-scan | 45 | +0 | 45 |
| contestant-code-registration | 6 | +0 | 6 |
| contestant-email-registration | 17 | +0 | 17 |
| contestant-entity-selection | 48 | +0 | 48 |
| contestant-entry-phone | 67 | +0 | 67 |
| contestant-entry-scan | 45 | +0 | 45 |
| contestant-identity-provider | 48 | +0 | 48 |
| contestant-journey | 3 | +0 | 3 |
| contestant-password-recovery | 6 | +0 | 6 |
| contestant-terms-gate-phone | 2 | +0 | 2 |
| data-setup-admin-auth | 1 | +0 | 1 |
| data-setup-base | 1 | +0 | 1 |
| data-setup-contestant-journey | 1 | +0 | 1 |
| data-setup-entity-selection | 3 | +0 | 3 |
| data-setup-identity-provider | 1 | +0 | 1 |
| data-setup-passwordless-session | 1 | +0 | 1 |
| data-setup-perm-1e1cg1co | 1 | +0 | 1 |
| data-setup-perm-2e-asymmetric | 1 | +0 | 1 |
| data-setup-perm-2e-shared | 1 | +0 | 1 |
| data-setup-perm-access-disable | 1 | +0 | 1 |
| data-setup-perm-analytics-tracking | 1 | +0 | 1 |
| data-setup-perm-answers-locked | 1 | +0 | 1 |
| data-setup-perm-candidate-editing | 1 | +0 | 1 |
| data-setup-perm-closed-project | 1 | +0 | 1 |
| data-setup-perm-contestant-nominations | 1 | +0 | 1 |
| data-setup-perm-disable-allow-open | 1 | +0 | 1 |
| data-setup-perm-disable-election-1co | 1 | +0 | 1 |
| data-setup-perm-disable-election-2co | 1 | +0 | 1 |
| data-setup-perm-disjoint-1co | 1 | +0 | 1 |
| data-setup-perm-header-show-help | 1 | +0 | 1 |
| data-setup-perm-hide-all-nominations | 1 | +0 | 1 |
| data-setup-perm-hide-category-tags | 1 | +0 | 1 |
| data-setup-perm-hide-election-tags | 1 | +0 | 1 |
| data-setup-perm-hide-hero | 1 | +0 | 1 |
| data-setup-perm-hide-if-missing-answers | 1 | +0 | 1 |
| data-setup-perm-interactive-info | 1 | +0 | 1 |
| data-setup-perm-localisation-positive | 1 | +0 | 1 |
| data-setup-perm-missing-nominations | 1 | +0 | 1 |
| data-setup-perm-not-located-2e2cg | 1 | +0 | 1 |
| data-setup-perm-org-matching | 1 | +0 | 1 |
| data-setup-perm-organization-editing | 1 | +0 | 1 |
| data-setup-perm-per-app-notifications | 1 | +0 | 1 |
| data-setup-perm-question-video | 1 | +0 | 1 |
| data-setup-perm-show-feedback-survey | 1 | +0 | 1 |
| data-setup-perm-startfromcg | 1 | +0 | 1 |
| data-setup-perm-unnominated-entities | 1 | +0 | 1 |
| data-teardown-admin-access | 1 | +0 | 1 |
| data-teardown-base | 1 | +0 | 1 |
| data-teardown-contestant-journey | 1 | +0 | 1 |
| data-teardown-entity-selection | 1 | +0 | 1 |
| data-teardown-identity-provider | 1 | +0 | 1 |
| data-teardown-passwordless-session | 1 | +0 | 1 |
| data-teardown-perm-1e1cg1co | 1 | +0 | 1 |
| data-teardown-perm-2e-asymmetric | 1 | +0 | 1 |
| data-teardown-perm-2e-shared | 1 | +0 | 1 |
| data-teardown-perm-access-disable | 1 | +0 | 1 |
| data-teardown-perm-analytics-tracking | 1 | +0 | 1 |
| data-teardown-perm-answers-locked | 1 | +0 | 1 |
| data-teardown-perm-candidate-editing | 1 | +0 | 1 |
| data-teardown-perm-closed-project | 1 | +0 | 1 |
| data-teardown-perm-contestant-nominations | 1 | +0 | 1 |
| data-teardown-perm-disable-allow-open | 1 | +0 | 1 |
| data-teardown-perm-disable-election-1co | 1 | +0 | 1 |
| data-teardown-perm-disable-election-2co | 1 | +0 | 1 |
| data-teardown-perm-disjoint-1co | 1 | +0 | 1 |
| data-teardown-perm-header-show-help | 1 | +0 | 1 |
| data-teardown-perm-hide-all-nominations | 1 | +0 | 1 |
| data-teardown-perm-hide-category-tags | 1 | +0 | 1 |
| data-teardown-perm-hide-election-tags | 1 | +0 | 1 |
| data-teardown-perm-hide-hero | 1 | +0 | 1 |
| data-teardown-perm-hide-if-missing-answers | 1 | +0 | 1 |
| data-teardown-perm-interactive-info | 1 | +0 | 1 |
| data-teardown-perm-localisation-positive | 1 | +0 | 1 |
| data-teardown-perm-missing-nominations | 1 | +0 | 1 |
| data-teardown-perm-not-located-2e2cg | 1 | +0 | 1 |
| data-teardown-perm-org-matching | 1 | +0 | 1 |
| data-teardown-perm-organization-editing | 1 | +0 | 1 |
| data-teardown-perm-per-app-notifications | 1 | +0 | 1 |
| data-teardown-perm-question-video | 1 | +0 | 1 |
| data-teardown-perm-show-feedback-survey | 1 | +0 | 1 |
| data-teardown-perm-startfromcg | 1 | +0 | 1 |
| data-teardown-perm-unnominated-entities | 1 | +0 | 1 |
| eperm07-term-trigger | 1 | +0 | 1 |
| invitation-contract | 16 | +0 | 16 |
| invitation-landing | 8 | +0 | 8 |
| performance | 1 | +0 | 1 |
| perm-1e1cg1co | 1 | +0 | 1 |
| perm-2e-asymmetric | 1 | +0 | 1 |
| perm-2e-shared | 2 | +0 | 2 |
| perm-access-disable | 3 | +0 | 3 |
| perm-answers-locked | 6 | +0 | 6 |
| perm-candidate-editing | 37 | +0 | 37 |
| perm-closed-project | 22 | +0 | 22 |
| perm-contestant-nominations | 164 | +0 | 164 |
| perm-disable-allow-open | 3 | +0 | 3 |
| perm-disable-election-1co | 1 | +0 | 1 |
| perm-disable-election-2co | 1 | +0 | 1 |
| perm-disjoint-1co | 2 | +0 | 2 |
| perm-header-show-help | 1 | +0 | 1 |
| perm-hide-all-nominations | 1 | +0 | 1 |
| perm-hide-category-tags | 1 | +0 | 1 |
| perm-hide-election-tags | 1 | +0 | 1 |
| perm-hide-hero | 1 | +0 | 1 |
| perm-hide-if-missing-answers | 1 | +0 | 1 |
| perm-interactive-info | 4 | +0 | 4 |
| perm-localisation-positive | 2 | +0 | 2 |
| perm-missing-nominations | 1 | +0 | 1 |
| perm-not-located-2e2cg | 5 | +0 | 5 |
| perm-org-matching | 3 | +0 | 3 |
| perm-organization-editing | 47 | +0 | 47 |
| perm-per-app-notifications | 2 | +0 | 2 |
| perm-question-video | 4 | +0 | 4 |
| perm-show-feedback-survey | 6 | +0 | 6 |
| perm-startfromcg | 6 | +0 | 6 |
| perm-unnominated-entities | 76 | +0 | 76 |
| storage-cleanup | 3 | +0 | 3 |
| voter-alliance | 1 | +0 | 1 |
| voter-dark-mode | 1 | +0 | 1 |
| voter-journey | 3 | +0 | 3 |
| voter-journey-mobile | 1 | +0 | 1 |
| voter-locale-prefix | 3 | +0 | 3 |
| voter-nominations | 1 | +0 | 1 |
| voter-pageview-only | 1 | +0 | 1 |
| voter-portrait-cache | 1 | +0 | 1 |
| voter-prefs-tracking | 26 | +0 | 26 |
| voter-results-redraw | 5 | +0 | 5 |
