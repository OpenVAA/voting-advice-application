---
phase: 245-category-and-question-management
plan: 08
subsystem: admin-app questions list (publishing)
tags: [admin-app, questions, publish, svelte5, a11y, e2e, tdd]
requires:
  - writer getQuestion, getQuestionCategory, setQuestionDraft, setCategoryDraft (245-03)
  - questionReadiness, categoryReadiness, ReadinessReason (245-02/03)
  - readinessReasonList, projectLocales, projectLocaleNames, displayName (245-07)
  - QuestionCategorySection headerActions and rowActions snippets, the list page and its always-mounted banner (245-07)
  - admin-questions spec, fixture, OWNED and LIST_TEST_IDS (245-04, 245-06)
provides:
  - form actions setQuestionDraft and setCategoryDraft on /admin/questions
  - per-row publish toggles, per-category publish toggles, the publish and unpublish category ConfirmDialogs
  - the page's outcome banner and refusal alert banner, and the focus rules for an item that leaves the filtered list
  - page-object steps questionToggle, toggleQuestion, categoryToggle, toggleCategory, dialog, expectFocused; service-role step storedDraft
  - LIST_TEST_IDS.unpublishCategoryConfirm
affects: [245-09, 245-10, 245-12, 245-13, 246]
tech-stack:
  added: []
  patterns:
    - an enhanced form's action address keeps the page's own query before the action key, so the submission lands on the page as filtered
    - a category write posted through fetch + deserialize from a ConfirmDialog's onConfirm, a refusal string keeping the dialog open
key-files:
  created:
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-08-e2e.md
  modified:
    - apps/frontend/src/routes/admin/(protected)/questions/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte.test.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/utils/adminQuestionsData.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "The question toggle's form action is the list's own query followed by the action key (`?status=draft&/setQuestionDraft`). SvelteKit 3 lands a successful enhanced submission, and a native POST, on the action address without its action key; a bare `?/setQuestionDraft` dropped the filters."
  - "A refusal goes to a separate `StatusBanner mode=\"alert\" tone=\"error\"` (`data-testid=\"admin-questions-refused\"`) rendered under the always-mounted live banner, which carries success outcomes only. Switching one banner's `mode` would remount its live region."
  - "Every refusal other than 422 `notReady` (409 changed, 401/403, 404, 500, a failed fetch) is shown as `errors.writeFailed`: the catalogue has no other publish-refusal message. The list is not reloaded after a refusal."
  - "The category dialog's counts are the page's (non-draft questions and drafts of the category); the done banner's count is the action's, read on the server."
  - "Readiness locales on the server are `projectLocales()` (staticSettings.supportedLocales, default first), the same function the page uses."
metrics:
  duration: ~1 h 10 min
  completed: 2026-12-14
---

# Phase 245 Plan 08: publishing on the question list Summary

The question list can now publish and unpublish. Each question row has one Publish/Unpublish toggle, and each category header has one Publish category/Unpublish category toggle. The toggles never change the database without a server re-check. The two actions read the row again, re-check its readiness before a publish, and write with the version they have just read. After a `changed` they retry once from a fresh read. Every refusal is answered as a code. Publishing or unpublishing a category first opens a dialog that states the consequence. Outcomes go to the page banner. When a filter takes the item out of the list, focus moves to its category heading, or to the total line.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | ace05a491 | test(245-08): failing publish tests |
| 2 RED | 63e9f09be | test(245-08): failing tests for the publish actions |
| 2 GREEN | 9c3a887ee | feat(245-08): publish and unpublish actions |
| 3 RED | 131d3020f | test(245-08): failing tests for the publish toggles and category dialogs |
| 3 GREEN | cef36a1ff | feat(245-08): publish toggles and category dialogs on the list |
| 4 fix | c7f69d69c | fix(245-08): keep the list's filters in the toggle's action address |
| 4 | fd92a2944 | docs(245-08): targeted E2E evidence |

All of them are pushed to `origin/feat/admin-content-editing`. In every case the RED commit came before its GREEN commit.

## What was built

- **Actions** (`+page.server.ts`): `setQuestionDraft` and `setCategoryDraft`. Each is an `adminFormAction`, so the gate runs before the form is read. Each takes `id` (a canonical uuid) and `draft` (`'true'`/`'false'`). The answers are:
  - success: `{ type: 'done', notice, id }`, plus `count` for a category, which is the number of its non-draft questions;
  - malformed input: 400;
  - not found: `fail(404, { type: 'refused', reason: 'not-found' })`;
  - not ready: `fail(422, { type: 'notReady', reasons })`;
  - a second `changed`: `fail(409, { type: 'changed' })`;
  - 403 for a forbidden write, and 500 for a failed read or write.

  The question notice is `published`, or `publishedHidden` when its category is a draft, or `unpublished`. The TSDoc on `setCategoryDraft` says what is checked and what is written. Readiness is checked on the category's own fields and on its non-draft questions as they are read at the time of the check. Only the category row is written.
