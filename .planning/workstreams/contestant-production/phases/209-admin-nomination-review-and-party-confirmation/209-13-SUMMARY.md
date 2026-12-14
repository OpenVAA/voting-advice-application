---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 13
subsystem: frontend
tags: [contestant, nominations, notices, svelte5, i18n, act-as]
requires:
  - phase: 209-12
    provides: createEntityNotices, parentNoticeOf
  - phase: 209-07
    provides: dataWriter.getNotices, dismissNotice
  - phase: 209-01
    provides: parent notice details, dismiss_contestant_notice
provides:
  - "#lib/contestant/nominations: parentNoticeSentence(notice, nomination, type) -> { key, values }; ParentNotice, ParentNoticeSentence"
  - "the nominations page's parent outcome notice per card (nomination-parent-notice, -reason, -dismiss, -dismiss-failed) and contestant-nominations-notices-load-failed"
  - "contestantApp.nominations.parentNotice.* in seven locales"
affects: [209-14, 209-15, 209-16]
tech-stack:
  added: []
  patterns:
    - "A notice's sentence is a pure function of the notice and the nomination, tested apart from the page, because the page test's t answers keys only"
key-files:
  created:
    - apps/frontend/src/lib/contestant/nominations/parentNotice.ts
    - apps/frontend/src/lib/contestant/nominations/parentNotice.test.ts
  modified:
    - apps/frontend/src/lib/contestant/nominations/index.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/page.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/contestantApp.nominations.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "A removed notice names no party: its details hold only the deleted entity's id"
  - "Linked and created name the nomination's current parent when it is the notice's party; otherwise an 'accepted' sentence names what was asked for"
  - "The notice sits under the card's rows, since rejected and removed nominations have no parent row"
  - "A dismissal re-reads the page data with rereadPageData (invalidateAll, which covers the entity dependency) and focuses the card"
requirements-completed: [ADMIN-05]
duration: ~70min
completed: 2026-12-05
---

# Phase 209 Plan 13: Parent outcome notices on the nominations page Summary

**Each nomination card on the Contestant App's nominations page now shows what came of a requested party or alliance: linked to the party it names, added as it, not accepted (with the reason as text), or the party it stood under removed. The contestant can dismiss the notice. In act-as the notice is read as an administrator and shown without Dismiss. `perm-candidate-editing` and its 110-project closure, which holds `perm-contestant-nominations`, are green: 732 tests, delta 0.**

## Accomplishments

- **`parentNoticeSentence(notice, nomination, type)`** in `#lib/contestant/nominations` answers `{ key, values }`:
  - `linked` / `created` name the party the nomination stands under now (`name`, else `shortName`), when its `entityId` is the notice's `parent_entity_id`;
  - otherwise `accepted` names the requested name;
  - `rejected` names the requested name;
  - `removed` names nothing.
  - Each key has a `candidate` (party) and an `organization` (alliance) form.
- **The page** builds `createEntityNotices(() => entity && { type, id, asAdmin: !!contestantCtx.actAs })` and loads it in an `$effect`. Each card takes `parentNoticeOf(notices.current, nomination.id)` and, when there is one, renders under its rows:
  - `nomination-parent-notice` with the sentence;
  - the reason in a `<dl>` as text (`nomination-parent-notice-reason`, `whitespace-pre-line`, no `@html`);
  - Dismiss (`nomination-parent-notice-dismiss`) only outside act-as;
  - on a failed dismissal, `nomination-parent-notice-dismiss-failed` as `role="alert"` on that card.
- **Dismiss** calls `notices.dismiss(id)`, which writes only the request row, so no nomination is written and nothing is unconfirmed. On success the page re-reads its data with `rereadPageData` and moves focus to the card (`tabindex="-1"`), because the Dismiss button is gone.
- A failed notices read shows `contestant-nominations-notices-load-failed` above the cards, and the cards stay.
- The page's component doc gains a section "What came of a requested parent" and an accessibility line.

## Task Commits

1. **Task 1 RED:** `73362e582` test(209-13): add failing tests for the parent outcome notices on the nominations page. The module test failed because the module was missing; the 12 new page cases were red and the 63 existing ones green.
2. **Task 1 GREEN:** `4ef6e02fb` feat(209-13): show what came of a requested parent on the nominations page. This is the last code commit. 83/83 in the two files.
3. **Task 2:** the E2E run (artifacts, not committed).

## Checks

- **Whole frontend unit suite** (after `paraglide:compile`, `generate:translation-key-type` and `svelte-kit sync`): 403 files passed and 1 skipped; 11530 tests passed and 33 skipped.
- `yarn workspace @openvaa/frontend check`: 0 errors and 0 warnings over 3756 files.
- `yarn lint:check`: exit 0. Prettier: clean.
- `yarn assert:comment-hygiene`: 0 violations. `yarn assert:i18n-catalog-namespaces`: 0 violations over 1137 keys.
- **Acceptance greps:**
  - `parentNotice` is in each of the seven `contestantApp.nominations.json`;
  - `nomination-parent-notice` appears 4 times in the nominations `+page.svelte`;
  - `@html` appears 0 times there, as at `a4569c417` (0).
