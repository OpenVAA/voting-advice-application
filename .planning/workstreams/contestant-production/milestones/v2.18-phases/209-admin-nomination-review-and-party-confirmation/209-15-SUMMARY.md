---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 15
subsystem: e2e
tags: [e2e, playwright, admin, nominations, name-change, conflict, a11y]
requires:
  - phase: 209-11
    provides: the Nominations panel on the admin contestant page
  - phase: 209-12
    provides: the profile's name change request
  - phase: 209-14
    provides: the admin-nomination-review project, its fixture, data module and reserved rows
provides:
  - "admin-nomination-review grows from 25 to 47 tests: three panel:, three conflict:, four name: tests and six light/dark scan pairs"
  - "PANEL_TEST_IDS, NAME_TEST_IDS and REQUESTED_NAME in tests/tests/utils/adminNominationReviewData.ts"
  - "signInAs(page, editor, key) in the adminPendingTasks fixture; assertRowsRestored also checks the reserved names and confirmation"
affects: [209-16]
tech-stack:
  added: []
  patterns:
    - "A write in a keyed panel waits until the panel element is a new one (a property set on it before the write is gone) before the next press"
    - "Conflict proofs open the contestant's editor in a second browser context before the admin's write"
key-files:
  created: []
  modified:
    - tests/tests/specs/admin/admin-nomination-review.spec.ts
    - tests/tests/fixtures/admin/adminPendingTasks.fixture.ts
    - tests/tests/utils/adminNominationReviewData.ts
key-decisions:
  - "The panel's linked row in the first panel test is made through admin_nomination_actions; the queue UI link is proven by the third conflict test"
  - "Every panel write waits for the panel to be drawn afresh, because the page re-keys it on each version change after announcing the result"
  - "A pending request beside a decided notice is made by un-dismissing the rejected request with the service role, since a new request dismisses decided notices"
requirements-completed: [ADMIN-06, ADMIN-08]  # proven here; REQUIREMENTS.md is marked at phase completion
duration: ~1.5h
completed: 2026-12-05
---

# Phase 209 Plan 15: Panel, conflict and name change E2E Summary

**The `admin-nomination-review` project now covers success criteria 2 and 3 and the rest of 4 in the browser (47 tests, from 25).** It checks the admin contestant page's Nominations panel, read-only for a project editor; three conflicts where an admin's panel symbol, panel confirm or queue link refuses a nomination editor opened before it; and the name change request from the profile through Pending tasks to the outcome, notice and mail. Six new light/dark axe scan pairs cover the new surfaces. The red run failed all 22 new tests for the expected reasons, and the green run passed 49/49.

## Accomplishments

- **`panel:`** (3 tests)
  - Each reserved nomination shows its status, parent, symbol and confirmation: A requested, B under a contestant-made placeholder, D with no parent, and A after a link.
  - Edit nominations lands on `/contestant/candidate/<A>/nominations` with the act-as banner.
  - On D, the admin saves a symbol (checked by a service read). D's nomination is then confirmed with a prompt saying "… once the contestant is confirmed too", unconfirmed with a prompt saying "Voters will no longer see …", and confirmed again with Confirm all. D itself stays unconfirmed. A's requested row offers no confirm.
  - The history shows, by this admin, exactly 1 "Changed a nomination's symbol", 2 "Confirmed a nomination" and 1 "Unconfirmed a nomination".
  - A project editor sees the row and the read-only note, but no symbol input, confirm or Confirm all. The admin's view of the same row is the positive control.
- **`conflict:`** (3 tests)
  - D's or A's nomination editor is opened in a second context and a symbol is typed in it.
  - The admin then saves a symbol in the panel, confirms in the panel, or links in Pending tasks.
  - In each case the contestant's save answers `changed`. The editor then shows the admin's symbol, the `confirmed` status, or the reserved party chosen.
