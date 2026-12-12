---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 12
subsystem: frontend
tags: [contestant, profile, svelte5, name-request, notices, i18n, act-as]
requires:
  - phase: 209-06
    provides: EntityProfileFields with testIdPrefix
  - phase: 209-07
    provides: dataWriter.requestNameChange, getNotices, dismissNotice; EntityNotices / EntityNames
  - phase: 209-01
    provides: request_entity_name_change (OV002 under locked, OV009 unconfirmed), get/admin_get_entity_notices, dismiss_contestant_notice
provides:
  - "#lib/contestant/utils/entityNotices.svelte.ts: createEntityNotices(getTarget, { writer? }) -> { current, failed, dismissing, load(), dismiss(id) }; parentNoticeOf(notices, nominationId); NoticesTarget, EntityNoticesState"
  - "#contestant/components/nameChangeRequest: NameChangeRequest and NameChangeRequestProps"
  - "the profile's name change request, pending state and decided notices (read-only in act-as)"
  - "contestantApp.basicInfo.nameRequest.* in seven locales"
affects: [209-13, 209-15, 209-16]
tech-stack:
  added: []
  patterns:
    - "A notices helper with $state behind getters; overlapping reads apply only the latest; a failure keeps the state and names which call failed"
    - "A dialog's EntityProfileFields values held as $state.raw and replaced on each edit, because Input structuredClones its object value"
key-files:
  created:
    - apps/frontend/src/lib/contestant/utils/entityNotices.svelte.ts
    - apps/frontend/src/lib/contestant/utils/entityNotices.test.ts
    - apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.svelte
    - apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.type.ts
    - apps/frontend/src/lib/contestant/components/nameChangeRequest/NameChangeRequest.svelte.test.ts
    - apps/frontend/src/lib/contestant/components/nameChangeRequest/index.ts
  modified:
    - apps/frontend/src/lib/contestant/components/README.md
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/contestantApp.basicInfo.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "A name request is offered only in locked-confirmed and not while contestant editing is locked (D-68; the backend refuses it under locked)"
  - "The request dialog is filled with the pending request's names when one is pending; Send needs every required name and a change from the held names"
  - "A locked or not-confirmed refusal re-reads the page's data through rereadPageData"
  - "No tracking event for the request or the dismissal"
requirements-completed: [ADMIN-05, ADMIN-08]
duration: ~55min
completed: 2026-12-05
---

# Phase 209 Plan 12: The profile's name change request Summary

**A contestant whose names are locked because the entity is confirmed can ask the administrators for new names from the profile, in a dialog of the profile's own `EntityProfileFields`. The profile shows the pending request and each approved or rejected outcome, a rejection's reason as text, until the contestant dismisses it. In act-as the same is shown read-only. `perm-candidate-editing` and its 110-project closure are green, 732 tests, delta 0.**

## Performance

- **Started:** 2026-12-05T02:30Z
- **Completed:** 2026-12-05T03:30Z (of which 40 min is the E2E run)
- **Tasks:** 2 of 2
- **Files:** 6 created, 3 modified (plus 7 catalogues and the generated key type)

## Accomplishments

- **`createEntityNotices(getTarget, { writer = prepareDataWriter })`** reads through `getNotices`. The target is `{ type, id, asAdmin }`, and the read is made as an administrator when `asAdmin` is set.
  - A thrown read keeps `current` and sets `failed = 'load'`. A refused read (`undefined`) holds nothing.
  - A read that lands after a later one is dropped.
  - `dismiss(id)` refuses in act-as. When the writer answers ok it removes the notice locally and reads again. A failure or a throw keeps the state and sets `failed = 'dismiss'`.
  - `dismissing` holds the id in flight.
- **`parentNoticeOf(notices, nominationId)`** answers the newest `kind: 'parent'` notice of that nomination. Plan 13 uses it.
- **`NameChangeRequest`** takes the props `type`, `currentNames`, `nameState`, `editingLocked`, `actAs`, `notices`, `requestNameChange` and `onStale`.
  - **Open button** (`profile-name-request-open`): shown only when `nameState === 'locked-confirmed'`, editing is not locked and no one acts as the entity. It reads "Change your request" while a request is pending.
  - **Dialog** (`profile-name-request-dialog`): a `Modal` holding `<EntityProfileFields … nameEditable testIdPrefix="name-request-">`. It has no colour, image or lockedRows. Its intro sentence (`$props.id()`) is the fields' `nameNoteId`, and the fields are in the document only while the dialog is open.
  - **Send:** sends a candidate's trimmed `{ first_name, last_name }`, or an organization's `normalizeLocalizedName`d `{ name, short_name? }`. On `ok` the dialog closes and the notices are read again. `locked`, `not-confirmed`, `forbidden` and `failure` each show their sentence in `role="alert"` (`-problem`) and keep the values. `locked` and `not-confirmed` also call `onStale`.
  - **Pending request:** `profile-name-request-pending`, rendered with `role="status"` and "Requested: {names}. Waiting for the administrators."
  - **Decided notices:** each is a `profile-name-request-notice` with the approved or rejected sentence. A rejection's reason appears in a `<dl>` (`-reason`) as text. Each notice has a Dismiss button (`-dismiss`), not rendered in act-as. Two failure lines exist: `-dismiss-failed` and `-load-failed`.
