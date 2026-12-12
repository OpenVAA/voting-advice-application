---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 09
subsystem: frontend
tags: [admin, svelte5, sveltekit, form-actions, bulk, i18n, nominations, queue]
requires:
  - phase: 209-02
    provides: admin_nomination_actions and its per-row outcomes
  - phase: 209-03
    provides: the queue rows (members with versions, parent_required, accept_effect)
  - phase: 209-05
    provides: AdminTable selection
  - phase: 209-07
    provides: NominationActionsSchema, adminWriter.nominationActions / notifyOutcome / listParentEntities
  - phase: 209-08
    provides: the Pending tasks page (read side), mayResolve, labels.ts outcome keys
provides:
  - "#lib/admin/pendingTasks/bulkPlan.ts: planBulk, BulkPlan, BulkIntent, BulkSkipReason, BulkCounts"
  - "#lib/admin/pendingTasks/subject.ts: nameText, namesText, rowSubject"
  - "#lib/admin/pendingTasks/components: BulkActionBar, ActionResultReport"
  - "labels.ts: SKIP_REASON_KEYS, BULK_COUNT_KEYS"
  - "pending-tasks ?/apply form action, answering { type: 'done', results, noticeFailed }"
  - "the pending-tasks load's `parents` ({ organization, alliance } | null)"
  - "adminApp.pendingTasks.select / bulk / result strings in seven locales"
affects: [209-10, 209-14, 209-16]
tech-stack:
  added: []
  patterns:
    - "A hidden enhanced POST form, filled from a component callback and sent with requestSubmit()"
    - "A pure planner turns the selection into the exact actions the database takes; the component and the page only render and send it"
key-files:
  created:
    - apps/frontend/src/lib/admin/pendingTasks/bulkPlan.ts
    - apps/frontend/src/lib/admin/pendingTasks/bulkPlan.test.ts
    - apps/frontend/src/lib/admin/pendingTasks/subject.ts
    - apps/frontend/src/lib/admin/pendingTasks/testRows.testUtils.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/BulkActionBar.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/BulkActionBar.type.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/BulkActionBar.svelte.test.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/ActionResultReport.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/ActionResultReport.type.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/index.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/page.svelte.test.ts
  modified:
    - apps/frontend/src/lib/admin/pendingTasks/labels.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.pendingTasks.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "One form action, ?/apply, takes `actions` (JSON, NominationActionsSchema, 1 to 1000) and answers { type: 'done', results, noticeFailed }; plan 10's single-row dialogs post to it too"
  - "The parent lists (listParentEntities organization and alliance) are read in the load only when mayResolve; `parents` is null otherwise or when either read fails"
  - "The selection is a SvelteSet keyed by row id, cleared when the serialized query changes and after a call that answered done"
  - "BulkActionBar.onApply receives the whole BulkPlan, so the report can list the left-out rows with why"
  - "noticeFailed is true when notifyOutcome fails, throws or answers failed > 0"
requirements-completed: []
duration: 70min
completed: 2026-12-05
---

# Phase 209 Plan 09: Bulk accept and reject on the Pending tasks page Summary

**An admin who may resolve the queue can now tick rows, or a whole page, and accept or reject them together. A bar names the selection count and states how many rows Accept and Reject each apply to. Each confirmation lists what it will do (links, creates, confirms, approvals; rejects, removals) and which rows it leaves out and why. Reject takes one optional reason. The page posts to the new `?/apply` action, which runs the admin gate before it reads the form, validates the list, applies it and mails the batch. The page then reports every row's outcome, moves focus to the report and reloads the queue. A user who may not resolve sees no checkbox, no bar and no form, and the action refuses them anyway.**

## Performance

- **Duration:** about 70 min (2026-12-05T00:00Z to 01:10Z), of which 47 min was the targeted E2E run
- **Tasks:** 2 of 2
- **Files:** 11 created, 12 modified (7 of them catalogues)

## Accomplishments

