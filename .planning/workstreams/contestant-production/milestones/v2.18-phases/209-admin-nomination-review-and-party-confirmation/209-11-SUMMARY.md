---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 11
subsystem: frontend
tags: [admin, svelte5, sveltekit, form-actions, nominations, i18n, version-guard]
requires:
  - phase: 209-02
    provides: admin_nomination_actions confirm / unconfirm / symbol with per-row outcomes
  - phase: 209-07
    provides: adminWriter.getNominationPanel, nominationActions, notifyOutcome, callerMayOnProject; NominationPanelElement
  - phase: 209-10
    provides: the inline row-confirmation pattern of RowActions
provides:
  - "#lib/admin/contestants/components: NominationsPanel and NominationsPanelProps"
  - "contestant page load: nominations (null on a failed read) and mayConfirm"
  - "contestant page actions setNominationConfirmed, saveNominationSymbol, confirmAllNominations"
  - "Edit nominations link (admin-contestant-edit-nominations) to ContestantAppNominations"
  - "adminApp.contestants.nominations.* in seven locales"
affects: [209-14, 209-15, 209-16]
tech-stack:
  added: []
  patterns:
    - "A nomination write answers with the nominations read afresh; changed is 409 and the page reloads before it announces"
    - "The panel is keyed on every nomination's id@version, so a reload with a new version draws it afresh"
key-files:
  created:
    - apps/frontend/src/lib/admin/contestants/components/NominationsPanel.svelte
    - apps/frontend/src/lib/admin/contestants/components/NominationsPanel.type.ts
    - apps/frontend/src/lib/admin/contestants/components/NominationsPanel.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/page.server.test.ts
  modified:
    - apps/frontend/src/lib/admin/contestants/components/index.ts
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.contestants.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "Per-row Confirm / Remove confirmation ask inline beside the row; Confirm all asks in a modal"
  - "Edit nominations sits in the page heading beside Open in Contestant App"
  - "A refused nomination write answers 422 nominationRefused with one generic sentence; a mixed Confirm all answers partial"
  - "A blank symbol clears it; a duplicate id in Confirm all is a 400"
requirements-completed: [ADMIN-06]
duration: ~20min
completed: 2026-12-05
---

# Phase 209 Plan 11: The Nominations panel Summary

**The Admin App's contestant page now lists the contestant's nominations with their election, constituency, parent and parent status, symbol and confirmation. A `nomination.confirm` holder saves a symbol, confirms or unconfirms one nomination inline, or confirms every confirmable one in a dialog, all version-guarded through `admin_nomination_actions`. A project editor sees the panel read-only. Edit nominations opens act-as's nomination editor. `admin-contestants` is green with 46 tests (delta 0).**

## Performance

- **Started:** 2026-12-05T02:14Z
- **Completed:** 2026-12-05T02:35Z
- **Tasks:** 2 of 2
- **Files:** 4 created, 4 modified (plus 7 catalogues)

## Accomplishments

- **Load:** `Promise.all` adds `getNominationPanel(type, id)`, which is null when not `ok` (the page still renders), and `callerMayOnProject('nomination.confirm')` as `mayConfirm`.
- **Actions.** Each one opens with the gate:

  ```
  setNominationConfirmed: async (event) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const form = await event.request.formData();
  ```

  `saveNominationSymbol` and `confirmAllNominations` open the same way. `grep -c requireAdminAction` went from 11 to 14. `grep -c contestantEditing` is 0.
  - `setNominationConfirmed` takes `nominationId` (a canonical uuid), `version` (non-blank, passed as received) and `confirmed` (`true`/`false`). It sends one `confirm` or `unconfirm`.
  - `saveNominationSymbol` takes `nominationId`, `version` and `symbol`. The symbol is trimmed, blank becomes `null`, and over 50 characters is a 400.
  - `confirmAllNominations` takes a `nominations` JSON list of 1 to 1000 distinct strict `{ id, version }` entries (at most 256 KiB). It sends one `confirm` per entry.
  - **Answers:**
    - every row `done`: `{ type: 'done', notice, nominations }`;
    - every row `changed`: `fail(409, { type: 'changed', nominations })`;
    - one row `forbidden`: 403;
    - one row refused for another reason: `fail(422, { type: 'nominationRefused', outcome, nominations })`;
    - a mix: `{ type: 'partial', results, nominations }`;
    - writer `forbidden` / `bad-input` / `failure`: 403 / 400 / 500.

    A `batchId` is mailed through `notifyOutcome`; a failed mail is logged and does not change the answer.
