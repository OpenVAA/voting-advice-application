# 245-14 — The phase's full run `245-full`

## Expectation (committed before the run)

### Baseline

Baseline: restack-full

- Run directory: `/home/user/wt-245/tests/e2e-runs/restack-full` (its summary also committed as `.planning/workstreams/admin-content/restack/restack-full.summary.json`).
- Total 1044 (`counts.passed` 1044; the sum of `byProject[*].total` is 1044, setup and teardown projects included). 0 failed, 0 flaky, 0 skipped, 0 did not run.

### Review-session deltas (from `245-baseline.md` § Review-session deltas)

| Project | Delta |
|---------|-------|
| admin-access | 0 |
| admin-contestants | 0 |
| a11y-smoke | 0 |
| admin-a11y-scan | 0 |

### Plan deltas, 245-01 … 245-14

| Plan | admin-questions | admin-a11y-scan | Other projects | Source |
|------|-----------------|-----------------|----------------|--------|
| 245-01 | 0 | 0 | 0 | `245-baseline.md` § 245-01 gates (no route, spec or fixture) |
| 245-02 | 0 | 0 | 0 | `245-02-SUMMARY.md` (no E2E run; no spec or fixture) |
| 245-03 | 0 | 0 | 0 (admin-contestants 47 → 47) | `evidence/245-03-e2e.md` |
| 245-04 | (planned +2, made actual in 245-07) | 0 | 0 | `evidence/245-04-e2e.md` |
| 245-05 | 0 | 0 | 0 | `245-05-SUMMARY.md` (no E2E run) |
| 245-06 | (planned +2 and a11y +2, made actual in 245-07) | (planned) | 0 | `evidence/245-06-e2e.md` |
| 245-07 | +4 | +2 | 0 (voter-journey 3 → 3) | `evidence/245-07-e2e.md` § Deltas |
| 245-08 | +9 | 0 | 0 (voter-journey 0) | `evidence/245-08-e2e.md` § Deltas |
| 245-09 | +11 | 0 | 0 | `evidence/245-09-e2e.md` § Deltas |
| 245-10 | 0 | 0 | 0 | `evidence/245-10-e2e.md` § Deltas |
| 245-11 | +7 | 0 | 0 | `evidence/245-11-e2e.md` § Deltas |
| 245-12 | 0 | 0 | 0 | `245-12-SUMMARY.md` (no E2E run; no spec or fixture) |
| 245-13 | +9 | 0 | 0 (admin-contestants 0, voter-journey 0) | `evidence/245-13-e2e.md` § Deltas |
| 245-14 | +2 (`menu:`, `home:`) | 0 | 0 | this plan, Task 1 |
| **Sum** | **+42** | **+2** | **0** | |

`admin-questions` is a new project (absent from restack-full, 0 there): 4 + 9 + 11 + 7 + 9 + 2 = 42. `admin-a11y-scan`: 14 + 0 + 2 = 16.

### Expected

Every other project keeps its restack-full `byProject` total. `245-14-expected.json` holds one key per restack-full project plus `admin-questions` (140 keys) and `total`, the sum of the 140 values.

Expected: 1088

1088 = 1044 + 0 (review-session deltas) + 42 + 2, the number the plans projected. The recorded per-plan deltas match the plans' projection exactly (245-10 and 245-12 added no test, as planned), so there is no difference to explain.

## Verdict (after the run)

### The run

- Run directory: `/home/user/wt-245/tests/e2e-runs/245-full` (git-ignored), through `scripts/e2e-hold.sh 245-full` in one hold of the stack lock.
- HEAD `fc16f81ce` (code as of `168c454a7`; the two later commits are evidence only). Applied versions `00001`…`00036`, `verdict=OK` (`245-applied-versions.txt`, 2026-12-14T15:14:46Z).
- Wrapper exit 0; not void (no `VOID-host-suspend.txt`, `void: null`); restore ok. Wall clock 64.2 min (`E2E_SLOW_HOST=1`).
- `counts`: total 1088, passed 1088, failed 0, flaky 0, skipped 0, did not run 0. **1088 = Expected.**
- Every project of `245-14-expected.json` (140) has `byProject[p].total` = `byProject[p].passed` = its expected value (node check over both files: no mismatch).
- `project-pins.mjs tests/e2e-runs/245-full <the 140 projects, generated from the JSON> --baseline tests/e2e-runs/restack-full`: exit 0, `verdict: OK`. Non-zero deltas only on `admin-questions` (+42) and `admin-a11y-scan` (+2). ADDED 44 titles, exactly this phase's: the 26 `admin-questions.spec.ts` tests and 16 themed scans of `admin-questions`, and the `admin-questions-list` light and dark scans of `admin-a11y-scan`. REMOVED 0.
- First attempt; no rerun was needed.