- **`git diff a4569c417 -- '**/nominations/page.svelte.test.ts'`:** 179 insertions and 0 deletions. The additions are:
  - the `EntityNotices` and `ActAsState` type imports;
  - an optional `actAs?` member of the test's `Box`;
  - a `vi.hoisted` `getNotices` / `dismissNotice`;
  - the `vi.mock('#lib/contexts/utils/prepareDataWriter.ts', …)`;
  - the new `describe('the nominations page — what came of a requested parent')` with 12 cases. They cover each outcome, the organization sentence, the reason as text, the requested line kept, dismiss ok (no nomination write, data re-read, focus) and failure, act-as read as admin without Dismiss, and a failed read.
- **Contestant-dir check:** `git log a4569c417..HEAD` over the contestant dirs lists only 209-06's three commits, 209-12's four and this plan's two.

## Targeted E2E

- **Tree:** the command ran at HEAD `4ef6e02fb` on a clean `apps packages tests/tests` tree. `worktree-status.txt` lists only `.planning/config.json`.
- **Command:** `flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-13-perm-candidate-editing --no-db-reset --no-watch --project perm-candidate-editing'`
- **Closure:** `tests/playwright.config.ts:358` declares `perm-contestant-nominations`, which is in the closure of `perm-candidate-editing` (`:360`).
- **Result:**
  - wrapper exit 0 and not void (no `VOID-host-suspend.txt`);
  - 732 expected in 39.0 min: 0 unexpected, 0 flaky, 0 skipped and 0 that did not run;
  - preflight: 1 success and 0 failures;
  - restore: ok.

| Project | 208.1-full | 209-13-perm-candidate-editing | Delta |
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

The `project | file | title` sets of the 110 projects equal `208.1-full`'s: the symmetric difference is empty, so no title changed. `admin-account-flows` ran 25/25, and the deferred `admin-account-flows.spec.ts:161` did not recur.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The removed sentence cannot name the party**
- **Issue:** the plan's sentence was "The party {party} was removed". A removed notice's details hold only the deleted entity's id, and `requested` is null.
- **Fix:** the sentence names no party.
- **Commit:** `4ef6e02fb`

**2. [Interface] A pure sentence module and an `accepted` fallback**
- **What:** `parentNoticeSentence` lives in `lib/contestant/nominations/parentNotice.ts`, a file beyond the plan's list, with its own test.
- **Why the module:** the page test's `t` answers keys only, so the party a sentence names is tested there.
- **The fallback:** a linked or created notice whose party is not the nomination's current parent reads `parentNotice.accepted.*`.
- **Keys:** each sentence has candidate and organization forms.
- **Commit:** `73362e582`, `4ef6e02fb`

**3. [Placement] The notice is under the card's rows, not in the parent row's `line`**
- **Issue:** a rejected or removed nomination has no parent row.

**4. [Refresh] `rereadPageData` in place of `invalidate(CONTESTANT_ENTITY_DEPENDENCY)`**
- **What:** the dismissal re-reads the page data with `rereadPageData`.
- **Why:**
  - the page's other write already re-reads this way;
  - `invalidateAll` includes the entity dependency;
  - the page test's `$app/navigation` mock exposes only `invalidateAll`, and editing it would have changed an existing line.

**5. [Rule 2 - a11y] Focus after a dismissal and a load-failure line**
- **What:** after a dismissal focus moves to the card, and a failed read of the notices is stated in a line.

## Operator decisions

These are in `209-OPERATOR-DECISIONS.md` under "209-13":
- the removed sentence without a name;
- the linked and created party, and the accepted fallback;
- the candidate and organization forms;
- the placement under the rows;
- `rereadPageData`;
- the load-failure line;
- no tracking event;
- catalogue quality.

## Known Stubs

None.

## TDD Gate Compliance

RED `73362e582` precedes GREEN `4ef6e02fb`.

## Notes for Later Plans

- **Plan 14 (E2E after an admin decision):**
  - Test ids: `nomination-parent-notice`, `nomination-parent-notice-reason`, `nomination-parent-notice-dismiss`, `nomination-parent-notice-dismiss-failed`, `contestant-nominations-notices-load-failed`. Each notice is inside its `contestant-nomination` card (`data-nomination-id`).
  - The en sentences are:
    - "Your requested party was linked to {party}.";
    - "Your requested party was added as {party}.";
    - "Your requested party {requested} was not accepted.";
    - "The party this nomination stood under was removed. This nomination has no party now.";
    - the organization forms say "alliance".
  - The notices load after mount, through the client, so wait for the locator rather than reading the SSR markup.
  - Act-as renders no Dismiss.
- **Plan 16 (docs):** add `parentNoticeSentence` and the nominations-page notice to the components skill and the docs.

## Self-Check: PASSED

- FOUND: `apps/frontend/src/lib/contestant/nominations/parentNotice.ts`, `parentNotice.test.ts`
- FOUND: `tests/e2e-runs/209-13-perm-candidate-editing/results.json`, with wrapper-exit 0 and restore ok
- FOUND commits `73362e582` and `4ef6e02fb`
- No tracked file was deleted between `73362e582~1` and `4ef6e02fb`: `git diff --diff-filter=D` is empty.