- **The profile** builds the helper over `contestantCtx.selectedEntity` and `contestantCtx.actAs`, read at the use site, and reads in an `$effect`. It renders `NameChangeRequest` in the identity section, after the name sentence and its `ContactSupport`, which stays. `requestNameChange` calls `prepareDataWriter().requestNameChange({ type, id, names })` and never goes through Save. `onStale` is `rereadPageData(LOG_LABEL)`.

## Task Commits

1. **Task 1 RED:** `eadf05945` test(209-12): add failing tests for the entity notices helper. Test Files 1 failed: the module was missing.
2. **Task 1 GREEN:** `84aeb672d` feat(209-12): the entity notices helper and the name-request strings. 12/12.
3. **Task 2 RED:** `1d0ed1cb7` test(209-12): add failing tests for the profile's name change request. The component module was missing, and the 4 new page cases were red while the 71 existing ones were green.
4. **Task 2 GREEN:** `4dcc54f59` feat(209-12): request a name change from the profile and see its outcome. This is the last code commit.

## Checks

- `yarn vitest run src/lib/contestant/utils`: 17 files, 357 tests passed. It ran after `paraglide:compile`, `generate:translation-key-type` and `svelte-kit sync`.
- `NameChangeRequest.svelte.test.ts`: 20/20. The profile `page.svelte.test.ts`: 76/76, of which 71 are unchanged and 5 are new.
- **Whole frontend unit suite:** 402 files passed and 1 skipped; 11482 tests passed and 33 skipped.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings over 3740 files.
- `yarn lint:check`: exit 0.
- `yarn assert:comment-hygiene`: 0 violations. `yarn assert:i18n-catalog-namespaces`: 0 violations over 1123 keys.
- **Acceptance greps:**
  - in `NameChangeRequest.svelte`: `<EntityProfileFields` 1, `@html` 0, `locked-confirmed` 2;
  - `nameRequest` is in each of the seven `contestantApp.basicInfo.json`.
- **`git diff a4569c417 -- '**/profile/page.svelte.test.ts'`:** 124 insertions and 0 deletions. No `-` line exists, so no existing assertion changed. The additions are:
  - an import of `polyfillDialogs`;
  - a `vi.hoisted` block with `getNotices`, `requestNameChange` and `dismissNotice`;
  - a `vi.mock('#lib/contexts/utils/prepareDataWriter.ts', …)`;
  - the new `describe('profile page — a name change request')`.
- **Contestant-dir check:** `git log a4569c417..HEAD -- apps/frontend/src/routes/contestant/ apps/frontend/src/lib/contexts/contestant/ apps/frontend/src/lib/contestant/` lists only 209-06's three commits and this plan's four.
- **Tracking grep:** `grep -rn "track(" apps/frontend/src/routes/contestant apps/frontend/src/lib/contestant | grep -v "untrack("` finds 1 match, `RegistrationModeSelector.svelte:82: track('registration_modeChosen', { mode });`. The plan's premise that the Contestant App defines no tracking is therefore not exact. No event was added for this plan: the `contestant_requests` row and the admin's audited decision are the record. See OPERATOR-DECISIONS.

## Targeted E2E

The command ran on a clean `apps packages tests` tree at HEAD `4dcc54f59`; `worktree-status.txt` lists only `.planning/config.json`:
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up >/dev/null 2>&1; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-12-perm-candidate-editing --no-db-reset --no-watch --project perm-candidate-editing'`

**Result:**
- wrapper exit 0, not void (no `VOID-host-suspend.txt`);
- 732 expected in 39.6 min: 0 unexpected, 0 flaky, 0 skipped, 0 that did not run;
- preflight: 1 success, 0 failures;
- restore: ok.