- `bulkPlan.ts`, `planBulk(rows, intent, reason?)`, with TSDoc citing D-49, D-55, D-62, D-65, D-66 and D-70. It works through the rows in order:
  - **Accept:** a group whose `accept_effect` is link or create becomes one `accept` action, counted as a link or a create. An ambiguous group is skipped as `needs-choice`. A placeholder or an unconfirmed nomination becomes `confirm`. A name change becomes `approve-name` with `request_version` and `entity_version`.
  - **Reject:** a group without `parent_required` becomes `reject`. A placeholder without `parent_required` becomes `delete`. A name change becomes `reject-name`. A group or placeholder with `parent_required` is skipped as `parent-required`. An unconfirmed nomination is skipped as `not-applicable`.
  - The one reason is trimmed and is sent only when it is not blank. A group's members go as `{ id: nomination_id, version }`, with the version string untouched. The counts are per row.
- `+page.server.ts`:
  - **`apply` action:** `requireAdminAction` runs on line 57, before `formData()` on line 59. The `actions` field must be a string of at most 512 KiB, and it is parsed with `NominationActionsSchema` (1 to 1000 actions, reasons of at most 1000 characters, strict keys). Anything else answers 400. The writer's `forbidden` answers 403, its `bad-input` 400 and a `failure` 500. A `done` reply with a `batchId` calls `notifyOutcome` once. If that call fails, throws or reports failed mails, the answer is still `done`, with `noticeFailed: true`. A `done` reply without a batch sends no mail.
  - **Load:** it now also returns `parents`.
- `subject.ts`: `rowSubject` names a row in one line: a group as "Uusi Puolue · Election", a placeholder by its party name, an unconfirmed nomination by its contestant, a name change by its current names. The page's `textOf` and `namesOf` now use the same helpers.
- **`BulkActionBar`** (`role="group"`, test id `admin-pending-tasks-bulk`):
  - `-count` is a `<p aria-live="polite">` that shows the selected rows on this page.
  - `-accept` and `-reject` show their action counts and are disabled at 0 or while a call is pending.
  - One `Modal` (`-dialog`) holds the count lines (`-counts`), the left-out rows with why (`-skipped`), Reject's labelled `<textarea maxlength=1000>` (`-reason`), and `-confirm` and `-cancel`.
- **`ActionResultReport`** (`<section aria-labelledby>`, test id `admin-pending-tasks-result`): an `<h2 tabindex="-1">` (`-heading`) takes focus on mount. Each line (`-row`) gives the row's subject in bold and then its outcome sentence. The sent rows come first, then the left-out rows. A refused outcome is in `text-error`. If the mail failed, a `-notice-failed` line says so.
- **`+page.svelte`:**
  - `AdminTable` gets `{selection}`, which is `data.mayResolve ? { selected, label: "Select {subject}", selectAllLabel: "Select all on this page", onChange } : undefined`. The bar and the hidden `<form method="POST" action="?/apply" use:enhance>` are likewise rendered only under `data.mayResolve`.
  - On `done`: the report is set (and keyed, so each new report takes focus again), the selection is cleared and `invalidateAll()` runs.
  - A 401 or 403, a 400, or any other failure is announced in a `role="status" aria-live="polite"` line (`admin-pending-tasks-status`), and the selection stays.
- **Catalogues:** `select.*`, `bulk.*` (with a plural for `selected`) and `result.*` in en, fi, sv, da, et, fr and lb.

## Task Commits

1. **Task 1 RED:** `8c68902b6` test(209-09): add failing tests for the bulk planner and the apply action. bulkPlan's import failed, and 21 action tests failed because `actions` was undefined.
2. **Task 1 GREEN:** `24fb3b22f` feat(209-09): the bulk planner and the pending-tasks apply action.
3. **Task 2 RED:** `83d0dac6a` test(209-09): add failing tests for the bulk action bar and the result report. The import of `./index` failed.
4. **Task 2 GREEN:** `4e752f7a7` feat(209-09): queue selection, the bulk action bar and the per-row result report. **This is the last code commit.**

## Checks

- `bulkPlan.test.ts` has 15 tests, including "never sends a plain reject for a parent-required row, neither a group nor a placeholder", and every one passes. One test checks that each plan's actions pass `NominationActionsSchema`.
- `page.server.test.ts` passes 21 tests:
  - **Load:** `parents` is read only under `mayResolve`, and it is null when a list read fails.
  - **Gate:** the admin gate runs before `formData()`, and its refusal is returned unread.
  - **400:** a missing field, bad JSON, `[]`, an object, an unknown action, an extra key, 1001 actions, and a reason of 1001 characters.
  - **Writer refusals:** 403, 400 and 500.
  - **Mail:** `done` without a batch sends no mail; `done` with a batch mails it once; a failed, partly failed or throwing notify answers `noticeFailed: true`.
