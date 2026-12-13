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

## The run

### `241-full` — interrupted, not evidence

`tests/e2e-runs/241-full` (HEAD `405d88855`, started 16:38Z, applied-versions line `verdict=OK`) was cut off at test 1028/1042 (the perm dataset teardowns). The session's container was restarted underneath it: the wrapper got SIGTERM, wrote `exit` 143 and no `results.json`, and no `summary.json` was derived. No `VOID-host-suspend.txt` was written, so it is not a void run. It is not a red run either: no test had failed or retried before the kill (no `✘` and no `retry #` in its output). It was killed partway, so it says nothing about the tree. The run was made again in full as `241-full-r2`. The tree was not changed between the two runs.

Bringing the stack back after the restart: `openvaa-stack-up` (under the stack lock) failed twice on `supabase_rest`'s health check. PostgREST at 172.18.0.9 timed out connecting to the db at 172.18.0.2, while every other container reached it. The cause was a raw-table rule left over from a Docker bridge that no longer existed, `-A PREROUTING -d 172.18.0.9/32 ! -i br-c897b01b77d0 -j DROP`, which dropped all traffic to that address. That one rule was deleted (`iptables -t raw -D …`), the third stack-up succeeded, and every remaining raw rule names the current bridge. This was an environment fault; no repository file changed.

### `241-full-r2` — the phase's full run

| Field | Value |
|-------|-------|
| Run dir | `/home/user/wt-241/tests/e2e-runs/241-full-r2` |
| HEAD | `405d88855df754bad619b2bd66b4c0dbbdbd4a03` (= the expectation commit; its only difference from `8602d60b6` is `.planning/` files) |
| Applied versions (hold) | `2026-12-13T18:06:29Z HEAD=405d88855 run=241-full-r2 applied=00001..00029 verdict=OK` |
| Wrapper exit (`summary.json` `wrapperExit`) | 0; no `VOID-host-suspend.txt` |
| Counts | total 1042, passed 1042, failed 0, flaky 0, skipped 0, did not run 0 |
| Wall clock | 53.4 min (3 workers, `E2E_SLOW_HOST=1`); stack restore: ok |
| Projects | 139 |

**Total 1042 = Expected total 1042.**

### Title pins

`node P241/scripts/project-pins.mjs tests/e2e-runs/241-full-r2 <all 139 projects> --baseline /home/user/wt-244/tests/e2e-runs/244-full` → exit 0. The only non-zero delta is `admin-a11y-scan: +14`, and REMOVED is empty. ADDED holds exactly the 14 titles the delta table accounts for:

```
utils/themedAxeScans.ts › axe accessibility scan — admin-argument-condensation
utils/themedAxeScans.ts › axe accessibility scan — admin-argument-condensation (dark)
utils/themedAxeScans.ts › axe accessibility scan — admin-contestant-page
utils/themedAxeScans.ts › axe accessibility scan — admin-contestant-page (dark)
utils/themedAxeScans.ts › axe accessibility scan — admin-contestants-list
utils/themedAxeScans.ts › axe accessibility scan — admin-contestants-list (dark)
utils/themedAxeScans.ts › axe accessibility scan — admin-home
utils/themedAxeScans.ts › axe accessibility scan — admin-home (dark)
utils/themedAxeScans.ts › axe accessibility scan — admin-jobs
utils/themedAxeScans.ts › axe accessibility scan — admin-jobs (dark)
utils/themedAxeScans.ts › axe accessibility scan — admin-pending-tasks
utils/themedAxeScans.ts › axe accessibility scan — admin-pending-tasks (dark)
utils/themedAxeScans.ts › axe accessibility scan — admin-question-info
utils/themedAxeScans.ts › axe accessibility scan — admin-question-info (dark)
```

The same command with `--baseline /home/user/wt-243/tests/e2e-runs/243-full` gives the identical result (exit 0, the same 14 ADDED, none REMOVED, `admin-a11y-scan +14` the only non-zero delta).

### Per-project reconciliation (139 projects, every row matches)

