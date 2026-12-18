---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 13
subsystem: admin-questions
tags: [admin-app, question-editor, form-actions, status-banner, e2e, uat-gap, close-01]
requires: [248-08, 248-09, 248-11]
provides:
  - "QuestionForm ends in FormActions: Cancel left of Save question, sticky row, messages above Save"
  - "Save question idle with No changes to save until the form changes (edit and new pages)"
  - "Edit page: one always-mounted sr-only live region (admin-question-editor-announcer) outside the keyed form"
affects: [248-14, 248-16, 248-17]
tech-stack:
  added: []
  patterns:
    - "A keyed, remounting form takes its outcome as a `status` prop (static dismissible copy) while the page announces it from a live region outside the key"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-13-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.type.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/page.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/new/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/new/page.svelte.test.ts
    - apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.svelte
    - apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.svelte.test.ts
    - apps/frontend/src/lib/admin/components/formActions/FormActions.svelte
    - apps/frontend/src/lib/admin/components/formActions/FormActions.svelte.test.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/utils/adminQuestionsData.ts
decisions:
  - "Save question is idle while the form equals what it was mounted with, except after a conflict (newer) and when mounted with the posted values of a refused save, which may be sent again unchanged"
  - "The ErrorSummary moved into the row's message area (the operator's literal wording of gap 6); its links focus and scroll to their fields from there, as the unit test and the third E2E test check"
  - "StatusBanner's dismissed key is $state.raw: a $state proxy of an object key never equalled the key, so dismissing a banner keyed by an action reply did nothing"
  - "FormActions' buttons are w-auto: the shared Button is w-full by default, which put Cancel above Save"
  - "Operator ruling 2026-12-17: no more targeted E2E runs in gap plans; 248-17's full run proves this plan's tests"
metrics:
  duration: "about 1 h 50 min (runs 14.6 + 17.0 min)"
  completed: 2026-12-17
  tasks: 3
  files: 15
---

# Phase 248 Plan 13: Question editor save row Summary

The question editor and the new-question page now end in the kit's `FormActions`: Save question is idle with the visible reason "No changes to save" until something changes, a secondary Cancel left of it returns to the questions list without asking, the row stays at the bottom of the window while the form is on screen, and every outcome (saved, created, reloaded), refusal, the conflict banner and the error summary sit above Save question. Outcomes and refusals can be dismissed; the conflict banner and the error summary cannot. This closes UAT gaps 3 to 6 for the editor, subject to 248-17's full run.

## Behaviour changes

- **Idle Save** (gap 3): `submitDisabled = !dirty && !newer && !mountedWithPostedValues`, `submitDisabledReason = adminApp.kit.formActions.unchanged`. The Button renders `aria-disabled="true"`, stays focusable, is described by the reason, and a press (click, Enter, implicit submission) submits nothing. Enabled after any change, after a `changed` reply (Save question again) and on a form remounted with a refused post's values. The new page's baseline is the empty form (with the preselected category).
- **Cancel** (gap 4): a button (`onCancel`), not a link, so no modified click can open the list elsewhere with the guard released. It sets `leaving` and `goto`s the list; no leave dialog, nothing written.
- **Sticky row** (gap 5): `FormActions` is the form's last child.
- **Messages above Save** (gap 6): the `messages` snippet holds, in order, the `{#key answered}` ErrorSummary, the conflict banner (`dismissible={false}`, Reload question unchanged) and the refusal banners (moved, not duplicated; `dismissKey={form}`, focus back to Save on dismiss). `status`/`statusKey` props show the page's outcome as a static dismissible copy (`statusLive={false}`, test id `admin-question-editor-status`).
- **Announcing**: the edit page's visible live `StatusBanner` was replaced by `<div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="admin-question-editor-announcer">` outside the `{#key data.question.updated_at}` block, and passes `status={outcome}` and `statusKey={form ?? reloadedUnder ?? created}` to the form. The post-save focus on Save question is unchanged.
- The confirmation dialog, the conflict flow, the leave dialog and the unload prompt are unchanged; their unit tests and the 96 existing `admin-questions` E2E tests passed on the new editor (248-13-pre).

## What was done

- **Task 1** (`c964a1f21`): QuestionForm, its type, the two pages, StatusBanner fix, unit tests. Red first: 8 of 9 new QuestionForm cases, 3 page cases and the StatusBanner object-key case failed; then green.
- **Task 2** (`42ef9d26c`, with `40b069aef`): three editor E2E tests, editor page object (`cancelButton`, `saveRow`, `dismissBanner`, `announcer`; `goto` waits for hydration), test ids `cancel` and `announcer`. `40b069aef` fixed FormActions' button widths after the pre run showed Cancel above Save.
- **Task 3**: evidence written; targeted green run skipped by the operator's ruling.