- `BulkActionBar.svelte.test.ts` passes 9 tests: 5 for the bar and 4 for the report.
- `page.svelte.test.ts` passes 4 tests:
  - a user who may not resolve gets no checkbox, no bar and no POST form;
  - a user who may resolve gets 4 checkboxes with their labels and the bar;
  - select, Accept, confirm posts `[{action:'confirm', id:'p1', version}]`, and on `done` the page shows the report with the failed-mail line, focuses the heading, calls `invalidateAll` once and clears the selection;
  - a 403 is announced and the selection kept.
- **Whole frontend unit suite:** 395 files passed and 1 skipped; 11168 tests passed and 33 skipped. Before the run, `paraglide:compile` and `generate:translation-key-type` were run.
- `yarn workspace @openvaa/frontend check`: 0 errors and 0 warnings (3629 files).
- `yarn lint:check`: exit 0. `yarn assert:comment-hygiene`: 0 violations. `yarn assert:i18n-catalog-namespaces`: 0 violations (1031 keys; adminApp 376).
- **Acceptance greps:**
  - `selection` appears 3 times in `+page.svelte`, and the prop is passed only under `data.mayResolve`.
  - `aria-live` appears once in `BulkActionBar.svelte`.
  - `@html` appears 0 times in the components.
  - `notifyOutcome` appears once in the server file, at the call in `mailed()`. The module's header comment names it without the identifier.

## Targeted E2E

Command, on a clean `apps packages tests` tree at HEAD `4e752f7a7` (`worktree-status.txt` lists only `.planning/config.json`):
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-09-admin-access --no-db-reset --no-watch --project admin-access'`

**Result:** wrapper exit 0, not void (no `VOID-host-suspend.txt`). 779 tests passed in 47 min, with 0 failed, 0 flaky, 0 skipped and 0 that did not run. Preflight: 1 success and 0 failures. Restore: ok.

**What the run covers:** no existing project drives `/admin/pending-tasks`; plan 14 adds `admin-nomination-review`. `admin-access` is the Admin App's gated project, and its dependency chain pulls 116 of the 136 projects.

**Comparison with `208.1-full`:** every one of the 116 projects has the same count as in `208.1-full` (delta 0). No title appears in this run that is not in the baseline. The 147 baseline tests absent from this run all belong to the 20 projects outside the `admin-access` closure, such as `perm-closed-project`, `a11y-smoke`, `bank-auth` and `contestant-identity-provider`. They were not run, and none of them drives a route this plan changed.

| Project | 208.1-full | 209-09-admin-access | Delta |
|---|---|---|---|
| admin-access | 17 | 17 | 0 |
| admin-account-flows | 25 | 25 | 0 |
| admin-contestants | 46 | 46 | 0 |
| admin-nomination-review | 0 | 0 (not yet created) | 0 |
| projects run (116) | 779 | 779 | 0 |

The deferred `admin-account-flows.spec.ts:161` did not recur: 25 of 25 passed.

**Browser proof of the bulk flow** (selection by keyboard, the dialog, the report and focus) **is pending 209-14**, as the plan states.

## Decisions Made

The plan's three recorded decisions and the executor's additions are in the frontmatter. Each executor choice is in `209-OPERATOR-DECISIONS.md` § 209-09, with its alternatives and how to reverse it:
- `onApply(plan)`;
- the report lists the left-out rows;
- the report has no punctuation key;
- when `noticeFailed` is set;
- `parents` null;
- when the selection clears;
- the 512 KiB bound;
- counts per row;
- catalogue quality.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] `results` clashed with an HTML attribute**
- **Issue:** `SvelteHTMLElements['section']` has a `results?: number` attribute, so `check` refused `ActionResultReportProps.results`.
- **Fix:** `Omit<SvelteHTMLElements['section'], 'results'>`.
- **Commit:** `4e752f7a7`