### Per-project table against the baseline

| Project | restack-full | Expected | 245-full total / passed | Delta |
|---|---|---|---|---|
| a11y-smoke | 26 | 26 | 26 / 26 | 0 |
| admin-a11y-scan | 14 | 16 | 16 / 16 | +2 |
| admin-access | 17 | 17 | 17 / 17 | 0 |
| admin-account-flows | 25 | 25 | 25 / 25 | 0 |
| admin-contestants | 47 | 47 | 47 / 47 | 0 |
| admin-nomination-review | 47 | 47 | 47 / 47 | 0 |
| admin-questions | 0 | 42 | 42 / 42 | +42 |
| auth-service-contract | 2 | 2 | 2 / 2 | 0 |
| auth-setup | 2 | 2 | 2 / 2 | 0 |
| bank-auth | 14 | 14 | 14 / 14 | 0 |
| candidate-mail | 3 | 3 | 3 / 3 | 0 |
| client-error-reporting | 5 | 5 | 5 / 5 | 0 |
| cold-entry-dataroot | 3 | 3 | 3 / 3 | 0 |
| cold-entry-dataroot-contestant | 1 | 1 | 1 / 1 | 0 |
| contestant-a11y-scan | 46 | 46 | 46 / 46 | 0 |
| contestant-code-registration | 6 | 6 | 6 / 6 | 0 |
| contestant-email-registration | 17 | 17 | 17 / 17 | 0 |
| contestant-entity-selection | 48 | 48 | 48 / 48 | 0 |
| contestant-entry-phone | 67 | 67 | 67 / 67 | 0 |
| contestant-entry-scan | 45 | 45 | 45 / 45 | 0 |
| contestant-identity-provider | 48 | 48 | 48 / 48 | 0 |
| contestant-journey | 3 | 3 | 3 / 3 | 0 |
| contestant-password-recovery | 6 | 6 | 6 / 6 | 0 |
| contestant-terms-gate-phone | 2 | 2 | 2 / 2 | 0 |
| data-setup-admin-auth | 1 | 1 | 1 / 1 | 0 |
| data-setup-base | 1 | 1 | 1 / 1 | 0 |
| data-setup-contestant-journey | 1 | 1 | 1 / 1 | 0 |
| data-setup-entity-selection | 3 | 3 | 3 / 3 | 0 |
| data-setup-identity-provider | 1 | 1 | 1 / 1 | 0 |
| data-setup-passwordless-session | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-1e1cg1co | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-2e-asymmetric | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-2e-shared | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-access-disable | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-analytics-tracking | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-answers-locked | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-candidate-editing | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-closed-project | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-contestant-nominations | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-disable-allow-open | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-disable-election-1co | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-disable-election-2co | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-disjoint-1co | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-header-show-help | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-hide-all-nominations | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-hide-category-tags | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-hide-election-tags | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-hide-hero | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-hide-if-missing-answers | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-interactive-info | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-localisation-positive | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-missing-nominations | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-not-located-2e2cg | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-org-matching | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-organization-editing | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-per-app-notifications | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-question-video | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-show-feedback-survey | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-startfromcg | 1 | 1 | 1 / 1 | 0 |
| data-setup-perm-unnominated-entities | 1 | 1 | 1 / 1 | 0 |
| data-teardown-admin-access | 1 | 1 | 1 / 1 | 0 |
| data-teardown-base | 1 | 1 | 1 / 1 | 0 |
| data-teardown-contestant-journey | 1 | 1 | 1 / 1 | 0 |
| data-teardown-entity-selection | 1 | 1 | 1 / 1 | 0 |
| data-teardown-identity-provider | 1 | 1 | 1 / 1 | 0 |
| data-teardown-passwordless-session | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-1e1cg1co | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-2e-asymmetric | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-2e-shared | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-access-disable | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-analytics-tracking | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-answers-locked | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-candidate-editing | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-closed-project | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-contestant-nominations | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-disable-allow-open | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-disable-election-1co | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-disable-election-2co | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-disjoint-1co | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-header-show-help | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-hide-all-nominations | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-hide-category-tags | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-hide-election-tags | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-hide-hero | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-hide-if-missing-answers | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-interactive-info | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-localisation-positive | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-missing-nominations | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-not-located-2e2cg | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-org-matching | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-organization-editing | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-per-app-notifications | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-question-video | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-show-feedback-survey | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-startfromcg | 1 | 1 | 1 / 1 | 0 |
| data-teardown-perm-unnominated-entities | 1 | 1 | 1 / 1 | 0 |
| eperm07-term-trigger | 1 | 1 | 1 / 1 | 0 |
| invitation-contract | 16 | 16 | 16 / 16 | 0 |
| invitation-landing | 8 | 8 | 8 / 8 | 0 |
| performance | 1 | 1 | 1 / 1 | 0 |
| perm-1e1cg1co | 1 | 1 | 1 / 1 | 0 |
| perm-2e-asymmetric | 1 | 1 | 1 / 1 | 0 |
| perm-2e-shared | 2 | 2 | 2 / 2 | 0 |
| perm-access-disable | 2 | 2 | 2 / 2 | 0 |
| perm-answers-locked | 6 | 6 | 6 / 6 | 0 |
| perm-candidate-editing | 37 | 37 | 37 / 37 | 0 |
| perm-closed-project | 22 | 22 | 22 / 22 | 0 |
| perm-contestant-nominations | 164 | 164 | 164 / 164 | 0 |
| perm-disable-allow-open | 3 | 3 | 3 / 3 | 0 |
| perm-disable-election-1co | 1 | 1 | 1 / 1 | 0 |
| perm-disable-election-2co | 1 | 1 | 1 / 1 | 0 |
| perm-disjoint-1co | 2 | 2 | 2 / 2 | 0 |
| perm-header-show-help | 1 | 1 | 1 / 1 | 0 |
| perm-hide-all-nominations | 1 | 1 | 1 / 1 | 0 |
| perm-hide-category-tags | 1 | 1 | 1 / 1 | 0 |
| perm-hide-election-tags | 1 | 1 | 1 / 1 | 0 |
| perm-hide-hero | 1 | 1 | 1 / 1 | 0 |
| perm-hide-if-missing-answers | 1 | 1 | 1 / 1 | 0 |
| perm-interactive-info | 4 | 4 | 4 / 4 | 0 |
| perm-localisation-positive | 2 | 2 | 2 / 2 | 0 |
| perm-missing-nominations | 1 | 1 | 1 / 1 | 0 |
| perm-not-located-2e2cg | 5 | 5 | 5 / 5 | 0 |
| perm-org-matching | 3 | 3 | 3 / 3 | 0 |
| perm-organization-editing | 47 | 47 | 47 / 47 | 0 |
| perm-per-app-notifications | 2 | 2 | 2 / 2 | 0 |
| perm-question-video | 4 | 4 | 4 / 4 | 0 |
| perm-show-feedback-survey | 6 | 6 | 6 / 6 | 0 |
| perm-startfromcg | 6 | 6 | 6 / 6 | 0 |
| perm-unnominated-entities | 76 | 76 | 76 / 76 | 0 |
| storage-cleanup | 3 | 3 | 3 / 3 | 0 |
| voter-alliance | 1 | 1 | 1 / 1 | 0 |
| voter-dark-mode | 1 | 1 | 1 / 1 | 0 |
| voter-journey | 3 | 3 | 3 / 3 | 0 |
| voter-journey-mobile | 1 | 1 | 1 / 1 | 0 |
| voter-locale-prefix | 3 | 3 | 3 / 3 | 0 |
| voter-nominations | 1 | 1 | 1 / 1 | 0 |
| voter-pageview-only | 1 | 1 | 1 / 1 | 0 |
| voter-portrait-cache | 1 | 1 | 1 / 1 | 0 |
| voter-prefs-tracking | 26 | 26 | 26 / 26 | 0 |
| voter-results-redraw | 5 | 5 | 5 / 5 | 0 |
| **total** | **1044** | **1088** | **1088 / 1088** | **+44** |