- **`NominationsPanel`** renders a `section` (`admin-contestant-nominations`) with an `h2` and one `li` per nomination (`admin-contestant-nomination`). Each row has a `dl` of election, constituency, party (an organization's alliance), status label, symbol (read-only) and confirmed.
  - **A requested parent** shows the name the contestant asked for, from `custom_data.requestedParentOrganization`. It offers no confirm: a note says the request is resolved first and links to Pending tasks.
  - **Confirm:** an inline `ButtonWithConfirmation`. Its sentence says voters see the nomination now when the entity is confirmed, or once the entity is confirmed too.
  - **Confirm all:** a modal over the unconfirmed rows without a pending request, each sent at its version.
  - **Read-only:** a note and no forms. A `changed` alert has `role="alert"`, and a failed read has its own alert.
- **The page:**
  - renders the panel between Details and Accounts inside `{#key}` over `id@updated_at` of every nomination;
  - announces the four notices, `partial` ("{done} of {total}"), the nominations' own `changed` text after the reload, and `nominationRefused`;
  - does not reset a symbol form after its save;
  - adds `admin-contestant-edit-nominations` in the heading.

## Task Commits

1. **Task 1 RED:** `bc998c659` test(209-11): add failing tests for the contestant page's nomination load and actions (38 red)
2. **Task 1 GREEN:** `5b78adc90` feat(209-11): the contestant page reads its nominations and confirms, unconfirms and numbers them
3. **Task 2 RED:** `3d3cf010b` test(209-11): add failing tests for the contestant page's Nominations panel (the module did not exist)
4. **Task 2 GREEN:** `47c9afbb1` feat(209-11): the Nominations panel on the Admin App's contestant page (the last code commit)

## Checks

- **Server tests:** 39 in the route's `page.server.test.ts`. They cover the gate before `formData()` for each action, 17 400 cases, 403 (the writer's refusal and a row's), 409 with the re-read nominations, a 422 refusal, `done`, `partial`, all-changed Confirm all, the mail, and a failed re-read.
- **Panel tests:** 13 in `NominationsPanel.svelte.test.ts`.
- **Whole frontend unit suite:** 400 files passed, 1 skipped; 11407 tests passed, 33 skipped. Run after `paraglide:compile`, `generate:translation-key-type` and `svelte-kit sync`.
- **`yarn workspace @openvaa/frontend check`:** 0 errors, 0 warnings.
- **`yarn lint:check`:** exit 0. Only the pre-existing dev-seed warnings remain.
- **Asserts:** `yarn assert:comment-hygiene` 0 violations; `yarn assert:i18n-catalog-namespaces` 0 violations (1105 keys).
- **Catalogues:** the diff adds lines only (378 insertions, 0 deletions).
- **Acceptance greps:**
  - `admin-contestant-nominations` in the panel: ≥ 1;
  - `ContestantAppNominations` in the page: 1;
  - `git diff a4569c417 -- tests/ | wc -l` → 0.

## Targeted E2E

Command, on a clean `apps packages tests` tree at HEAD `47c9afbb1` (`worktree-status.txt` lists only `.planning/config.json`):
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-11-admin-contestants --no-db-reset --no-watch --project admin-contestants'`

**Result:**
- wrapper exit 0, not void (no `VOID-host-suspend.txt`);
- 48 passed in 5.7 min: `admin-contestants` 46 plus base setup and teardown, all `expected`;
- 0 failed, 0 flaky, 0 that did not run;
- preflight 1 success, 0 failures; restore ok.

The contestant page's axe scans (light and dark, page and confirm dialog) include the panel now and pass.

| Project | 208.1-full | 209-11-admin-contestants | Delta | New titles |
|---|---|---|---|---|
| admin-contestants | 46 | 46 | 0 | 0 |
| data-setup-base | 1 | 1 | 0 | 0 |
| data-teardown-base | 1 | 1 | 0 | 0 |

`admin-account-flows.spec.ts:161` is outside this run and did not come up.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Confirm all refuses duplicates and bounds its field before parsing**
- **Fix:** `confirmAllEntriesOf` refuses a repeated id (compared case-insensitively), a key other than `id`/`version`, and a field over 256 KiB.
- **Commit:** `5b78adc90`

**2. [Rule 1 - Bug] A symbol form would reset to a stale default after a no-op save**
- **Issue:** the page's `update({ reset: true })` resets a form after success. A save that changes nothing keeps the version, so the `{#key}` does not redraw, and the reset would show the old default.
- **Fix:** `saveNominationSymbol` is excluded from the reset, as `saveFields` is.
- **Commit:** `47c9afbb1`

**3. Answer shape:** `done` carries a `notice` (`nominationConfirmed`, `nominationUnconfirmed`, `symbolSaved`, `nominationsConfirmed`) beside `nominations`, so the page's existing notice map announces it. A refusal other than `changed` / `forbidden` answers `nominationRefused` (422).

**4. Placement:** Edit nominations is in the page heading, beside Open in Contestant App, as the plan's behaviour says, so the panel takes `pendingTasksHref` and no route props.

**5. Lint fix in the RED test file** (`func-style`): it landed in the GREEN commit.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- **T-209-44:** `mayConfirm` hides every control; `requireAdminAction` runs first (quoted above), and the RPC's `nomination.confirm` gate refuses a non-holder (row `forbidden` → 403).
- **T-209-45:** ids are canonical uuids and the RPC scopes every row to the project.
- **T-209-46:** versions pass as received strings; `changed` re-reads, and the page reloads before announcing.
- **T-209-47:** the symbol is trimmed and bounded at 50 characters, and rendered as text (a test asserts `<b>` is not parsed). `@html` appears 0 times.

## TDD Gate Compliance

- **Task 1:** RED `bc998c659` precedes GREEN `5b78adc90`.
- **Task 2:** RED `3d3cf010b` precedes GREEN `47c9afbb1`.

## Notes for Later Plans

- **Plan 14/15 (E2E):** the test ids are:
  - the panel and its states: `admin-contestant-nominations`, `-changed`, `-load-failed`, `-empty`, `-read-only`, `-confirm-all`, `-confirm-all-body`;
  - per row: `admin-contestant-nomination` with `-status`, `-confirmed`, `-symbol` (the form), `-symbol-input`, `-symbol-save`, `-confirm` (inline: `-confirm-prompt`, `-confirm-confirm`, `-confirm-cancel`) and `-requested`;
  - the heading link: `admin-contestant-edit-nominations`.

  The status line (`admin-contestant-status`) shows `nominations.notices.*`, `nominations.partial`, `nominations.changed` and `nominations.refused`. For D-60's proof, a contestant editor opened before an admin's panel write must be refused.
- **Plan 16 (docs):** document `NominationsPanel` and the three actions' contract.
- **Record before plan 14's covering run:** `git diff --stat bc998c659~1 HEAD -- <this plan's files>`.

## Self-Check: PASSED

- FOUND: `NominationsPanel.svelte`, `NominationsPanel.type.ts`, `NominationsPanel.svelte.test.ts`, the route's `page.server.test.ts`
- FOUND: `tests/e2e-runs/209-11-admin-contestants/results.json` (wrapper-exit 0, restore ok)
- FOUND commits `bc998c659`, `5b78adc90`, `3d3cf010b`, `47c9afbb1`
- No tracked file was deleted between `bc998c659~1` and `47c9afbb1` (`git diff --diff-filter=D` empty).
