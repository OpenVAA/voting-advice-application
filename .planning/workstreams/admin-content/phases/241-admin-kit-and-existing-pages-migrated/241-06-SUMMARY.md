---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 06
subsystem: frontend/admin-kit
tags: [admin, kit, pending-tasks, dialog, a11y, svelte5]
requires:
  - FormField, CheckboxGroup (241-01)
  - StatusBanner (241-02)
  - AdminDialog, ConfirmDialog (241-03)
  - e2e-hold.sh, project-pins.mjs, testid-diff.sh (241-01)
provides:
  - P9 BulkActionBar on ConfirmDialog, P10 CreatePartyDialog and P11 ResolveRequestDialog on AdminDialog, P12 RowActions merge dialog on AdminDialog (KIT-03)
  - CheckboxGroup option `rowTestId` (test id on the option's label row)
affects: [241-09, 245]
tech-stack:
  added: []
  patterns: [AdminDialog with an `actions` snippet where a dialog has several actions or a press-while-disabled focus move, StatusBanner with data-testid for in-dialog notes the specs locate]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-06-e2e.md
  modified:
    - apps/frontend/src/lib/admin/pendingTasks/components/BulkActionBar.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/RowActions.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/CreatePartyDialog.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte.test.ts
    - apps/frontend/src/lib/admin/components/formField/CheckboxGroup.svelte
    - apps/frontend/src/lib/admin/components/formField/CheckboxGroup.type.ts
    - apps/frontend/src/lib/admin/components/formField/CheckboxGroup.svelte.test.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-applied-versions.txt
decisions:
  - "Merge, resolve and create-party dialogs keep their own action rows through AdminDialog's `actions` snippet, because each has several actions or a disabled primary whose press moves focus to the field it waits for, which the default row cannot do"
  - "CheckboxGroup options gain `rowTestId`, placed on the label row, so the resolve member locator stays on the row that holds the contestant's name (the spec filters it by text)"
  - "The create problem is a live error StatusBanner in the body that is always mounted and keeps `admin-create-party-problem`, rather than AdminDialog's `error` banner, which carries no test id"
metrics:
  duration: ~25 min
  completed: 2026-12-13
  tasks: 3
  files: 11
---

# Phase 241 Plan 06: Pending-tasks dialogs on the admin kit Summary

All four Pending-tasks dialog components now use the kit only. Bulk Accept and Reject confirm in a `ConfirmDialog`: Reject uses `danger`, Accept uses `default`, and the reason is a FormField textarea. The merge, resolve and create-party dialogs are `AdminDialog`s with FormField selects and textareas, and the resolve members are a `CheckboxGroup`. Refusals and notes are `StatusBanner`s. The five inline row confirms are unchanged. `admin-nomination-review` passes 47/47 with a delta of 0.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | P9 BulkActionBar and P12 RowActions on the kit | d8d98f408 |
| 2 | P10 CreatePartyDialog and P11 ResolveRequestDialog on the kit, CheckboxGroup `rowTestId` | ac4ffde42 |
| 3 | Targeted E2E run of admin-nomination-review | cd8455141 |

## What changed

- **P9 BulkActionBar**: a single `ConfirmDialog`. `tone` follows the intent (reject `danger`, so focus starts on Cancel; accept `default`). The title and confirm label use the existing keys and their texts are unchanged. The counts and skipped lists are the body. On Reject, the reason is `FormField kind="textarea"` with the existing label key, `maxlength` 1000 and `admin-pending-tasks-bulk-reason` on the textarea. The test ids are `-dialog` on the `<dialog>` and `-confirm`/`-cancel` through `confirmTestId`/`cancelTestId`. The Accept trigger moved from `main` to the default variant, so the page's one focal action is Apply, as the UI-SPEC says. Reject stays default with `color="warning"`. The selected-count live line is unchanged.
- **P12 RowActions**: the `reasonField` snippet is `FormField kind="textarea"` (delete and reject-name reasons, same ids and test ids). The merge dialog is an `AdminDialog`, and the parent is `FormField kind="select"` (`required`, `-merge-parent`). When the parents could not be read, the failure is the dialog's refusal banner (`error` prop). The action row stays a snippet: the `-merge-reason` sentence, the `main` Merge with `onDisabledPress` focusing the select, and Cancel `-merge-cancel`. The five `ButtonWithConfirmation confirmationType="inline"` are untouched.
- **P10 CreatePartyDialog**: an `AdminDialog` with `pending` (it holds open while the create runs) and `onClose`, around the kept `EntityProfileFields` (`testIdPrefix="admin-create-party-"`). The action row stays a snippet: submit with its blocked-reason sentence and focus move, Cancel, and Close after a logo failure.
- **P11 ResolveRequestDialog**: an `AdminDialog`. The members are a `CheckboxGroup`, with the members key as legend and options labelled "contestant constituency". All members are checked on open, up to `MAX_ACTION_MEMBERS` as before. Options are disabled while pending, and each row has `rowTestId="admin-pending-tasks-resolve-member"`. The parent is `FormField kind="select"` and the reason is `FormField kind="textarea"`. The link, create, reject and cancel action row stays a snippet.

### Where each former error or note line went

| Component | Message | Now | Why |
|---|---|---|---|
| ResolveRequestDialog | `resolve.noneSelected` | `CheckboxGroup` `error` (alert line in the fieldset) | names the members field |
| ResolveRequestDialog | `resolve.limit` (`-limit`) | `StatusBanner mode="static" tone="warning"` with the test id | a standing note about the members, not an error; it keeps its test id |
| ResolveRequestDialog | `resolve.parentsFailed` (`-no-parents`) | `StatusBanner mode="alert" tone="error"` with the test id | names no field (the select is absent) |
| ResolveRequestDialog | `parentRequired.group` | `StatusBanner mode="static" tone="warning"` | a standing condition shown in place of the reason field |
| RowActions merge | `resolve.parentsFailed` | AdminDialog `error` (refusal banner) | names no field |
| CreatePartyDialog | create problem (`-problem`) | `StatusBanner mode="live" tone="error"`, always mounted, with the test id | the live region the old `role="status"` line was |
| CreatePartyDialog | `createParty.logoFailed` (`-logo-failed`) | `StatusBanner mode="alert" tone="warning"` with the party link as children | as UI-SPEC P10 |

## Locator contract

`testid-diff.sh eb0e32aa1` prints nothing for BulkActionBar, RowActions and CreatePartyDialog. For ResolveRequestDialog it prints one line, `REMOVED "{TEST_ID}-member"`. This is a false positive of the script, which only matches attribute syntax. The id is now the `rowTestId` option property, and it lands on the same `<label>` row as before. The spec's `memberOf` resolved it in the green run. All dialog body ids remain inside their `<dialog>`, and the confirm labels are the page-owned keys. Public props of the four components are unchanged.

## Guard and checks

- `node scripts/assert-admin-kit-markup.mjs --report`: no finding under `lib/admin/pendingTasks/components/`.
- `RowActions.svelte` has 5 `confirmationType="inline"`. None of the four files has `<Modal`, `<select`, `<textarea` or a non-hidden `<input`.
- `yarn workspace @openvaa/frontend test:unit src/lib/admin/pendingTasks src/routes/admin src/lib/admin/components`: 28 files, 345 tests, all passing.
- `check`: 0 errors, 0 warnings. `yarn lint:check`: exit 0 (the only warnings are in dev-seed and in unrelated test files, and were there before).

## E2E (targeted, after the last code commit ac4ffde42; baseline `243-full`)

| Project | Run directory | Wrapper exit | Project tests | Baseline | Delta | Title pins |
|---|---|---|---|---|---|---|
| admin-nomination-review | `tests/e2e-runs/241-06-admin-nomination-review` | 0 | 47 passed | 47 | +0 | no ADDED, no REMOVED |

0 failed, 0 flaky, 0 did not run. `e2e-spec-verdict.mjs` gave `VERDICT OK` (49 tests including setup and teardown), and the applied-versions line for 00001–00029 is `verdict=OK`. There was no void run. The four dialog scans (`resolve-dialog`, `create-party-dialog`, `merge-dialog`, `bulk-reject`) passed in light and dark. The summed project delta for this plan is 0. Details are in `evidence/241-06-e2e.md`.

## Deviations from Plan

1. **[Rule 3 - Blocking] CheckboxGroup `rowTestId`.** The plan says to keep each member's test id "via `testId`", but `testId` lands on the checkbox `<input>`. The spec's `memberOf` and the unit test locate `-member` as the label row and filter it by the contestant's name. An input has no text, so that locator would no longer resolve, and the spec may not be changed. The fix adds an optional `rowTestId` to `CheckboxGroupOption`, set on the option's `<label>`, with a unit case (`CheckboxGroup.svelte.test.ts`). The change is in kit files outside the plan's file list (commit ac4ffde42).
2. **The merge dialog has no reason textarea.** The plan's action asks for a "FormField textarea for the reason" in the merge dialog, but a merge takes no reason. The `-merge-reason` id is the disabled-reason sentence, not a field. Adding one would change behaviour, so the merge dialog has only the parent select.
3. **Custom action rows.** The merge, resolve and create-party dialogs keep their own action rows in AdminDialog's `actions` snippet, not the default row (see decisions). Cancel in those rows keeps `adminApp.pendingTasks.bulk.cancel`. The bulk ConfirmDialog's Cancel now comes from the kit (`common.cancel`, the same "Cancel" text in English). No spec reads either label.
4. **Unit test change (selector only).** In `ResolveRequestDialog.svelte.test.ts`, the `-limit` text assertion now trims `textContent`. The StatusBanner markup adds surrounding whitespace, and the asserted message is unchanged. No other unit test changed. The `RowActions` "no button" assertion still holds.
5. **Small visual changes.** The member label is plain text ("Anna A Helsinki") rather than a bold name followed by the constituency. The row reason textareas are 3 rows, the FormField default, instead of 2.

## Threat model

- T-241-16: bulk Reject is a `danger` ConfirmDialog with initial focus on Cancel. Server checks are unchanged.
- T-241-17: all refusal, note and reason text is interpolated through kit banners and fields. There is no `{@html}`.
- T-241-18: accepted. The project's refusal tests (project editor, candidate, other project's admin) passed in the run.

## Known Stubs

None.

## Self-Check: PASSED

- Files: the four components, CheckboxGroup.svelte/.type.ts/.svelte.test.ts, ResolveRequestDialog.svelte.test.ts and evidence/241-06-e2e.md exist.
- Commits: d8d98f408, ac4ffde42 and cd8455141 are in `git log` and on `origin/feat/admin-content-editing`.
