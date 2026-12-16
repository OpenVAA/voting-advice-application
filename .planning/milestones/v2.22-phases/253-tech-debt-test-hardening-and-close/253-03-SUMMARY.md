---
phase: 253-tech-debt-test-hardening-and-close
plan: 03
subsystem: frontend (Supabase adapter entity read, contestant tasks, selection order, test utilities)
tags: [frontend, supabase-adapter, type-safety, contestant, refactor, i18n-tests]
requires: [253-02]
provides:
  - the entity read with get_entity_user_data's four nullable columns read at their declared type
  - closedReasonOf, the closed-entry reason rule, called by the entity home and ContestantNav
  - listedElections, the elections a selection step lists, called by the Voter App's and the Contestant App's elections steps
  - lib/i18n/tests/catalogue.testUtils.ts, the English catalogue reader for tests
affects: [every signed-in contestant page, the contestant menu, voter /elections, the nomination editor's elections step]
tech-stack:
  added: []
  patterns: [pure structural rule in $lib/contestant/tasks returning a message key; callers render the sentence]
key-files:
  created:
    - apps/frontend/src/lib/contestant/tasks/closedReason.ts
    - apps/frontend/src/lib/contestant/tasks/closedReason.test.ts
    - apps/frontend/src/lib/i18n/tests/catalogue.testUtils.ts
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
    - apps/frontend/src/lib/contestant/tasks/index.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
    - apps/frontend/src/lib/dynamic-components/navigation/contestant/ContestantNav.svelte
    - apps/frontend/src/lib/contestant/utils/entityDescriptor.test.ts
    - apps/frontend/src/lib/routes/selectionOrder.ts
    - apps/frontend/src/lib/routes/selectionOrder.test.ts
    - apps/frontend/src/routes/(voters)/elections/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/elections/+page.svelte
decisions:
  - An organization's entity carries no firstName/lastName keys (they are not OrganizationData fields); a candidate's are `?? ''`; subtype null becomes ''; order is set only when stored (a number has no empty literal)
  - The whole-object `as LocalizedEntityData` stays, with one comment line: the localized columns still come through toDataObject's untyped result
  - closedReasonOf(state, entityType) returns { reason, key } or undefined; both callers keep their own { reason, sentence } shape
  - translations.test.ts is not switched to the catalogue utility (it reads whole files of every locale; v2.21 changes it)
metrics:
  completed: 2026-12-14
  tasks: 3
  commits: 8
requirements-completed: [SC-2]
---

# Phase 253 Plan 03: frontend tech debt Summary

The entity read no longer erases `get_entity_user_data`'s nullability. The closed-entry reason and the elections-listing rule are each written once. The English catalogue is read for tests by one shared utility.

## Commits

| Task | Commit | What |
|---|---|---|
| 1 (RED) | `deda41596` | Two adapter cases: an organization row with the four columns null, and a candidate row with all four stored |
| 1 (GREEN) | `fe6dbe3f7` | The four columns are destructured out of the typed row and discharged where the entity is built. There is no row cast |
| 2 (RED) | `24e222425` | `closedReason.test.ts`, 6 cases plus a barrel case |
| 2 | `d197070ef` | `closedReasonOf` is exported through `index.ts`, and the home and `ContestantNav.svelte` call it |
| 2 | `07a74ae09` | `catalogue.testUtils.ts` (`englishNamespace`, `englishMessage`), used by `entityDescriptor.test.ts` |
| 2 (item 7, RED) | `8f8627c6d` | 3 `listedElections` cases in `selectionOrder.test.ts` |
| 2 (item 7) | `e3d22eae3` | `listedElections` sits beside `usesSingleConstituencyGroup`. Both elections steps call it |

## Task 1: the entity read (D-07)

- **RED** (`deda41596`): the organization case failed with `expected {...} to not have property "firstName"`, received `null`. The candidate case passed. It pins the unchanged values.
- **GREEN** (`fe6dbe3f7`): 345/345 in `supabaseDataWriter.test.ts`. `as Record<string, unknown>` is gone, and `toDataObject` receives the rest of the typed row.
- **What the candidate branch makes non-null:** `first_name` and `last_name`. The candidate SELECT in `503-entity-rpcs.sql` reads `c.first_name` and `c.last_name`, and `102-entities.sql` declares both `NOT NULL`. Only the organization branch selects `NULL::text`. `sort_order` and `subtype` are nullable columns in both tables, so they can be null in either branch.
- **Readers checked for a `null` dependency:** none. `entityUserDataState.svelte.ts:706,710` tests `'firstName' in entity`, so leaving the keys out for an organization is the safer shape. Before this change an organization's `firstName: null` would have reached `.trim()` on that path. `contestantContext.svelte.ts:100` reads names only for a candidate. Nothing in the contestant app reads `subtype` or `order` from the entity data.
- **The whole-object cast stays:** `name`, `shortName`, `info` and `customData` still come out of `toDataObject` as `unknown`. A one-line comment says so.

## Task 2: the reason rule, the catalogue reader, items 3, 4, 6, 7

**The rule, as each caller wrote it before extraction.** Home (`+page.svelte`): a nomination task that is `incomplete` gives `noNomination.<servedEntityTypeOf(type)>`. Otherwise, a known state with the preview not open gives `preview` when a questions task exists, else `previewNoQuestions`. Otherwise there is no reason. Menu (`ContestantNav.svelte`): the same three branches, with the same type lookup and the same questions-task test (`find` in place of `some`). The two rules were identical, so no difference had to be recorded.

- **RED** (`24e222425`): the module was missing, so the suite failed to load. **GREEN:** 218 tests passed in `lib/contestant/tasks`. `page.svelte.test.ts` and `ContestantNav.svelte.test.ts` passed unchanged, 111 tests. The menu's unused `nomination` local was removed.
- **Catalogue reader:** it moved to `lib/i18n/tests/catalogue.testUtils.ts`. The default Vitest include does not match `*.testUtils.ts`, the same as the five existing `*.testUtils.ts` files. Other tests that read `messages/`:
  - `translations.test.ts` and `compiledMessages.test.ts` read whole files of every locale for structure checks, not one English key. On top of that, v2.21 (`854e84d00`) changes `translations.test.ts`.
  - `inputMessages.test.ts` reads `components.json` of every locale.

  None of the three reads the catalogue the way the utility does, so none was switched.
- **Item 3/9 (`inFreshContext`):** `grep -rn inFreshContext tests/` returns nothing, so it is gone.
- **Item 4:** `|| '(root)'` occurs once, at `utils/rpcAnswer.ts:20`. The other `path.join('.')` sites (`parseOutcome.ts:50`, `supabaseDataWriter.ts:950`, `supabaseAdminWriter.ts:974`) format paths differently on purpose. Done.
- **Item 6:** `electionsHeldIn` is gone, and `selectionOrder.ts` and `impliedParams.ts` hold no `try`. Done.
- **Item 7:** the grep found a copy.
  - The first rule, "while a group is chosen first, the elections held in the chosen constituencies, else all elections", was on both the voter `/elections` page and the Contestant App's nomination elections step, where the latter applied it over `admissible`. It now lives in `listedElections` in `$lib/routes/selectionOrder.ts`. RED was 3 failed. GREEN was 699 passed across `lib/routes` and the two route folders.
  - The second rule is the constituencies step's elections: all when one group is chosen first, else the selected ones. It is not duplicated. The Contestant App's `constituenciesStepChoice` has a different else-branch (`choiceAmong`, with kept sections and single-constituency exclusion), so only the trivial single-group branch is shared.
- **Gates:** frontend unit 12235 passed and 33 skipped (12225 + 7 + 3). `yarn workspace @openvaa/frontend check` gave 0 errors. `yarn lint:check` exited 0. `yarn format:check` exited 0.

## Task 3: targeted E2E

Served projects: every signed-in contestant project (the entity read), every project that shows the home or the menu reason, voter `/elections` (voter projects) and the nomination editor's elections step (perm-contestant-nominations, perm-startfromcg). 253-01 measured perm-closed-project's chain at all 139 projects, so one run covers them all.

| Run | Result |
|---|---|
| `253-03-perm-closed-project` (after the last code commit `e3d22eae3`; 10:50-11:48Z) | wrapper-exit 0, restore ok, no void marker. `e2e-evidence.mjs` gives total 1034, passed 1034, failed 0, flaky 0, skipped 0, didNotRun 0. Each test has one result |

Against `252-final-2`, by (project, file, title) multiset: 139 projects in both runs. The only delta is the known +1 in invitation-landing (10 to 11), `a mailed link on the confirm page > when the page scripts fail to load, Continue posts the form itself and signs in`, from the 252 review fixes. Every other title is identical. Per project: contestant-journey 3, contestant-entry-scan 45, contestant-entry-phone 67, contestant-a11y-scan 46, contestant-identity-provider 34, perm-organization-editing 47, perm-contestant-nominations 164, perm-startfromcg 6, voter-journey 3. All equal 252-final-2. This plan adds no E2E test, so the running sum stays at +1 (invitation-landing).

## Deviations from Plan

1. **[Plan branch, item 7] Four files outside `files_modified`.** The item-7 grep found a copy, so as the plan directs, `selectionOrder.ts`, `selectionOrder.test.ts`, the voter `(voters)/elections/+page.svelte` and the nomination `(edit)/elections/+page.svelte` changed. Branch check: no branch-side commits on any of them. admin-content-editing's commits under `lib/routes` change `route.ts`, `appGates.test.ts` and `routeConsistency.test.ts` only.
2. **[Rule 1] The organization entity no longer carries `firstName: null`/`lastName: null`.** The keys are left out instead of being set to `''`, because `OrganizationData` has no such fields. The candidate keeps `?? ''`.
3. **`translations.test.ts` was not switched**, for the reasons given above.

## Branch check

After `git fetch` on 2026-12-14, `git log --cherry-pick --right-only HEAD...origin/<b>` was checked over the plan's files. Results: feat/voter-production-readiness `dab49d4ef` none. feat/v2.18-contestant-production `6c5d6bf6f` none. feat/admin-content-editing `7d4c30d90` touches only `lib/i18n/tests/translations.test.ts` and `overrides.test.ts`, which this plan leaves alone. Its home `+page.svelte` is identical to HEAD. akita-ship-wip `cf200e601` touches `supabaseDataWriter.integration.test.ts`, which is not changed here.

**For the final plan (D-13):** `origin/akita-ship-wip` is no longer contained in HEAD. `git merge-base --is-ancestor` is false, and `HEAD..origin/akita-ship-wip` holds 12 commits: the stack-slots commit `4c43b4865` and the VoiceOver-tests merge `cf200e601`. Some of them change tests.

## Self-Check: PASSED

The three created files exist. Commits deda41596, fe6dbe3f7, 24e222425, d197070ef, 07a74ae09, 8f8627c6d and e3d22eae3 are in `git log`. `253-03-perm-closed-project/wrapper-exit` is 0.