| Project | `244-full` | `243-full` | Delta | Expected | `241-full-r2` passed/total | Match |
|---------|-----------|-----------|-------|----------|------------------------------|-------|
| a11y-smoke | 24 | 24 | +0 | 24 | 24/24 | yes |
| admin-a11y-scan | 0 | 0 | +14 | 14 | 14/14 | yes |
| admin-access | 17 | 17 | +0 | 17 | 17/17 | yes |
| admin-account-flows | 25 | 25 | +0 | 25 | 25/25 | yes |
| admin-contestants | 47 | 47 | +0 | 47 | 47/47 | yes |
| admin-nomination-review | 47 | 47 | +0 | 47 | 47/47 | yes |
| auth-service-contract | 2 | 2 | +0 | 2 | 2/2 | yes |
| auth-setup | 2 | 2 | +0 | 2 | 2/2 | yes |
| bank-auth | 14 | 14 | +0 | 14 | 14/14 | yes |
| candidate-mail | 3 | 3 | +0 | 3 | 3/3 | yes |
| client-error-reporting | 5 | 5 | +0 | 5 | 5/5 | yes |
| cold-entry-dataroot | 3 | 3 | +0 | 3 | 3/3 | yes |
| cold-entry-dataroot-contestant | 1 | 1 | +0 | 1 | 1/1 | yes |
| contestant-a11y-scan | 45 | 45 | +0 | 45 | 45/45 | yes |
| contestant-code-registration | 6 | 6 | +0 | 6 | 6/6 | yes |
| contestant-email-registration | 17 | 17 | +0 | 17 | 17/17 | yes |
| contestant-entity-selection | 48 | 48 | +0 | 48 | 48/48 | yes |
| contestant-entry-phone | 67 | 67 | +0 | 67 | 67/67 | yes |
| contestant-entry-scan | 45 | 45 | +0 | 45 | 45/45 | yes |
| contestant-identity-provider | 48 | 48 | +0 | 48 | 48/48 | yes |
| contestant-journey | 3 | 3 | +0 | 3 | 3/3 | yes |
| contestant-password-recovery | 6 | 6 | +0 | 6 | 6/6 | yes |
| contestant-terms-gate-phone | 2 | 2 | +0 | 2 | 2/2 | yes |
| data-setup-admin-auth | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-base | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-contestant-journey | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-entity-selection | 3 | 3 | +0 | 3 | 3/3 | yes |
| data-setup-identity-provider | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-passwordless-session | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-1e1cg1co | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-2e-asymmetric | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-2e-shared | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-access-disable | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-analytics-tracking | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-answers-locked | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-candidate-editing | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-closed-project | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-contestant-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-disable-allow-open | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-disable-election-1co | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-disable-election-2co | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-disjoint-1co | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-header-show-help | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-hide-all-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-hide-category-tags | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-hide-election-tags | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-hide-hero | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-hide-if-missing-answers | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-interactive-info | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-localisation-positive | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-missing-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-not-located-2e2cg | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-org-matching | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-organization-editing | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-per-app-notifications | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-question-video | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-show-feedback-survey | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-startfromcg | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-setup-perm-unnominated-entities | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-admin-access | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-base | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-contestant-journey | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-entity-selection | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-identity-provider | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-passwordless-session | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-1e1cg1co | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-2e-asymmetric | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-2e-shared | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-access-disable | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-analytics-tracking | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-answers-locked | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-candidate-editing | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-closed-project | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-contestant-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-disable-allow-open | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-disable-election-1co | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-disable-election-2co | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-disjoint-1co | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-header-show-help | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-hide-all-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-hide-category-tags | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-hide-election-tags | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-hide-hero | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-hide-if-missing-answers | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-interactive-info | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-localisation-positive | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-missing-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-not-located-2e2cg | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-org-matching | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-organization-editing | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-per-app-notifications | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-question-video | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-show-feedback-survey | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-startfromcg | 1 | 1 | +0 | 1 | 1/1 | yes |
| data-teardown-perm-unnominated-entities | 1 | 1 | +0 | 1 | 1/1 | yes |
| eperm07-term-trigger | 1 | 1 | +0 | 1 | 1/1 | yes |
| invitation-contract | 16 | 16 | +0 | 16 | 16/16 | yes |
| invitation-landing | 8 | 8 | +0 | 8 | 8/8 | yes |
| performance | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-1e1cg1co | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-2e-asymmetric | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-2e-shared | 2 | 2 | +0 | 2 | 2/2 | yes |
| perm-access-disable | 3 | 3 | +0 | 3 | 3/3 | yes |
| perm-answers-locked | 6 | 6 | +0 | 6 | 6/6 | yes |
| perm-candidate-editing | 37 | 37 | +0 | 37 | 37/37 | yes |
| perm-closed-project | 22 | 22 | +0 | 22 | 22/22 | yes |
| perm-contestant-nominations | 164 | 164 | +0 | 164 | 164/164 | yes |
| perm-disable-allow-open | 3 | 3 | +0 | 3 | 3/3 | yes |
| perm-disable-election-1co | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-disable-election-2co | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-disjoint-1co | 2 | 2 | +0 | 2 | 2/2 | yes |
| perm-header-show-help | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-hide-all-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-hide-category-tags | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-hide-election-tags | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-hide-hero | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-hide-if-missing-answers | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-interactive-info | 4 | 4 | +0 | 4 | 4/4 | yes |
| perm-localisation-positive | 2 | 2 | +0 | 2 | 2/2 | yes |
| perm-missing-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| perm-not-located-2e2cg | 5 | 5 | +0 | 5 | 5/5 | yes |
| perm-org-matching | 3 | 3 | +0 | 3 | 3/3 | yes |
| perm-organization-editing | 47 | 47 | +0 | 47 | 47/47 | yes |
| perm-per-app-notifications | 2 | 2 | +0 | 2 | 2/2 | yes |
| perm-question-video | 4 | 4 | +0 | 4 | 4/4 | yes |
| perm-show-feedback-survey | 6 | 6 | +0 | 6 | 6/6 | yes |
| perm-startfromcg | 6 | 6 | +0 | 6 | 6/6 | yes |
| perm-unnominated-entities | 76 | 76 | +0 | 76 | 76/76 | yes |
| storage-cleanup | 3 | 3 | +0 | 3 | 3/3 | yes |
| voter-alliance | 1 | 1 | +0 | 1 | 1/1 | yes |
| voter-dark-mode | 1 | 1 | +0 | 1 | 1/1 | yes |
| voter-journey | 3 | 3 | +0 | 3 | 3/3 | yes |
| voter-journey-mobile | 1 | 1 | +0 | 1 | 1/1 | yes |
| voter-locale-prefix | 3 | 3 | +0 | 3 | 3/3 | yes |
| voter-nominations | 1 | 1 | +0 | 1 | 1/1 | yes |
| voter-pageview-only | 1 | 1 | +0 | 1 | 1/1 | yes |
| voter-portrait-cache | 1 | 1 | +0 | 1 | 1/1 | yes |
| voter-prefs-tracking | 26 | 26 | +0 | 26 | 26/26 | yes |
| voter-results-redraw | 5 | 5 | +0 | 5 | 5/5 | yes |