### Number check (Task 3 step 3)

`git fetch origin feat/admin-content-editing feat/voter-production-readiness akita-ship-wip`:

| Ref | Hash | Last migration | `00035` / `00036` | pgTAP `83-` | `OV013` |
|-----|------|----------------|-------------------|-------------|---------|
| origin/feat/admin-content-editing | `425b57d47` (at the check) | `00036_admin_reorder_questions.sql` | this phase's (`00035_bulk_import_question_scope_links`, `00036_admin_reorder_questions`) | `83-admin-reorder-questions.test.sql`, this phase's | this phase's only (`00036`, `505-question-rpcs.sql`, `refusalCodes.ts`, the writer and its test) |
| origin/feat/voter-production-readiness | `d4fe5ccaf` | `00027_public_branding.sql` | none | none | none (highest code there `OV010`) |
| origin/akita-ship-wip | `cf200e601` | `00032_merge_question_custom_data_locale.sql` | none | none | none |

No clash; no renumbering. (`feat/voter-production-readiness` moved from `344913812` to `d4fe5ccaf` during the plan; `git diff --stat 344913812 d4fe5ccaf` over the front page, AdminNav, `layouts/main/`, `topBarActions/` and `contexts/admin/` is empty, so `245-14-v220.md` stands.)

### Requirements and the tests that prove them