## ErrorSummary placement

Moved into the row. Its links call `focus()` and `scrollIntoView({ block: 'center' })` on the field, which works from the row's capped, scrolling message area (unit test: the link focuses the name field; E2E test 3 checks focus and in-viewport at 390×664, not yet run green).

## Runs and deltas

| Run | HEAD | Exit | Counts | Wall clock |
| --- | --- | --- | --- | --- |
| `tests/e2e-runs/248-13-red` | `c964a1f21` + Task 1's `apps/` files restored from its parent, new spec | 1 | 99: 96 passed, 3 failed (exactly the new tests), 0 did not run | 14.6 min |
| `tests/e2e-runs/248-13-pre` | `c964a1f21` + new spec | 1 | 99: 96 passed, 3 failed (the new tests: two test defects, one product defect, all fixed after), 0 did not run | 17.0 min |

Neither void; applied versions `verdict=OK`. Targeted runs skipped by operator ruling 2026-12-17; proved by 248-17's full run. Expected deltas: admin-questions +3 (the three titles in `evidence/248-13-e2e.md`). Cumulative: admin-access +2, admin-questions +4; full-suite expectation 1158.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] StatusBanner never hid a banner keyed by an object**
- **Found during:** Task 1 (the refusal dismiss unit test)
- **Issue:** `dismissedKey` was `$state`, which proxies an object; the proxy never equalled the raw `dismissKey`, so dismissing a banner keyed by an action reply (`form`) did nothing. Affects every 248-09 caller passing an object key that is not itself a `$state` proxy.
- **Fix:** `$state.raw`; unit test red then green.
- **Commit:** `c964a1f21`

**2. [Rule 1 - Bug] FormActions put Cancel above Save**
- **Found during:** Task 2 (248-13-pre)
- **Issue:** the shared Button is `w-full`, so both buttons filled the row and wrapped.
- **Fix:** `class="w-auto"` on both; unit test red then green.
- **Commit:** `40b069aef`

**3. [Rule 3 - Blocking] Editor page object waits for hydration**
- `goto` now waits for the focus reset, as `gotoNew` did: text typed before hydration would be read as the starting point and leave Save idle.

**4. Test adjustments after the pre run (not yet run)**
- The idle-Save press is `press('Enter')` (Playwright's `click` waits for an `aria-disabled` element to become enabled).
- The sticky check allows the stuck row's bottom 0–8 px above the viewport's bottom (measured 5.17 px; cause not diagnosed) and proves stickiness by an unchanged top after a 200 px scroll.
- The plan's "the summary's heading has focus": the summary group (named by its heading) is what takes focus, so the test asserts that.

**5. Operator ruling 2026-12-17** — targeted runs stopped; no targeted green run; the plan's Task 3 verify (a `248-13-green*` run) is not met by design. STATE.md and ROADMAP.md were edited by hand at the orchestrator's instruction, against the plan's execution rule; CLOSE-01 not marked complete.

## Gates

- `npx vitest run src/lib/admin src/routes/admin`: 105 files, 1577 tests passed (after Task 1)
- `yarn workspace @openvaa/frontend test:unit`: 520 files passed, 1 skipped; 14449 passed, 33 skipped (after the FormActions fix)
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- `yarn assert:admin-kit-markup`, `assert:admin-literals`, `assert:comment-hygiene`: 0 findings
- Prettier and ESLint on every touched file: clean; `yarn typecheck:tests`: exit 0
- `yarn workspace @openvaa/supabase typecheck` (Deno warmed): exit 0
- Staged-path guard: empty before every commit; no v2.20-owned file changed

## Open items for 248-17's Human re-check

- The stuck save row sat 5.17 px above the window's bottom at 1280×600: look whether a gap shows under the row.
- The three new tests and the FormActions width fix are unproven in a browser until `248-gaps-full`.
- Save question is idle with a reason on a fresh new-question page too (the operator's wording applied to both pages): confirm that is wanted.
- The ErrorSummary now appears in the sticky row at the bottom, not above the form: confirm the placement on a phone.
- After a successful save the saved message stays above Save question until dismissed or replaced, also while the admin edits again.
- 248-14 and 248-16 reuse FormActions; the `w-auto` and StatusBanner fixes apply to them.

## Known Stubs

None.

## Threat Flags

None: T-248-29 (Save idle on an unchanged form; the server's version check unchanged) and T-248-30 (a new reply has a new key; the conflict banner is not dismissible) are implemented; T-248-28 accepted.

## Self-Check: PASSED

Files: the SUMMARY, `evidence/248-13-e2e.md` and every modified source file exist. Commits: `c964a1f21`, `40b069aef`, `42ef9d26c` are in the history.
