---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 14
subsystem: admin-app
tags: [admin-app, form-actions, status-banner, contestants, pending-tasks, login, e2e, uat-gap, close-01, close-02]
requires: [248-08, 248-09, 248-12, 248-13]
provides:
  - "EntityFieldsForm ends in FormActions: Save primary in the sticky row, missing-name reason and changed warning above it, fields outcome as a static dismissible copy, no Cancel"
  - "Contestant page: one always-mounted sr-only live region (admin-contestant-announcer) for every outcome; page-top banner static and dismissible, other actions only"
  - "Question info and argument condensation: generate forms end in FormActions with a visible reason whenever Generate is disabled and not busy"
  - "ActionResultReport onDismiss; Pending tasks moves focus to the queue's table region (h1 when no table)"
  - "Login error is the kit StatusBanner (alert, messageId, dismissKey per refusal)"
  - "StatusBanner Dismiss message is type=button, so it never submits an enclosing form"
affects: [248-15, 248-16, 248-17]
tech-stack:
  added: []
  patterns:
    - "Message rule: each outcome is tagged with its action; the outcome of the section's own save goes to that section's FormActions as a static dismissible copy, every other outcome to the page-top static dismissible banner, and one always-mounted live region announces all of them"
key-files:
  created:
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/page.svelte.test.ts
    - apps/frontend/src/routes/admin/login/page.svelte.test.ts
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-14-e2e.md
  modified:
    - apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.svelte
    - apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.svelte.test.ts
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.type.ts
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/page.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/+page.svelte
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.argumentCondensation.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/ActionResultReport.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/ActionResultReport.type.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/ActionResultReport.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/page.svelte.test.ts
    - apps/frontend/src/routes/admin/login/+page.svelte
    - tests/tests/specs/admin/admin-contestants.spec.ts
    - tests/tests/specs/admin/admin-nomination-review.spec.ts
    - tests/tests/fixtures/admin/adminContestants.fixture.ts
    - tests/tests/fixtures/admin/adminNominationReview.fixture.ts
    - tests/tests/fixtures/admin/adminLoginPage.fixture.ts
    - tests/tests/utils/adminContestantsData.ts
    - tests/tests/utils/adminNominationReviewData.ts
key-decisions:
  - "248-14: the contestant page tags every outcome with its action; saveFields outcomes show above the fields' Save, all others in the static dismissible page-top banner; one always-mounted sr-only live region announces every outcome"
  - "248-14: a fields save refused over a newer row is shown only by the row's static changed warning, not also as an error copy above Save"
  - "248-14: the fields form gets no Cancel (several sections and a Back link; a Cancel would have no single meaning)"
  - "248-14: the login error is StatusBanner mode=alert, keeping the assertive announcement the page already made"
  - "248-14: the StatusBanner Dismiss message is type=button"
metrics:
  duration: "about 1 h 20 min"
  completed: 2026-12-17
---

# Phase 248 Plan 14: Contestant fields, generate forms, result report and login error Summary

**What changed:** the contestant fields form, both generate forms, the Pending tasks result report and the login error now follow the Admin App's save-row and message patterns (UAT gaps 5 and 6, "everywhere in the Admin App"). A kit bug turned up on the way: StatusBanner's Dismiss message had no `type`, so inside a form it submitted the form. It is now `type="button"`, and this applies to the question editor too.

## The message rule

Every outcome on the contestant page is tagged with the action that made it (`status.source`):
- The outcome of a fields save (`saveFields`) is shown above the fields' Save, in their FormActions row, as a static copy the admin can dismiss. Dismissing it returns focus to Save.
- A fields save refused over a newer row is shown only in the row's static `changed` warning, so the same sentence never appears twice. Its announcement still goes out.
- Every other action's outcome goes to the page-top banner (`admin-contestant-status`). That banner is now static and dismissible, and dismissing it moves focus to the h1.
- One always-mounted sr-only live region (`admin-contestant-announcer`) announces every outcome. It sits outside every `{#key}`, so a data reload that remounts the form keeps the same node; a unit test checks that it is the same element.

## Sections changed

- **Contestant fields** (`EntityFieldsForm`): ends in FormActions with Save as the primary button, which was `prominent` before. The row holds the missing-name reason (still focusable, and a press moves focus to the first empty name), the changed warning in `messages`, the fields status (`statusLive={false}`), and no Cancel.
- **Question info**: the form ends in FormActions. The three blocker banners and the job-running line are the row's messages, one of them always describing Generate while it is disabled and not busy.
- **Argument condensation**: the same. There are two new reasons, "Select an election first." (`generate.reasons.noElection`) and "Select at least one question." (`generate.reasons.noQuestions`). The job-running line now has an id and describes Generate. While a submit is loading, Generate shows its loading state and no reason.
- **Pending tasks**: `ActionResultReport` takes `onDismiss`, and its heading row ends with a kit icon Button "Dismiss message". The page then clears the report and moves focus to the queue's scroll region, or to the h1 when no table is shown.
- **Login**: `LiveErrorMessage` is replaced by `StatusBanner` with `mode="alert"`, `messageId` and `dismissKey={refusals}`. `refusals` is a counter bumped per refusal, so a dismissed sentence shows again on the next refusal. The heading's `aria-describedby` names only the message span.

## Sections left

- Neither generate page has an outcome banner for a request (the job list reports progress), so nothing was routed to FormActions `status` there.
- The contestant list and the jobs page have no save actions. The contestant page's other forms (image, confirmation, nominations, accounts, invitations) have no FormActions row of their own and report through the page-top banner, as listed in 248-09's inventory.

## Strings needing native review