- **`name:`** (4 tests)
  1. Approval: `-name`'s profile is `locked-confirmed`, and its editor requests a new name through the dialog and sees it pending (the request row is checked by a service read). The admin approves it in the queue with a prompt showing the current and requested names. After a reload the profile shows the new names and the approved notice, and one en mail arrives.
  2. Rejection: the admin rejects with a reason. The profile shows "was not accepted" with the reason as text. Dismiss hides it and sets `dismissed_at`. The mail carries "Their reason: …".
  3. Approval during an unsaved edit: the profile holds an unsaved `[qu-info-text-link]` edit when the admin approves. Save answers `changed`, the draft is kept, the new names are shown and no answer is stored.
  4. D's profile is not `locked-confirmed` and offers no request. Acting as `-name`, the admin sees the pending request and the rejected notice, with no request or Dismiss control.
- **Scans** (6 pairs): the panel (on A's requested row), the inline confirm prompt, the request dialog, the profile with a pending request and a decided notice, and the queue's name Approve and Reject prompts (the Reject prompt with a reason typed).
- **Fixture** (163 lines):
  - `signInAs` is extracted from `openNominationsAs`.
  - `assertRowsRestored` now also asserts every reserved candidate's names and confirmation.
  - `restoreReviewRows` already restored names and requests.

## Task Commits

1. `aba2cb869` test(209-15): add the Nominations panel, conflict and name change E2E
2. Task 2 made no source change (run evidence only)

## Verification

| Check | Result |
|---|---|
| `eslint` on the three files, `typecheck:tests` | clean |
| Acceptance greps | 10 `'(panel\|conflict\|name):` titles, 14 `declareLightAndDarkScans(`, 1 `'dataset:`, 5 `newContext`, fixture 163 lines |
| RED `tests/e2e-runs/209-15-red.sh` → `tests/e2e-runs/209-15-red` | wrapper exit 1, not void; 22 failed, 3 passed (`dataset:`, base setup and teardown). `git status --porcelain -- apps packages tests` was empty afterwards |
| Import grep (Task 2) | no other project imports `adminPendingTasks.fixture` or `adminNominationReviewData`. The only other hit is the project's own `utils/adminNominationReviewRows.ts` (plan 14) |
| GREEN `tests/e2e-runs/209-15-admin-nomination-review` | wrapper exit 0, not void, 49/49 passed: 47 in the project plus base setup and teardown. 0 failed, flaky or did not run; the `afterAll` leftover assertion ran |
| `assert:a11y-scan-wiring`, `assert:e2e-coverage-tags` (973 in the default run), `assert:comment-hygiene`, `assert:test-keys-scope` | all exit 0 |

**Red against expectation:**
- (1), (2), (4), (5) failed waiting for the panel row (`openPanelOf` count 1), as expected.
- (3) failed on its positive control (the admin's panel), not on its read-only half, as expected.
- (6) failed at `openQueue` (queue table), as expected.
- (7), (8), (9) timed out at the `profile-name-request-open` click, as expected. Each took the 180 s test budget because the click has no bound of its own.
- (10) passed its absence half (D offers no request) and failed on `profile-name-request-pending` in act-as, as expected.
- Scans:
  - Panel: failed at proveReach (status text), as expected.
  - Name Approve and Reject: failed at reach (queue table), as expected.
  - Request dialog: failed at reach (the open click), as expected.
  - Confirm prompt: failed at reach, in `openPanelOf`. The plan said proveReach. Its reach opens the panel row before pressing confirm, so the missing panel stops it first. The cause is still the served application.
  - Pending/notice: failed at proveReach (`profile-name-request-pending`). The plan said reach. Its reach only opens the profile, so the missing component shows first at proveReach. Same cause.
- `dataset:` was green.

**Deltas:**
- Against `208.1-full` (926): `admin-nomination-review` went from 0 to 47 (+47, of which +25 came from plan 14 and +22 from this plan). Every other project is +0.
- Against the last covering run `209-14-perm-closed-project` (951): +22, all in this project. No title was removed.
- The 22 added titles are the ten `panel:`/`conflict:`/`name:` tests and twelve scans: `admin-contestant-nominations-panel`, `admin-contestant-nomination-confirm-prompt`, `contestant-profile-name-request-dialog`, `contestant-profile-name-request-notices`, `admin-pending-tasks-name-approve` and `admin-pending-tasks-name-reject`, each also with `(dark)`.
- **Summed total for plan 16's full run: 926 + 47 = 973**, which equals 951 + 22 and matches `assert:e2e-coverage-tags`' 973.
- No covering run was made: this plan changes only the project's own spec, fixture and data module.
- `admin-account-flows.spec.ts:161` did not run here; it is not in this project.

**Red script:** `tests/e2e-runs/209-15-red.sh` (git-ignored, like plan 14's) reverse-applies these diffs:
- plan 11's, from `bc998c659^`: `NominationsPanel.*`, the components barrel `index.ts` and the admin contestant `+page.svelte`;
- plan 12's, from `eadf05945^`: `nameChangeRequest/` and the profile `+page.svelte`;
- the queue route and `lib/admin/pendingTasks`, from `9648a9b8b^`.

It first checks that no file outside those paths imports `NominationsPanel`, `nameChangeRequest`, `admin/pendingTasks` or `pending-tasks`. `entityNotices.svelte.ts`, the data writer, plan 06's extraction, `route.ts`, AdminNav and the catalogues stay applied.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug, test] A press during the panel's redraw lost its prompt**
- **Found during:** trial run 1 (before the commit).
- **Issue:** the page announces a panel write's result before it reloads its data. It then redraws the panel (`{#key nominationVersions}`), so a confirm pressed right after "The number was saved." opened a prompt that the redraw dropped.
- **Fix:** `writeInPanel` sets a property on the panel element before the write. After the write it waits for the status text, then until the panel element no longer carries that property. Symbol saves, confirms, unconfirms and Confirm all all go through it. The page is unchanged: a person cannot press within that gap.
- **Commit:** `aba2cb869`

**2. [Rule 1 - Bug, test] "Confirmed a nomination" also matched "Unconfirmed a nomination"**
- **Found during:** trial run 2.
- **Fix:** the history entries are filtered on `admin-contestant-history-action` with the whole label (`^…$`). The test also asserts the unconfirm entry.
- **Commit:** `aba2cb869`

**3. Titles carry no apostrophe**, so Prettier keeps them single-quoted and the plan's acceptance grep `'(panel|conflict|name):` counts all ten.

**4. The first `panel:` test links A through `admin_nomination_actions` rather than the queue UI.** The UI link is in the third `conflict:` test. This is logged in the operator decisions.

**5. Lost runs:** `tests/e2e-runs/209-15-trial-1/2/3` were debugging runs made before the commit and are not evidence. Trial 3 ran the whole project on the final code and was 49/49.

## Operator decisions

Six entries are logged under `## 209-15` in `209-OPERATOR-DECISIONS.md`:
- the RPC link in the first panel test;
- `writeInPanel`;
- un-dismissing the rejected request to show a pending request beside a decision;
- the scan of the inline confirm prompt;
- the link info question as the unsaved profile edit;
- one hook set shared by the three nested describes.

## Notes for plan 16

- The full run should expect **973** tests: 926 from `208.1-full`, +25 from plan 14 and +22 from this plan. `admin-nomination-review` should have 47.
- The `{#key nominationVersions}` redraw is announced before the data reload. Any spec that presses a panel control right after a panel write must wait for the redraw (`writeInPanel`).
- The red name tests timed out (180 s each) because they press `profile-name-request-open` without a visibility bound. Adding `await expect(...).toBeVisible({ timeout: TIMEOUTS.page })` in `fillNameRequest` would make such a regression fail fast. This was not changed after the red run, to keep the evidence on the committed code.
- Docs: plan 11's and plan 12's notes still apply (document `NominationsPanel`, `NameChangeRequest` and `createEntityNotices`).

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: tests/tests/specs/admin/admin-nomination-review.spec.ts
- FOUND: tests/tests/fixtures/admin/adminPendingTasks.fixture.ts
- FOUND: tests/tests/utils/adminNominationReviewData.ts
- FOUND: commit aba2cb869
- FOUND: tests/e2e-runs/209-15-red (wrapper-exit 1, no VOID marker), tests/e2e-runs/209-15-admin-nomination-review (wrapper-exit 0, no VOID marker)
- No tracked file was deleted by `aba2cb869` (`git diff --diff-filter=D` empty)