- **Page** (`+page.svelte`):
  - **Row toggle.** Each row's toggle is one `Button` with `color="secondary"` inside a POST form that uses `use:enhance`. While the question is a draft it reads Publish with the `show` icon, otherwise Unpublish with `hide`. It has `aria-describedby="{id}-name"`. A draft that is not ready gets `disabled` with `disabledReasonId="{id}-readiness"`.
  - **Category toggle.** Each category's toggle is one `Button` with `aria-describedby="{id}-heading"`. While the category is a draft that is not ready, it is disabled with `{id}-readiness` as the reason.
  - **Dialogs.** There are two `ConfirmDialog`s, publish and unpublish, both with `tone="default"`. Their bodies are `categoryBody`, plus `categoryDraftsStay` when the category holds drafts. Confirm posts through `fetch` and `deserialize`. A refusal is returned as a string, so it stays inside the dialog.
  - **Banners and focus.** Once the reload is done, the outcome is shown in the live banner. With a filter set and the item no longer listed, `list.leftFilter` is appended to the outcome. Focus then moves to the category's `h2`, or to the total line, which now has `tabindex="-1"`. Otherwise focus stays on the same toggle element.
- **Section:** `QuestionCategorySection.svelte` is unchanged, because the 245-07 snippets were enough. One test was added. It checks that the `{id}-heading` and `{id}-name` targets of an action's description resolve, with axe clean.

## Tests

- **`page.server.test.ts`:** 20 new action cases, 27 tests in all. They cover:
  - the gate running before the form is read (×2, with the `order` array);
  - five bad-input cases;
  - 404;
  - not ready, with no write;
  - publishing with the re-read version, where the page's posted version is ignored;
  - `publishedHidden`;
  - unpublishing with no readiness check;
  - one `changed` followed by a re-read and a retry;
  - readiness re-checked on the second read;
  - two `changed` answering 409;
  - 403 and 500;
  - a category refused with `questionsNotReady`;
  - a category published with its count;
  - a category unpublished;
  - a category retried and then answering 409.
- **`page.svelte.test.ts`:** 11 new tests, 22 in all. They cover:
  - the row toggles, with axe;
  - a not-ready draft's toggle, with axe;
  - the category toggles;
  - the outcome and focus on the same toggle;
  - the action address keeping the filters;
  - focus moving to the heading when a filter takes the item out;
  - focus moving to the total line;
  - the alert-banner refusals;
  - the publish dialog with its POST and banner, with axe while it is open;
  - a refusal staying inside the dialog;
  - the unpublish dialog, with axe while it is open.
- **`QuestionCategorySection.svelte.test.ts`:** 1 new test, 12 in all.
- **E2E (`admin-questions`):** the five `publish:` tests and the two dialog scans, light and dark, so 9 new tests and 13 in all.

## Gates

All of these ran on the final code at `c7f69d69c`.

| Gate | Exit |
|------|------|
| `yarn lint:check` | 0 |
| `yarn workspace @openvaa/frontend check` | 0 (2788 files, 0 errors, 0 warnings) |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 (477 files: 476 passed, 1 skipped; 12820 tests: 12787 passed, 33 skipped). This is +32 tests from 245-07's 12788. |
| `yarn assert:admin-kit-markup` | 0 (118 files, 0 findings) |
| `yarn typecheck:tests` | 0 |
| staged-path guard (every commit) | printed nothing |

Acceptance greps:
- `setQuestionDraft: adminFormAction` and `setCategoryDraft: adminFormAction` together appear 2 times.
- `request.formData` appears 0 times.
- `questionReadiness` and `categoryReadiness` together appear 3 times.
- `color="secondary"` appears 1 time, on the page.
- The toggle and confirm test ids appear in the page 3 times.
- `disabledReasonId` appears 2 times.
- `list.leftFilter` appears 1 time.
- `test('publish: ` appears 5 times.
- Each scan name appears once.

## E2E (details in `evidence/245-08-e2e.md`)