`adminApp.argumentCondensation.generate.reasons.noElection` and `.noQuestions`: `en` is final; fi, sv, da, et, fr and lb are drafts.

## Runs and deltas

Targeted runs skipped by operator ruling 2026-12-17; proved by 248-17's full run. No E2E run was made. Deltas: admin-contestants +1, admin-nomination-review +1. The two added titles, the adapted tests and the projects to watch are in `evidence/248-14-e2e.md`. Cumulative against `248-full`: admin-access +2, admin-questions +4, admin-contestants +1, admin-nomination-review +1; the full-suite expectation is 1160.

## Commits

| Task | Commit | Message |
| --- | --- | --- |
| (Rule 1) | `03f092ab9` | fix(admin): a status banner's Dismiss message never submits the form it sits in |
| 1 | `e5d39b0c3` | feat(admin): a contestant's fields form keeps Save and its message in view |
| 2 | `c957edf7e` | feat(admin): generate reasons, a dismissible result report and login error |
| 3 | `529ff54eb` | test(admin): contestant save row and dismissible result report |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] StatusBanner's Dismiss message submitted an enclosing form**
- **Found during:** Task 1. jsdom reported `requestSubmit` not implemented when the fields status was dismissed.
- **Issue:** The kit `Button` sets no `type`, so a StatusBanner inside a form, as every FormActions status is, has a submit button as its Dismiss message. A press posted the form. This affects 248-13's question editor (dismissing the saved message above Save question), and 248-16 would inherit it.
- **Fix:** `type="button"` on the dismiss Button. Unit tests went red then green (StatusBanner inside a form; EntityFieldsForm's dismiss fires no submit).
- **Files modified:** `StatusBanner.svelte`, `StatusBanner.svelte.test.ts`
- **Commit:** `03f092ab9`

**2. [Rule 2 - Correctness] No duplicate changed sentence in the fields row**
- **Issue:** Routing every `saveFields` outcome to the row would have put "changed" both in the static warning and in the error copy.
- **Fix:** the refusal over a newer row carries `conflict: true` and is kept out of the row's status copy. It is still announced. Unit-tested.
- **Commit:** `e5d39b0c3`

**3. Login banner mode `alert`, not the plan's `live`**
- The page's docstring and the E2E fixture both state the login message is an assertive announcement. The plan's `mode="live"` would have made it polite, and the UAT asked only for dismissal. The fixture now asserts `role="alert"` on the notice itself.

**4. EntityFieldsForm reason has no test id**
- FormActions renders its own reason paragraph, so the old `admin-contestant-fields-save-reason` test id is gone. The unit tests find the reason by its text inside the row. No E2E spec used that id.

**5. Argument condensation and login page unit tests are new files**
- Neither page had a component test. `argument-condensation/page.svelte.test.ts` (4 tests) and `login/page.svelte.test.ts` (3 tests) were written red first. Question info has no component test of its own: its blocker logic is unchanged, and the a11y scan covers the page.

**6. Operator ruling 2026-12-17**
- No E2E run was made: no red, pre or targeted green run. The plan's Task 3 verify (a `248-14-green*` run) is not met by design.
- STATE.md and ROADMAP.md were edited by hand at the orchestrator's instruction, against the plan's execution rule. CLOSE-01 is not marked complete.

## Gates

- Unit tests were red then green per task: EntityFieldsForm (7 red), the contestant page (4 red), StatusBanner and the EntityFieldsForm dismiss (2 red), argument condensation (4 red), ActionResultReport and the Pending tasks page (2 red), login (3 red).
- `yarn workspace @openvaa/frontend test:unit`: 530 files passed, 1 skipped; 14568 passed, 33 skipped (after Task 2).
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `yarn lint:check`: exit 0. Two warnings, both in files outside this plan: `IdentityProviderGate.svelte.test.ts` and `headerLogout.fixture.ts`.
- `yarn assert:admin-kit-markup`, `assert:admin-literals`, `assert:comment-hygiene`: 0 findings.
- Prettier and ESLint on every touched file: clean. `yarn typecheck:tests`: exit 0.
- `yarn workspace @openvaa/supabase typecheck`: exit 0.
- The staged-path guard was empty before every commit. No v2.20-owned file and no shared `lib/components` file was changed.

## Open items for 248-17's Human re-check

- The contestant fields form has no Cancel, on purpose (several sections and a Back link): confirm.
- The new E2E test requires the fields form to reach below a 1280×600 window, and it allows the stuck row's bottom 0–8 px above the window's bottom, the same tolerance as 248-13. If the precondition fails in `248-gaps-full`, the test needs a smaller height.
- Generate now sits in a sticky row at the bottom of the window on question info and argument condensation: look whether that is wanted on these long forms.
- The login error is now a bordered banner with an icon and Dismiss message instead of the inline emoji error: look at it on a phone.
- The StatusBanner `type="button"` fix changes what dismissing the saved message in the question editor does: it no longer re-posts the form. Look again at 248-13's dismiss.
- Native review of the two new argument-condensation reasons (fi, sv, da, et, fr, lb).

## Known Stubs

None.

## Threat Flags

None. T-248-31: outcomes are tagged by action, only `saveFields` reaches the row, and the new E2E test checks that an upload's outcome goes to the page top. T-248-32: one always-mounted announcer, unit-tested for DOM identity across a reload. T-248-33: a visible reason whenever Generate is disabled and not loading, unit-tested on argument condensation.

## Self-Check: PASSED

Files: the SUMMARY, `evidence/248-14-e2e.md`, the two new page tests and every modified source file exist. Commits: `03f092ab9`, `e5d39b0c3`, `c957edf7e`, `529ff54eb` are in the history.