| Project | 208.1-full | 209-12-perm-candidate-editing | Delta |
|---|---|---|---|
| perm-candidate-editing | 36 | 36 | 0 |
| perm-organization-editing | 47 | 47 | 0 |
| perm-contestant-nominations | 164 | 164 | 0 |
| perm-unnominated-entities | 76 | 76 | 0 |
| perm-answers-locked | 6 | 6 | 0 |
| admin-contestants | 46 | 46 | 0 |
| admin-account-flows | 25 | 25 | 0 |
| contestant-a11y-scan | 41 | 41 | 0 |
| contestant-journey | 3 | 3 | 0 |
| all other 101 closure projects | 288 | 288 | 0 |
| **Total (110 projects)** | **732** | **732** | **0** |

The `project | file | title` sets of the 110 projects equal `208.1-full`'s: the symmetric difference is empty, so no title changed. `admin-account-flows` ran 25/25, and the deferred `admin-account-flows.spec.ts:161` did not recur. The axe scans of the profile (`contestant-a11y-scan`) pass with the new section on confirmed entities.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The dialog's fields refused a `$state` proxy**
- **Found during:** Task 2 GREEN
- **Issue:** `Input` calls `structuredClone` on an object value, which fails on a deep `$state` proxy (`DataCloneError`) for an organization's localized name.
- **Fix:** the dialog's values are `$state.raw`, and each edit replaces the object.
- **Commit:** `4dcc54f59`

**2. [Rule 2 - Missing critical] No request is offered while contestant editing is locked**
- **Issue:** `nameState` reads `locked-confirmed` for a confirmed entity even under the answers lock, yet D-68 and plan 01 refuse a request then.
- **Fix:** added the prop `editingLocked`, which the page passes as `contestantCtx.answersLocked`.
- **Commit:** `4dcc54f59`

**3. [Interface] Extra props and members**
- **Changes:**
  - The component takes `editingLocked`, `requestNameChange` and `onStale` beyond the plan's list.
  - The helper also exposes `dismissing`. Its `failed` is `'load' | 'dismiss' | undefined`, so the UI can say which call failed.
  - The helper takes an optional `{ writer }` for tests.
- **Commit:** `84aeb672d` and `4dcc54f59`

**4. [Test fix] One new page case asserted interpolated text**
- **Issue:** the page test's `t` interpolates only the placeholders of its own sentences, so it never renders the names.
- **Fix:** the case asserts the key instead. The interpolation is covered in the component test. Only a test added by this plan was changed.

## Operator decisions

These are recorded in `209-OPERATOR-DECISIONS.md` under "209-12":
- no request while editing is locked;
- the dialog is filled from the pending request;
- `onStale` re-reads the page's data;
- a failed notices read still offers the request;
- no tracking event;
- the Dismiss wording and the catalogue quality.

## Known Stubs

None.

## TDD Gate Compliance

Each task's RED commit precedes its GREEN commit: `eadf05945` before `84aeb672d`, and `1d0ed1cb7` before `4dcc54f59`.

## Notes for Later Plans

- **Plan 13 (nominations page):** `createEntityNotices(() => entity && { type, id, asAdmin: !!contestantCtx.actAs })`, then call `notices.load()` in an `$effect`. Use `parentNoticeOf(notices.current, nomination.id)` per nomination, and `notices.dismiss(id)` for the dismissal, which is a no-op in act-as. `failed` is `'load' | 'dismiss'`. The writer is `prepareDataWriter`, so a page test mocks `#lib/contexts/utils/prepareDataWriter.ts`, as the profile test now does.
- **Plan 15 (E2E):**
  - Test ids: `profile-name-request-open`, `-dialog`, `-submit`, `-cancel`, `-problem`, `-pending`, `-notice`, `-reason`, `-dismiss`, `-dismiss-failed` and `-load-failed`.
  - Fields: `name-request-profile-first-name`, `-last-name`, `-name` and `-short-name`.
  - Send stays disabled until a name differs from the held one. The dialog is open when its `<dialog>` has `open`.
  - The fields exist only while the dialog is open.
- **Plan 16 (docs):** add `NameChangeRequest` and `createEntityNotices` to the components skill and docs. The README row is in place.

## Self-Check: PASSED

- FOUND: `entityNotices.svelte.ts`, `entityNotices.test.ts`, `NameChangeRequest.svelte`, `NameChangeRequest.type.ts`, `NameChangeRequest.svelte.test.ts` and the barrel `index.ts`
- FOUND: `tests/e2e-runs/209-12-perm-candidate-editing/results.json` (wrapper-exit 0, restore ok)
- FOUND commits `eadf05945`, `84aeb672d`, `1d0ed1cb7` and `4dcc54f59`
- No tracked file was deleted between `eadf05945~1` and `4dcc54f59`: `git diff --diff-filter=D` is empty.