- **MANAGE-01** (list grouped by category, filters, answer counts): `admin-questions` `list:` and `filters:`; the `admin-questions-list-states` scans; unit `routes/admin/(protected)/questions/page.server.test.ts`, `page.svelte.test.ts`, `QuestionCategorySection.svelte.test.ts`, `QuestionStatus.svelte.test.ts`.
- **MANAGE-02** (categories created, edited, deleted with every locale): `admin-questions` `category:` ×5 and `delete: an empty owned category is deleted through its dialog`; the `admin-question-category-page-errors` scans; unit `CategoryForm.svelte.test.ts`, `categories/[categoryId=uuid]/page.svelte.test.ts`; `@openvaa/app-shared` `questionAdmin.schema.test.ts`.
- **MANAGE-03** (reorder by drag and keyboard, saved in one transaction): `admin-questions` `reorder:` ×7 and the `admin-questions-reorder-mode` scans; pgTAP `83-admin-reorder-questions.test.sql` (atomic, permission- and staleness-checked `admin_reorder_questions`, `OV013`); unit `ReorderControls.svelte.test.ts`.
- **MANAGE-04** (publish / unpublish, refused with a reason until ready, category count stated): `admin-questions` `publish:` ×5; the `admin-questions-publish-category-dialog` and `admin-questions-unpublish-category-dialog` scans; unit `readinessMessages.test.ts`, `QuestionStatus.svelte.test.ts`.
- **MANAGE-05** (delete names the answers, type-to-confirm, Unpublish instead; a non-empty category cannot be deleted): `admin-questions` `delete:` ×5; the `admin-questions-delete-question-dialog`, `admin-questions-delete-category-dialog` and `admin-questions-category-not-deletable-dialog` scans; unit `DeleteQuestionBody.svelte.test.ts`.
- **MANAGE-06** (navigation and front page link to question management): `admin-questions` `menu: the Admin menu leads to the questions list, named in the admin's locale` (en and fi) and `home: the Admin front page leads to the questions list`; red at `0ec313176` (`245-14-red-admin-questions`: 2 failed, 40 passed), green from `b112f359f`.
- **Cross-cutting rules (WCAG 2.1 AA, all seven locales):** the 16 `admin-questions` themed axe scans and the two `admin-a11y-scan` `admin-questions-list` scans, all green; the unit axe checks in the questions components' `.svelte.test.ts` files; the catalogue gates in the frontend unit suite (`src/lib/i18n/tests/translations.test.ts`, `compiledMessages.test.ts`, `defaultLocale.test.ts`) and `yarn lint:check`, all exit 0.

**Phase 245 is proven by a complete green run against `restack-full` with its summed deltas: 1088 of 1088.**
