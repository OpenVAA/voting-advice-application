# Restack on akita-ship-wip: expected full E2E run

Written before the full run, at the head that follows the merge commit `0b56b57c9`
(`2837d4457` feat/admin-content-editing + `42560169a` origin/akita-ship-wip, merge base `146c14b1d`).

## Method

The akita run directory is not available here, so each side's test set is taken from Playwright's own
listing (`playwright test -c ./tests/playwright.config.ts ./tests --grep-invert @probe --list --reporter=json`,
the selection `test:e2e` and the wrapper run) at four trees: the merge base, akita's tip, this branch's tip
and the merged tree. The listing at this branch's tip equals, title for title and project for project, the
1042 tests of this branch's last full run (`241-full-r3`, 1042 passed), and akita's listing gives 1029,
the count akita's last full run reported.

Expected = merge base, minus the tests each side removed, plus the tests each side added (title sets per
project). The merged tree's listing equals that expectation exactly: no test is in one and not the other.

- akita, relative to the merge base: 8 added, 6 removed (net +2):
  - a11y-smoke +2: `elections-selector-unselected` (light, dark).
  - admin-contestants: the detach scan renamed `admin-contestant-detach-dialog` -> `admin-contestant-detach-prompt`
    (light, dark), net 0.
  - contestant-a11y-scan +1: the compact open-answer placeholder contrast test.
  - contestant-entity-selection: two titles reworded, net 0.
  - perm-access-disable -1: `voterApp disabled: / + /elections show maintenance; /contestant available` removed.
  - perm-candidate-editing: the autosave choice test reworded (`is stored at once, with the open answer kept`), net 0.
- this branch, relative to the merge base: 15 added, 0 removed:
  - admin-a11y-scan +14: the new project (admin-home, admin-contestants-list, admin-contestant-page,
    admin-pending-tasks, admin-jobs, admin-argument-condensation, admin-question-info; light and dark).
  - admin-contestants +1: `menu: the admin menu names the jobs page in the admin's locale and offers no
    factor-analysis link`.

**Expected total: 1027 + 2 + 15 = 1044**, every one passed: 0 failed, 0 flaky, 0 skipped, 0 did not run.

## Per project

