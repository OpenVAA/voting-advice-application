# 246-18 — Phase full run

## Expectation (committed before the run)

Baseline: 245-full — `tests/e2e-runs/245-full` (copied by 246-01; HEAD `fc16f81ce`, wrapper exit 0, not void), total 1088 (1088 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run), 140 projects.

`246-18-expected.json` was generated with `node -e` from the baseline's `summary.json` `byProject` (one key per project, baseline `total` plus the recorded deltas below), never by hand; `total` is their sum. It was generated after the phase's last code commit (`06ed76e2d`, 246-17).

| Plan | Project | Delta | Evidence |
|------|---------|-------|----------|
| 246-02 | voter-journey, contestant-journey, cold-entry-dataroot, cold-entry-dataroot-contestant, voter-journey-mobile, voter-results-redraw | 0 each | `246-02-e2e.md` |
| 246-03 | admin-questions | 0 | `246-03-e2e.md` |
| 246-04 | admin-questions, voter-journey, contestant-journey, cold-entry-dataroot, cold-entry-dataroot-contestant, voter-journey-mobile, voter-results-redraw | 0 each | `246-04-e2e.md` |
| 246-05 | admin-questions | 0 | `246-05-e2e.md` |
| 246-07 | admin-questions | 0 | `246-07-e2e.md` |
| 246-11 | admin-questions | +12 (42 → 54) | `246-11-e2e.md` |
| 246-12 | admin-questions | +7 (→ 61) | `246-12-e2e.md` |
| 246-13 | admin-questions | +4 (→ 65) | `246-13-e2e.md` |
| 246-14 | admin-questions | +1 (→ 66) | `246-14-e2e.md` |
| 246-14 | admin-a11y-scan | +2 (16 → 18) | `246-14-e2e.md` |
| 246-16 | admin-questions, admin-a11y-scan | 0 each (recorded: 66 and 18) | `246-16-e2e.md` |
| 246-17 | the six 246-02 projects, admin-questions, client-error-reporting, admin-a11y-scan, voter-locale-prefix | 0 each (recorded) | `246-17-e2e.md` |

Per project: `admin-questions` 42 + 24 = 66, `admin-a11y-scan` 16 + 2 = 18, every other of the 140 projects its baseline. Total 1088 + 26 = 1114, as planned; 246-16 and 246-17 recorded 0, so no difference from the plan's figure. `246-18-expected.json` equals `246-15-expected.json` key for key (no differing key).

Expected: 1114

## Run