## Admin App page inventory

`find apps/frontend/src/routes/admin -name '+page.svelte' | sort`: 11 pages. Every one maps to passing scans of `241-full-r2`, in light and dark:

| Page | Scan entries (project) | Result in `241-full-r2` |
|------|------------------------|-------------------------|
| `admin/(protected)/+page.svelte` | `admin-home` (admin-a11y-scan) | passed ×2 |
| `admin/(protected)/argument-condensation/+page.svelte` | `admin-argument-condensation` (admin-a11y-scan) | passed ×2 |
| `admin/(protected)/contestants/+page.svelte` | `admin-contestants-list` (admin-a11y-scan); `admin-contestants-list-candidates`, `-parties`, `-no-result` (admin-contestants) | passed ×8 |
| `admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte` | `admin-contestant-page` (admin-a11y-scan, admin-contestants); its dialogs `admin-contestant-confirm-dialog`, `-copy-link-dialog`, `-detach-dialog` (admin-contestants); `admin-contestant-nominations-panel`, `-nomination-confirm-prompt` (admin-nomination-review) | passed ×14 |
| `admin/(protected)/jobs/+page.svelte` | `admin-jobs` (admin-a11y-scan) | passed ×2 |
| `admin/(protected)/pending-tasks/+page.svelte` | `admin-pending-tasks` (admin-a11y-scan); `admin-pending-tasks-result`, `-no-result`, `-selection`, `-bulk-reject`, `-resolve-dialog`, `-merge-dialog`, `-create-party-dialog`, `-name-approve`, `-name-reject` (admin-nomination-review) | passed ×20 |
| `admin/(protected)/question-info/+page.svelte` | `admin-question-info` (admin-a11y-scan) | passed ×2 |
| `admin/login/+page.svelte` | `admin-login` (admin-account-flows) | passed ×2 |
| `admin/forgot-password/+page.svelte` | `admin-forgot-password` (admin-account-flows) | passed ×2 |
| `admin/email-sent/+page.svelte` | `admin-email-sent` (admin-account-flows) | passed ×2 |
| `admin/password-reset/+page.svelte` | `admin-password-reset` (admin-account-flows) | passed ×2 |
| set-password gate (rendered in place of the protected home, no own `+page.svelte`) | `admin-set-password` (admin-account-flows) | passed ×2 |