| project | merge base | akita | branch (241-full-r3) | expected after merge |
|---|---:|---:|---:|---:|
| a11y-smoke | 24 | 26 | 24 | 26 |
| admin-a11y-scan | 0 | 0 | 14 | 14 |
| admin-access | 17 | 17 | 17 | 17 |
| admin-account-flows | 25 | 25 | 25 | 25 |
| admin-contestants | 46 | 46 | 47 | 47 |
| admin-nomination-review | 47 | 47 | 47 | 47 |
| auth-service-contract | 2 | 2 | 2 | 2 |
| auth-setup | 2 | 2 | 2 | 2 |
| bank-auth | 14 | 14 | 14 | 14 |
| candidate-mail | 3 | 3 | 3 | 3 |
| client-error-reporting | 5 | 5 | 5 | 5 |
| cold-entry-dataroot | 3 | 3 | 3 | 3 |
| cold-entry-dataroot-contestant | 1 | 1 | 1 | 1 |
| contestant-a11y-scan | 45 | 46 | 45 | 46 |
| contestant-code-registration | 6 | 6 | 6 | 6 |
| contestant-email-registration | 17 | 17 | 17 | 17 |
| contestant-entity-selection | 48 | 48 | 48 | 48 |
| contestant-entry-phone | 67 | 67 | 67 | 67 |
| contestant-entry-scan | 45 | 45 | 45 | 45 |
| contestant-identity-provider | 48 | 48 | 48 | 48 |
| contestant-journey | 3 | 3 | 3 | 3 |
| contestant-password-recovery | 6 | 6 | 6 | 6 |
| contestant-terms-gate-phone | 2 | 2 | 2 | 2 |
| data-setup-admin-auth | 1 | 1 | 1 | 1 |
| data-setup-base | 1 | 1 | 1 | 1 |
| data-setup-contestant-journey | 1 | 1 | 1 | 1 |
| data-setup-entity-selection | 3 | 3 | 3 | 3 |
| data-setup-identity-provider | 1 | 1 | 1 | 1 |
| data-setup-passwordless-session | 1 | 1 | 1 | 1 |
| data-setup-perm-1e1cg1co | 1 | 1 | 1 | 1 |
| data-setup-perm-2e-asymmetric | 1 | 1 | 1 | 1 |
| data-setup-perm-2e-shared | 1 | 1 | 1 | 1 |
| data-setup-perm-access-disable | 1 | 1 | 1 | 1 |
| data-setup-perm-analytics-tracking | 1 | 1 | 1 | 1 |
| data-setup-perm-answers-locked | 1 | 1 | 1 | 1 |
| data-setup-perm-candidate-editing | 1 | 1 | 1 | 1 |
| data-setup-perm-closed-project | 1 | 1 | 1 | 1 |
| data-setup-perm-contestant-nominations | 1 | 1 | 1 | 1 |
| data-setup-perm-disable-allow-open | 1 | 1 | 1 | 1 |
| data-setup-perm-disable-election-1co | 1 | 1 | 1 | 1 |
| data-setup-perm-disable-election-2co | 1 | 1 | 1 | 1 |
| data-setup-perm-disjoint-1co | 1 | 1 | 1 | 1 |
| data-setup-perm-header-show-help | 1 | 1 | 1 | 1 |
| data-setup-perm-hide-all-nominations | 1 | 1 | 1 | 1 |
| data-setup-perm-hide-category-tags | 1 | 1 | 1 | 1 |
| data-setup-perm-hide-election-tags | 1 | 1 | 1 | 1 |
| data-setup-perm-hide-hero | 1 | 1 | 1 | 1 |
| data-setup-perm-hide-if-missing-answers | 1 | 1 | 1 | 1 |
| data-setup-perm-interactive-info | 1 | 1 | 1 | 1 |
| data-setup-perm-localisation-positive | 1 | 1 | 1 | 1 |
| data-setup-perm-missing-nominations | 1 | 1 | 1 | 1 |
| data-setup-perm-not-located-2e2cg | 1 | 1 | 1 | 1 |
| data-setup-perm-org-matching | 1 | 1 | 1 | 1 |
| data-setup-perm-organization-editing | 1 | 1 | 1 | 1 |
| data-setup-perm-per-app-notifications | 1 | 1 | 1 | 1 |
| data-setup-perm-question-video | 1 | 1 | 1 | 1 |
| data-setup-perm-show-feedback-survey | 1 | 1 | 1 | 1 |
| data-setup-perm-startfromcg | 1 | 1 | 1 | 1 |
| data-setup-perm-unnominated-entities | 1 | 1 | 1 | 1 |
| data-teardown-admin-access | 1 | 1 | 1 | 1 |
| data-teardown-base | 1 | 1 | 1 | 1 |
| data-teardown-contestant-journey | 1 | 1 | 1 | 1 |
| data-teardown-entity-selection | 1 | 1 | 1 | 1 |
| data-teardown-identity-provider | 1 | 1 | 1 | 1 |
| data-teardown-passwordless-session | 1 | 1 | 1 | 1 |
| data-teardown-perm-1e1cg1co | 1 | 1 | 1 | 1 |
| data-teardown-perm-2e-asymmetric | 1 | 1 | 1 | 1 |
| data-teardown-perm-2e-shared | 1 | 1 | 1 | 1 |
| data-teardown-perm-access-disable | 1 | 1 | 1 | 1 |
| data-teardown-perm-analytics-tracking | 1 | 1 | 1 | 1 |
| data-teardown-perm-answers-locked | 1 | 1 | 1 | 1 |
| data-teardown-perm-candidate-editing | 1 | 1 | 1 | 1 |
| data-teardown-perm-closed-project | 1 | 1 | 1 | 1 |
| data-teardown-perm-contestant-nominations | 1 | 1 | 1 | 1 |
| data-teardown-perm-disable-allow-open | 1 | 1 | 1 | 1 |
| data-teardown-perm-disable-election-1co | 1 | 1 | 1 | 1 |
| data-teardown-perm-disable-election-2co | 1 | 1 | 1 | 1 |
| data-teardown-perm-disjoint-1co | 1 | 1 | 1 | 1 |
| data-teardown-perm-header-show-help | 1 | 1 | 1 | 1 |
| data-teardown-perm-hide-all-nominations | 1 | 1 | 1 | 1 |
| data-teardown-perm-hide-category-tags | 1 | 1 | 1 | 1 |
| data-teardown-perm-hide-election-tags | 1 | 1 | 1 | 1 |
| data-teardown-perm-hide-hero | 1 | 1 | 1 | 1 |
| data-teardown-perm-hide-if-missing-answers | 1 | 1 | 1 | 1 |
| data-teardown-perm-interactive-info | 1 | 1 | 1 | 1 |
| data-teardown-perm-localisation-positive | 1 | 1 | 1 | 1 |
| data-teardown-perm-missing-nominations | 1 | 1 | 1 | 1 |
| data-teardown-perm-not-located-2e2cg | 1 | 1 | 1 | 1 |
| data-teardown-perm-org-matching | 1 | 1 | 1 | 1 |
| data-teardown-perm-organization-editing | 1 | 1 | 1 | 1 |
| data-teardown-perm-per-app-notifications | 1 | 1 | 1 | 1 |
| data-teardown-perm-question-video | 1 | 1 | 1 | 1 |
| data-teardown-perm-show-feedback-survey | 1 | 1 | 1 | 1 |
| data-teardown-perm-startfromcg | 1 | 1 | 1 | 1 |
| data-teardown-perm-unnominated-entities | 1 | 1 | 1 | 1 |
| eperm07-term-trigger | 1 | 1 | 1 | 1 |
| invitation-contract | 16 | 16 | 16 | 16 |
| invitation-landing | 8 | 8 | 8 | 8 |
| performance | 1 | 1 | 1 | 1 |
| perm-1e1cg1co | 1 | 1 | 1 | 1 |
| perm-2e-asymmetric | 1 | 1 | 1 | 1 |
| perm-2e-shared | 2 | 2 | 2 | 2 |
| perm-access-disable | 3 | 2 | 3 | 2 |
| perm-answers-locked | 6 | 6 | 6 | 6 |
| perm-candidate-editing | 37 | 37 | 37 | 37 |
| perm-closed-project | 22 | 22 | 22 | 22 |
| perm-contestant-nominations | 164 | 164 | 164 | 164 |
| perm-disable-allow-open | 3 | 3 | 3 | 3 |
| perm-disable-election-1co | 1 | 1 | 1 | 1 |
| perm-disable-election-2co | 1 | 1 | 1 | 1 |
| perm-disjoint-1co | 2 | 2 | 2 | 2 |
| perm-header-show-help | 1 | 1 | 1 | 1 |
| perm-hide-all-nominations | 1 | 1 | 1 | 1 |
| perm-hide-category-tags | 1 | 1 | 1 | 1 |
| perm-hide-election-tags | 1 | 1 | 1 | 1 |
| perm-hide-hero | 1 | 1 | 1 | 1 |
| perm-hide-if-missing-answers | 1 | 1 | 1 | 1 |
| perm-interactive-info | 4 | 4 | 4 | 4 |
| perm-localisation-positive | 2 | 2 | 2 | 2 |
| perm-missing-nominations | 1 | 1 | 1 | 1 |
| perm-not-located-2e2cg | 5 | 5 | 5 | 5 |
| perm-org-matching | 3 | 3 | 3 | 3 |
| perm-organization-editing | 47 | 47 | 47 | 47 |
| perm-per-app-notifications | 2 | 2 | 2 | 2 |
| perm-question-video | 4 | 4 | 4 | 4 |
| perm-show-feedback-survey | 6 | 6 | 6 | 6 |
| perm-startfromcg | 6 | 6 | 6 | 6 |
| perm-unnominated-entities | 76 | 76 | 76 | 76 |
| storage-cleanup | 3 | 3 | 3 | 3 |
| voter-alliance | 1 | 1 | 1 | 1 |
| voter-dark-mode | 1 | 1 | 1 | 1 |
| voter-journey | 3 | 3 | 3 | 3 |
| voter-journey-mobile | 1 | 1 | 1 | 1 |
| voter-locale-prefix | 3 | 3 | 3 | 3 |
| voter-nominations | 1 | 1 | 1 | 1 |
| voter-pageview-only | 1 | 1 | 1 | 1 |
| voter-portrait-cache | 1 | 1 | 1 | 1 |
| voter-prefs-tracking | 26 | 26 | 26 | 26 |
| voter-results-redraw | 5 | 5 | 5 | 5 |
| **total** | 1027 | 1029 | 1042 | 1044 |