- Run directory: `tests/e2e-runs/246-full`, through `bash $P246/scripts/e2e-hold.sh 246-full` (the complete default suite, `--no-db-reset --no-watch` inside one hold; the hold's `yarn db:reset` and applied-version line `run=246-full … verdict=OK` are in `246-applied-versions.txt`).
- HEAD `f297d2c68` (the Task 1 expectation commit, 2026-12-15T08:11:49Z); run started 2026-12-15T08:12:15Z, after it; ended 09:21:47Z (playwright 1.1 h). Nothing under `apps/`, `packages/` or `tests/` was edited while it ran.
- Wrapper exit **0**; preflight 0 failures, 1 success; the shared stack restore ended `restore: ok`. **Not void**: no `VOID-host-suspend.txt`.
- `summary.json` counts: total 1114, **passed 1114**, failed 0, flaky 0, skipped 0, did not run 0; 140 projects.

## Verdict

- `counts.passed` 1114 = `Expected: 1114`; 0 failed, 0 did not run, 0 flaky.
- Every one of the 140 projects in `246-18-expected.json` has `passed` = `total` = its expected value (the plan's judging script exits 0).
- `node $P246/scripts/project-pins.mjs tests/e2e-runs/246-full <all 140 projects> --baseline tests/e2e-runs/245-full`: exit 0, `verdict: OK`, 26 ADDED, **0 REMOVED**.
- ADDED titles are exactly this phase's:
  - the 12 `editor:` tests in admin-questions (246-11: missing translation, moving choices, save over a newer version, background-job key, move to another category, field errors; 246-12: choice change asks first, confirmed change refused, leaving with unsaved changes; 246-13: the text/number/multiple-text/yes-no and ordinal/categorical/multiple-choice/ranking create tests; 246-14: Add question / empty category / question name entry points);
  - the scan pairs (light and dark) `admin-question-editor-edit`, `-conflict`, `-errors`, `-confirm`, `-leave`, `-new` in admin-questions (12);
  - `axe accessibility scan — admin-question-editor` and `… (dark)` in admin-a11y-scan (2).

**Phase 246 is proven by one complete green full run: 1114 = 245-full 1088 + 26.**

### Per project against 245-full

Only two projects differ from the baseline; every other project equals its baseline count, all passed.

| Project | 245-full | Expected | 246-full passed / total | Delta |
|---|---|---|---|---|
| a11y-smoke | 26 | 26 | 26 / 26 | 0 |
| admin-a11y-scan | 16 | 18 | 18 / 18 | +2 |
| admin-access | 17 | 17 | 17 / 17 | 0 |
| admin-account-flows | 25 | 25 | 25 / 25 | 0 |
| admin-contestants | 47 | 47 | 47 / 47 | 0 |
| admin-nomination-review | 47 | 47 | 47 / 47 | 0 |
| admin-questions | 42 | 66 | 66 / 66 | +24 |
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

## Requirements to proofs

Every E2E test named below passed in `246-full`; every unit test is in the `yarn test:unit` gate of `246-18-gates.md`; the pgTAP files passed in 246-15's `test:db` run (4085 tests, PASS), which stands because no file under `apps/supabase` changed since.

- **EDIT-01** (create and edit every type with its own fields): E2E `editor: a text, number, multiple-text and yes-no question is each created as a draft …`, `editor: an ordinal, categorical, multiple-choice and ranking question is each created with its choices and settings`, `editor: a save over a newer version … Save again lands` (edit), `editor: Add question opens the editor with its category chosen …` (entry points), `editor: a key a background job wrote after the page loaded survives a save`; units `questionForm.test.ts`, `TypeSettings.svelte.test.ts`, `ChoiceEditor.svelte.test.ts`, `QuestionForm.svelte.test.ts`, the edit and new routes' `page.server.test.ts` / `page.svelte.test.ts`, `questionEditor.test.ts`.
- **EDIT-02** (stable choice ids, explicit `normalizableValue`, reorder keeps both): E2E `editor: moving choices changes only their order; their ids and values stay`, `editor: changing a choice of an answered question asks first …` (choice create/move path through the confirmation); pgTAP `81-question-integrity-guards.test.sql` relabel cells (an answered question's choices relabelled: accepted, ids and values kept, answers kept); units `orderKeys.test.ts`, `choiceId.test.ts`, `ChoiceEditor.svelte.test.ts`.
- **EDIT-03** (every locale edited; missing translation visible before publishing): E2E `editor: a missing translation is listed until every locale is filled, and the questions list agrees`; units `readiness.test.ts`, `readinessMessages.test.ts`, `questionFormMessages.test.ts`.
- **EDIT-04** (external id on creation, read-only after; election/constituency/entity type/category assignment; job-written `custom_data` kept): E2E `editor: a question moved to another category is placed last in it`, `editor: Add question opens the editor …`, the `reorder:` tests (Move up/down, drag question, drag category, failed save, stale save, leave, filter-disabled), `editor: a key a background job wrote after the page loaded survives a save`; pgTAP `83-admin-reorder-questions.test.sql`; units `externalId.test.ts`, `scopeFields.test.ts`, `reorderModel.test.ts`, `supabaseAdminWriter.test.ts`.
- **EDIT-05** (semantic change asks with answer counts; an edit the data cannot take is refused): E2E `editor: changing a choice of an answered question asks first with its answer counts, and Cancel writes nothing` (D1 Cancel), `editor: a confirmed change that would invalidate stored answers is refused with a banner that names no candidate` (confirmed OV012), the `admin-question-editor-confirm` scan pair; "confirm writes" (option (c), `246-12-locale-audit.md`): 246-10's `QuestionForm.svelte.test.ts`, 246-09's edit-route `page.server.test.ts` with `confirmed=true`, 246-07's `supabaseAdminWriter.test.ts`, the pgTAP 81 relabel cells; units `semanticDiff.test.ts` including 246-16's filled-in-label cases, `SemanticChanges.svelte.test.ts`, `questionRefusals.test.ts`.
- **EDIT-06** (unsaved-changes guard; save conflict offers reload): E2E `editor: a save over a newer version offers Reload question and Save question again, and Save again lands`, `editor: field errors are listed in the error summary, which takes focus, and keep what was typed`, `editor: leaving with unsaved changes asks first, and Cancel keeps what was typed`, the `admin-question-editor-conflict`, `-errors` and `-leave` scan pairs.

## Decisions to proofs

- **D-01** (`sort_order` double precision), **D-09** (atomic replacement RPC keeping 245's guarantees), **D-10** (only moved rows get a new version): pgTAP `83-admin-reorder-questions.test.sql` and the column types of migration `00037_question_order_keys.sql` (`check:schema-equivalence` EQUAL in 246-15).
- **D-02** (midpoint keys), **D-04** (capacity), **D-05** (re-key one sibling list), **D-06** (pure utility in `@openvaa/app-shared`): `packages/app-shared/src/utils/orderKeys.test.ts`.
- **D-03** (schemas loosen to a finite number): `questionAdmin.schema.test.ts`, `questionInterchange.schema.test.ts`, `questionInterchangeTable.test.ts`.
- **D-07** (writer and server actions call the utility), **D-08** (reorder posts the whole arrangement, writer diffs), **D-13** (new category through the same utility): `supabaseAdminWriter.test.ts`; the `reorder:` E2E tests confirm D-08's unchanged UX.
- **D-11** (keys order only within a category), **D-12** (new or moved question gets `last + 1`): E2E `reorder:` tests, `editor: a question moved to another category is placed last in it`, the two `editor: … created …` tests (last in its category), and `voter-journey`, `contestant-journey`, `cold-entry-dataroot`, `cold-entry-dataroot-contestant`, `voter-journey-mobile`, `voter-results-redraw` (category-first readers), all green here; `packages/data/src/root/dataRoot.test.ts`.
- **D-14** (`@openvaa/app-shared` as separate modules): `246-17-bundle.md` verdict (orderKeys and the question admin schemas absent from the voter closure, 0 voter hits), `packages/app-shared/tsup.config.test.ts` build probe, 246-17's ten targeted green runs, and every project here green on the split build.
- **D-15** (filling in an empty choice label is not a semantic change): 246-16's `semanticDiff.test.ts` cases, `questionEditor.test.ts` server re-check and `SemanticChanges.svelte.test.ts` / `QuestionForm.svelte.test.ts` component cases; the E2E pin audit in `246-16-e2e.md`.

## Accessibility and localization

- Accessibility: the `admin-question-editor-edit`, `-conflict`, `-errors`, `-confirm`, `-leave`, `-new` axe scan pairs (light and dark) in admin-questions and `admin-question-editor` in admin-a11y-scan, all green; `node scripts/assert-a11y-scan-wiring.mjs` exit 0.
- Localization: `yarn assert:i18n-catalog-namespaces` exit 0; `editor: a missing translation is listed …` and the create tests filling every locale; `246-12-locale-audit.md`.

## Open operator items carried forward

- UI-SPEC deviation (246-01): `editor.errors.rangeEmpty` and `editor.errors.scaleFlat` were added beyond the UI-SPEC's error list (number range lowest < highest; an ordinal scale needs two distinct values). Awaiting operator acknowledgement in the UI-SPEC.
- Phase 247: the interchange error code `invalid_number` and table codec `number` (246-03) are available to 247's import; 247's import message catalogue owes an `invalid_number` message.
- Schema-marker residue: none — `246-17-bundle.md` records 0 voter hits for every marker and no operator item.
- Renumbering: none for the refs checked (`246-18-numbers.md`). Outside that check's scope, `origin/feat/multi-tenant-foundations` (phase 267 lineage, forked at 243-02) already uses migration numbers `00029` … `00032` and pgTAP prefixes `80` … `89` for other content; whichever of the two branches merges second renumbers. This predates phase 246 and involves none of its numbers (`00037` free there; OV012 same meaning).
- Closed: the `choiceLabel`-on-filled-in-translation item is closed by D-15 (246-16); the voter-bundle leak item is closed by D-14 (246-17).