**2. [Rule 3 - Blocking] Files not in `files_modified`**
- `subject.ts`: the bar, the report, the checkbox labels and the page share one subject line.
- `testRows.testUtils.ts`: the component and page tests share their fixtures.
- `page.svelte.test.ts`: a page test proves that selection, the bar and the form appear only under `mayResolve` (D-51), and proves the post, report, focus and reload sequence.
- `labels.ts`: holds the skip-reason and count key maps.
- **Commits:** `83d0dac6a`, `4e752f7a7`

**3. Report line format**
- **Issue:** the plan's "subject and outcome label" would have needed a `"{subject}: {outcome}"` message. That message equals English in five locales, which `translations.test.ts` refuses.
- **Fix:** the line is markup instead: the subject in bold, then the outcome sentence. See the operator decision.

## Issues Encountered

None. Every test went red, then green, as planned. The E2E run was green on its first attempt.

## Known Stubs

None. `parents` is loaded for plan 10's link and merge dialogs, and this plan's UI does not read it yet. That is by design: plan 10 consumes it.

## Threat Flags

None beyond the plan's register:
- **T-209-36:** `requireAdminAction` runs first, and the RPC answers 42501 → 403.
- **T-209-37:** strict zod validation of at most 1000 actions; the database re-checks every row.
- **T-209-38:** the field is capped at 512 KiB and each reason at 1000 characters, before the call.
- **T-209-39:** a SvelteKit POST form action, with the origin check unchanged.
- **T-209-40:** the page shows only that the mail failed: no addresses, no counts.

## TDD Gate Compliance

- **Task 1:** RED `8c68902b6` precedes GREEN `24fb3b22f`.
- **Task 2:** RED `83d0dac6a` precedes GREEN `4e752f7a7`.

## Notes for Later Plans

- **Plan 10 (single-row dialogs):**
  - **Posting:** post to `?/apply` with an `actions` field holding a JSON array of one action. Plain `fetch('?/apply', { method: 'POST', headers: { 'x-sveltekit-action': 'true' } })` with `deserialize` works, as in `CopyLinkDialog`. So does adding a second enhanced form.
  - **The answer:** `{ type: 'done', results, noticeFailed }`, or `fail(400 | 401 | 403 | 500, { type: 'error', error })`. Show `t(outcomeKey(result.outcome))`.
  - **The parent lists:** `data.parents` is `{ organization: ParentEntity[]; alliance: ParentEntity[] } | null`. It is null when the lists could not be read, so say so in the dialog.
  - **Shared helpers:** `rowSubject` names a row; `ActionResultReport` can report a single action as well (pass `rowIdOfAction: [row.id]`).
  - **What the bulk bar never offers:** link to another parent, edit the created name, merge, unconfirm, symbol. These stay single-row.
- **Plan 14 (E2E):** the test ids are:
  - the bar: `admin-pending-tasks-bulk` with `-count`, `-accept`, `-reject`, `-dialog`, `-counts`, `-skipped`, `-reason`, `-confirm` and `-cancel`;
  - the report: `admin-pending-tasks-result` with `-heading`, `-row` and `-notice-failed`;
  - the status line: `admin-pending-tasks-status`.

  The checkboxes' accessible names are "Select {subject}" (for a group, "Uusi Puolue · <election>") and "Select all on this page". Keyboard selection with Space is still unproven in a browser (209-05's note). After `done`, focus is on the report heading.
- **Plan 16 (docs/skills):** document `BulkActionBar`, `ActionResultReport`, `planBulk` and the `?/apply` contract.

## Self-Check: PASSED

- FOUND: `apps/frontend/src/lib/admin/pendingTasks/bulkPlan.ts`, `subject.ts`, `components/BulkActionBar.svelte`, `components/ActionResultReport.svelte`, `components/index.ts`, `routes/admin/(protected)/pending-tasks/page.svelte.test.ts`
- FOUND: `tests/e2e-runs/209-09-admin-access/results.json` (wrapper-exit 0, restore ok)
- FOUND commits `8c68902b6`, `24fb3b22f`, `83d0dac6a`, `4e752f7a7`
- No tracked file was deleted between `82356d163` and `4e752f7a7` (`git diff --diff-filter=D` empty).
