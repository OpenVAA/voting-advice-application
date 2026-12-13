---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 14
subsystem: e2e
tags: [e2e, playwright, admin, pending-tasks, nominations, a11y, dev-seed]
requires:
  - phase: 209-09
    provides: the pending-tasks queue page
  - phase: 209-10
    provides: resolve, create-party, merge and bulk dialogs, ActionResultReport
  - phase: 209-13
    provides: nomination-parent-notice on the nominations page
provides:
  - "E2E project admin-nomination-review (25 tests) in PERM_CHAIN_ANCHOR"
  - "e2e/base review rows: test-e2e-base-or-admin-review and test-e2e-base-ca-admin-review-{a..e,name} with nominations symbols 811-816"
  - "tests/tests/fixtures/admin/adminPendingTasks.fixture.ts, tests/tests/utils/adminNominationReviewData.ts, tests/tests/utils/adminNominationReviewRows.ts"
  - "ResolveRequestDialog onCreated + ActionResultReport.focus()"
affects: [209-15, 209-16]
tech-stack:
  added: []
  patterns:
    - "Reserved base rows restored before each test and asserted restored after the project"
    - "Red step by reverse-applying the served files' diff under trap git restore"
key-files:
  created:
    - tests/tests/specs/admin/admin-nomination-review.spec.ts
    - tests/tests/fixtures/admin/adminPendingTasks.fixture.ts
    - tests/tests/utils/adminNominationReviewData.ts
    - tests/tests/utils/adminNominationReviewRows.ts
  modified:
    - packages/dev-seed/src/templates/e2e/base.ts
    - packages/dev-seed/tests/templates/base.test.ts
    - tests/playwright.config.ts
    - tests/tests/utils/invitationConstants.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/ActionResultReport.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.type.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
key-decisions:
  - "The merge test's placeholder is a party a contestant (editor d) makes in the test, merged into the reserved party"
  - "Editor a stores Finnish, the others English; the fixture resets stored locales before each test"
  - "The authorization test's RPC positive control is an admin call with an unknown id (not-found)"
  - "Creating a party from the resolve dialog returns focus to the result report heading (onCreated)"
requirements-completed: [ADMIN-05]  # proven here; REQUIREMENTS.md is marked at phase completion
duration: ~5h (including a container restart)
completed: 2026-12-05
---

# Phase 209 Plan 14: The admin-nomination-review E2E project Summary

**The new Playwright project `admin-nomination-review` (25 tests) checks the Admin App's pending-tasks queue end to end in the browser.** It covers search and the kind filter, linking a group with one member deselected, creating a party with a logo, rejecting with a reason, bulk Accept and Reject, merging a contestant-made party, bulk-confirming nominations, and refusing read-only and foreign users. It also checks the contestant-side notices and outcome mail in en and fi, and runs eight light/dark axe scan pairs. Keyboard Space selection is proven in the bulk test. No created party's nomination is ever confirmed. The covering `perm-closed-project` run passed 951 of 951, and the only delta from `208.1-full` is +25 from this project.

## Accomplishments

- **Dataset:** `e2e/base` reserves the following rows, and the dataset test checks them.
  - Party `E2E Review Party`, unconfirmed.
  - Candidates `Reviewed Requester Alpha/Bravo/Charlie` and `Reviewed Nominee Delta/Echo`, all unconfirmed.
  - `Renamed Foxtrot`, confirmed.
  - Six unconfirmed, parentless nominations with symbols 811–816. Three ask for a parent: two for `E2E Review Party` and one for `E2E Review Newparty`.
  - Dev-seed unit tests: 1174 passed.
- **Fixture:**
  - Creates one persona for each role: admin, project editor, an admin of another project, and one editor per reserved candidate.
  - `restoreReviewRows` runs before each test. It restores names, confirmation, image, seeded nominations and locales. It deletes added nominations, requests and created parties, including their logos.
  - `assertNothingLeft` runs after the project. It checks that no persona user or added row is left.
- **Spec:** eight `queue:` tests, one `dataset:` test and eight scan pairs. The scan routes are the selection, no-result, resolve, create-party, merge, bulk-reject and result states, plus `contestant-nominations-parent-notice`.
- **Config:** `admin-nomination-review` is a LEAF project in `PERM_CHAIN_ANCHOR`, after admin-contestants. It depends on data-setup-base, with `fullyParallel: false`. Its address prefix is in `INVITATION_ADDRESS_PREFIXES`.

## Task Commits

1. `2bbac6dd3` fix(209-14): move focus to the result report once the create-party dialog closes
2. `f04ec1f1b` test(209-14): add the admin-nomination-review E2E project [package]

## Verification