The scan names come from `tests/tests/specs/admin/admin-a11y-scan.spec.ts` and `admin-account-flows.spec.ts`. The results were read from `tests/e2e-runs/241-full-r2/results.json` (status `expected`, every result `passed`).

## U-13 disposition (from `evidence/241-09-bundle.md`)

Phase 240 adopted no external library, so the clause "an external library is importable only from `lib/admin/components/**`, with a lint rule refusing it elsewhere" is vacuous. No rule was added. The evidence that nothing external entered:

- `bits-ui`: 0 files in the voter closure, in all client JS and in all client CSS of the A (pre-phase), B (catalogue only) and HEAD production builds.
- Kit markers (`max-h-[50vh]`, `items-start border-s-4`, `rounded-box border-s-4`): 0 in the voter-closure files of A and HEAD. Positive control: HEAD's admin-only files hold `max-h-[50vh]` ×1 and `items-start border-s-4` ×1, and A's hold 0.
- Voter closure: B − A = +4,344 raw / +1,341 gzip (the compiled message catalogue alone); HEAD − B = +241 raw / −259 gzip (the shared Svelte runtime chunk's customizable-`<select>` support +314; the rest is renamed bindings); HEAD − A = +4,585 raw / +1,082 gzip. Admin-only JS HEAD − A = +11,206 raw / +3,878 gzip.
- `app.css` HEAD − A = −718 raw / −44 gzip (B − A = 0).

The operator may instead ask for the pre-emptive ban: a `no-restricted-imports` entry on `bits-ui`, spread into the existing arrays of `apps/frontend/eslint.config.mjs`, with a negative control.

### UI-SPEC options not applied (operator-overrulable)

- **U-18**: retexting the dialog confirm labels and Pending tasks' "Apply". This is recorded only, and is not applied without the operator's confirmation. The jobs ConfirmDialogs keep `common.continue`, and the contestant dialogs keep their page-owned labels.
- **U-19**: rewording the jobs failure copy (`adminApp.jobs.abortAllFailed` / `abortJobFailed`). This is recorded only, and is not applied without the operator's confirmation.
- **U-08 wiring**: `admin-a11y-scan` runs under its own admin persona (`e2e-admin-a11y-scan-` prefix), with `data-setup-base` as its only dependency, an empty stored session and membership in `PERM_CHAIN_ANCHOR`, instead of the `data-setup-admin-auth` stored session, which waits for the whole perm chain.

## Verdict

`241-full-r2` is complete, not void and green: wrapper exit 0, 1042/1042, failed 0, flaky 0, did not run 0, skipped 0. That equals the committed Expected total of 1042. All 139 projects reconcile with `244-full` (and `243-full`) plus the one recorded delta, `admin-a11y-scan +14`. ADDED is exactly those 14 titles, and REMOVED is empty. Summed phase delta: **+14**.

Last full run on record: 241-full (1042/1042) at 405d88855, run directory `tests/e2e-runs/241-full-r2` (the complete run of the `241-full` series).