| Run | HEAD | Project result | Notes |
|-----|------|----------------|-------|
| `245-08-red-admin-questions` | 19227bbd1 + Task 1 spec | 4 passed, **9 failed** (expected) | Each new test failed on the missing `admin-questions-row-visibility` or `admin-questions-category-visibility` |
| `245-08-admin-questions` | cef36a1ff | 12 passed, **1 failed** | The status-filter test. Root-caused and fixed in c7f69d69c (deviation 1) |
| `245-08-admin-a11y-scan` | cef36a1ff | 16/16 | Superseded by r2 |
| `245-08-voter-journey` | cef36a1ff | 3/3 | Superseded by r2 |
| `245-08-admin-questions-r2` | c7f69d69c | **13/13** | pins OK |
| `245-08-admin-a11y-scan-r2` | c7f69d69c | **16/16** (`A11Y + 2`, A11Y = 14 + 0) | pins OK |
| `245-08-voter-journey-r2` | c7f69d69c | **3/3**, the same titles as the baseline | pins OK |

For every run, applied versions were `verdict=OK` and no run was void. Restore was ok for every run.

Deltas: **admin-questions +9** (13 against the baseline's 0), **admin-a11y-scan 0**, **voter-journey 0**. ADDED in this plan are exactly the nine titles of the interfaces.

## Deviations from Plan

1. **[Rule 1 - Bug] The filters were lost on a toggle submission.**
   - **Found during:** Task 4, in the first targeted run (`245-08-admin-questions`, 1 red).
   - **Issue:** SvelteKit 3's `enhance` lands a successful submission on the action result's `location`. That location is the action address with its `/name` key removed. A native POST lands there too. With `action="?/setQuestionDraft"`, publishing under `?status=draft` navigated to the unfiltered `/admin/questions`, so the published question stayed listed. The trace showed the reload reading `__data.json` with no `status`.
   - **Fix:** the form's action is now the list's own query followed by the action key. A unit test pins that address. The E2E test now also asserts that the address keeps `status=draft`.
   - **Files:** `+page.svelte`, `page.svelte.test.ts` and `admin-questions.spec.ts`. **Commit:** c7f69d69c. Afterwards all three targeted runs were made again under `-r2`, and all were green.
2. **[Rule 3] New test id `LIST_TEST_IDS.unpublishCategoryConfirm`** (`admin-questions-unpublish-category-confirm`), in `tests/tests/utils/adminQuestionsData.ts`, which is outside the plan's file list. The unpublish-dialog scan needs a content test id, and the unpublish confirm needs a locator that reads no translated string.
3. **Refusal banner.** The UI-SPEC asks for an "alert banner" for refusals, while the plan's banner is the always-mounted live `admin-questions-status`. Success outcomes stay in the live banner. Refusals appear in a separate alert `StatusBanner` with `data-testid="admin-questions-refused"` (see decisions). That test id is not in `LIST_TEST_IDS`.
4. **`QuestionCategorySection.svelte` was not modified.** The plan allowed changes "only where the snippets need wiring", and none were needed. Its test file gained one test.
5. **Test 1's accessible description.** The disabled Publish is described by its readiness line and then by the question's name, because it carries `disabledReasonId` and `aria-describedby="{id}-name"`, as the UI-SPEC requires. The E2E test therefore asserts that the description equals `"<readiness line> <name>"` exactly, rather than the readiness line alone.
6. **`ActionResult` type.** SvelteKit 3 does not export `ActionResult` from `@sveltejs/kit`. The page types it as `ReturnType<typeof deserialize>`.
7. **[Environment] Worktree.** Every command ran in `/home/user/wt-245`, as in 245-01 deviation 1.

## Known Stubs

None in this plan's surface. The 245-07 stub that left the page banner with no message is resolved: the banner now carries publish outcomes. The empty state's Add category action is still 245-11's to add.

## Threat Flags

None beyond the plan's threat model.
- **T-245-26:** the gate runs before the form is read, and the order is unit-tested.
- **T-245-27:** the row is re-read and readiness re-checked, answering 422 with reasons.
- **T-245-28:** the write carries the just-read `updated_at`, with one retry and then 409.
- **T-245-29:** reasons are sent as codes and rendered from the catalogue.
- **T-245-30:** SvelteKit's origin check is unchanged.
- **T-245-31:** the E2E tests publish only inside owned draft categories or the all-draft `cat-b`, and the `voter-journey` run was equal to the baseline.

## Notes for the operator

- **Pattern for later plans (245-09 onwards, 246).** Any enhanced form on a page whose URL carries filters must keep that query in its `action` address. If it does not, the submission lands on the unfiltered page; see deviation 1. The category dialogs post through `fetch`, which is not affected.
- The refusal banner `admin-questions-refused` is available to later plans, such as delete and reorder, for their alert outcomes.

## Self-Check: PASSED

- These files exist: `245-08-e2e.md`, the four 245-08 run directories with `summary.json` (`red`, and the three `-r2` runs), and the modified source and test files.
- Commits ace05a491, 63e9f09be, 9c3a887ee, 131d3020f, cef36a1ff, c7f69d69c and fd92a2944 are in `git log` and on `origin/feat/admin-content-editing`.