| Check | Result |
|---|---|
| `yarn workspace @openvaa/dev-seed test:unit` | 1174 passed |
| `paraglide:compile` + `yarn workspace @openvaa/frontend test:unit` | 403 files, 11530 passed, 33 skipped (pre-existing), exit 0 |
| `frontend check` (after the fix) | 0 errors |
| RED `tests/e2e-runs/209-14-red.sh` → `tests/e2e-runs/209-14-red` | exit 1, not void, tree clean afterwards; 24 failed, 3 passed |
| GREEN `tests/e2e-runs/209-14-admin-nomination-review` | 27/27 passed: 25 in the project plus base setup and teardown |
| Covering run `tests/e2e-runs/209-14-perm-closed-project` | 951/951 passed (57.7 min), exit 0, 137 projects ran |
| `assert:a11y-scan-wiring`, `assert:e2e-coverage-tags` (951 in the default run), `assert:comment-hygiene`, `assert:test-keys-scope` | all exit 0 |

**Red against expectation:**
- (1)–(7) failed at the queue table wait, as expected.
- (8) also failed at the queue table, not at its RPC control. The test opens the queue as the project editor before it calls the RPC, so the missing route stops it first. The reason is still the served application.
- The seven queue scan pairs (×2) failed at reach, as expected.
- The notice scan pair (×2) failed at proveReach, on `nomination-parent-notice` toContainText, as expected.
- `dataset:`, data-setup-base and data-teardown-base passed.

**Deltas against `208.1-full` (926):**
- `admin-nomination-review` went from 0 to 25. Every other project count is equal.
- 25 titles were added, all in this project, and none were removed.
- `admin-account-flows.spec.ts:161` did not recur.

**Diff stats asked for by 209-10/209-11, taken just before the covering run.** These figures take each plan's `files_modified` from its last code commit to HEAD:
- 09 from `4e752f7a7`: 6 files, +367/−15:
  - `ActionResultReport.svelte` +5, from this plan's `2bbac6dd3`;
  - `components/index.ts` +6, `+page.server.ts` +43, `+page.svelte` +127/−15 and `page.server.test.ts` +95, from plan 10's dialogs and the page's reworking for them;
  - `translationKey.ts` +106, the keys of plans 10–13.
- 10 from `70b431fef`: 5 files, +89/−7:
  - `ResolveRequestDialog.svelte`, `.type.ts`, `.svelte.test.ts` and `+page.svelte` (+18/−7 together), all from this plan's `2bbac6dd3` (the `onCreated` prop and the report focus);
  - `translationKey.ts` +68, the keys of plans 11–13.
- 11 from `47c9afbb1`: only `translationKey.ts`, +32, the keys of plans 12–13.

None of these changes reverts a plan's behaviour. The covering run and the unit suite are green with them.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Focus was lost after creating a party from the resolve dialog**
- **Found during:** the trial runs of the create test.
- **Issue:** `CreatePartyDialog` closed both dialogs and left focus on `<body>`. The link path focused the result report; the create path did not (WCAG 2.4.3).
- **Fix:**
  - `ResolveRequestDialog` gains an optional `onCreated` prop.
  - `ActionResultReport` gains `export function focus()`.
  - The page binds the report and focuses it in `onCreated`.
  - The unit test now asserts that the dialog closed and `onCreated` was called once.
- **Commit:** `2bbac6dd3`

**2. [Rule 3 - Blocking] Fixture size**
- The service-role row helpers live in a new `tests/tests/utils/adminNominationReviewRows.ts`, so the fixture stays under 170 lines.

**3. The logo is a JPG.**
- The tests tree holds no PNG fixture, so the test uses `tests/tests/data/assets/test-poster.jpg`.

**4. Non-serial describe mode.**
- Each test restores the rows first, so a red test reports its own cause and does not skip the rest.

**5. The red script's import guard.**
- The plan listed route.ts, AdminNav and the admin home as the only outside references to the queue files. The real references are `route.ts`, comments in `supabaseAdminWriter.ts`, and a string in the `NominationsPanel` test. None of them imports code, and the guard checks exactly that.

**6. Lost runs after the container restart.**
- The partial runs `tests/e2e-runs/209-14-trial-1/2/3` are not evidence. Every run above was made after the restart, under the lock, after `openvaa-stack-up`.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/specs/admin/admin-nomination-review.spec.ts
- FOUND: tests/tests/fixtures/admin/adminPendingTasks.fixture.ts
- FOUND: tests/tests/utils/adminNominationReviewData.ts
- FOUND: tests/tests/utils/adminNominationReviewRows.ts
- FOUND: commits 2bbac6dd3, f04ec1f1b
- FOUND: tests/e2e-runs/209-14-red, 209-14-admin-nomination-review, 209-14-perm-closed-project
