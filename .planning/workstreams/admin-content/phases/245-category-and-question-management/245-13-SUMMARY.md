---
phase: 245-category-and-question-management
plan: 13
subsystem: frontend-admin
tags: [admin-app, questions, reorder, drag, a11y, e2e, tdd]
requires:
  - 245-02 (QuestionReorderPayloadSchema)
  - 245-05 (reorderModel, createZoneSortable, ReorderControls)
  - 245-06..11 (question list page, QuestionCategorySection, page banner and refusal alert, dialogs)
  - 245-12 (public.admin_reorder_questions, OV013, migration 00036)
provides:
  - REFUSAL_CODES.questionSetChanged = 'OV013'
  - SupabaseAdminWriter.reorderQuestions(order) -> AdminReorderOutcome (saved | stale | forbidden | invalid | failure), re-exported type from lib/api/adminWriter.ts
  - the question list's `reorder` form action (one JSON field `order`)
  - QuestionCategorySection `reorder` prop (QuestionSectionReorder, ReorderDirection)
  - reorder mode on /admin/questions (keyboard and drag, announcer, Save order, Discard new order, refusal and stale paths, leave guard, beforeunload)
  - seven `reorder:` E2E tests and the `admin-questions-reorder-mode` scan pair
affects: [245-14]
tech-stack:
  added: []
  patterns:
    - drag attachments memoized per item id, so a re-render during a drag never rebuilds the dragged item's handle
    - a kit table row marked as a drop-zone item from an attachment inside its cell
key-files:
  created:
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-13-e2e.md
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/refusalCodes.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.type.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte.test.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/utils/adminQuestionsData.ts
    - scripts/assert-project-scoped-queries.mjs
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "Q-13/Q-14 taken as the UI-SPEC defaults: explicit reorder mode with one Save order; on refusal the arrangement stays on screen"
  - "Q-07: questions move only within their own category (one drop zone per category's questions)"
  - "Reorder refusals use the existing alert banner `admin-questions-refused`; the stale one carries Reload questions (`admin-questions-reorder-reload`) as the banner's child"
  - "In reorder mode the sections are spaced `gap-xxl` (60 px), wider than twice the sortable's 24 px drop tolerance, so a question released over the next category's header never counts as a drop in its own category"
  - "A beforeNavigate of type `leave` is not held by the dialog: the page's own beforeunload listener, set only while the order is changed, gives the browser's prompt"
metrics:
  duration: ~2 h of commits (11:20 to 13:16 UTC), with the E2E runs among them
  completed: 2026-12-14
---

# Phase 245 Plan 13: Reorder mode on the questions list Summary

MANAGE-03 is now in the browser. An admin presses Reorder questions and moves categories, and questions within their category, by Move up / Move down or by dragging a handle. Every move is announced in an always-mounted assertive region. Save order posts the whole arrangement once to `?/reorder`. The action parses it with `QuestionReorderPayloadSchema` and calls `admin_reorder_questions` through `SupabaseAdminWriter.reorderQuestions`, which stores the order in one transaction or refuses all of it. A refusal leaves the admin's arrangement on screen. A stale refusal (OV013) offers Reload questions, and leaving with an unsaved order asks first.

## Commits

| # | Hash | Message |
|---|------|---------|
| 1 | 9b895fc64 | test(245-13): failing reorder tests |
| 2 | d264e9c6e | test(245-13): failing tests for the reorder writer and action |
| 3 | 180ffb6d9 | feat(245-13): reorder writer and action |
| 4 | f20611eb7 | test(245-13): red run of the reorder tests |
| 5 | 842aee984 | test(245-13): failing tests for reorder mode |
| 6 | 3ee6bab2e | feat(245-13): reorder mode |
| 7 | 23f378697 | fix(245-13): keep the drag attachments stable during a question drag |
| 8 | aa0659932 | fix(245-13): give admin_reorder_questions its project-scoping disposition |
| 9 | 7e16dc74d | docs(245-13): targeted E2E evidence |

Every commit is pushed to `origin/feat/admin-content-editing`. Commits 1–3 were made as `19e73fe46`, `ba75d5b38` and `c2a84c375` and got their current hashes when the push rebased them over the orchestrator's docs commit `fc06b1079`; their content did not change. TDD gates: each `test(...)` commit comes before its `feat(...)` (2 → 3, 5 → 6), and the E2E red (`f20611eb7`, run at the tree of `180ffb6d9`) comes before reorder mode.

## TDD runs (unit)

- **Task 2 RED:** the writer and action tests failed (20 failed: `reorderQuestions` is not a function, `actions.reorder` undefined). **GREEN:** 155/155 in the two files.
- **Task 3 RED:** 18 failed in the section and page files (the section's reorder prop and the page's reorder mode were missing). One section case, "disables every move while saving", passed vacuously, so before the commit it gained a count of the Move buttons. **GREEN:** `vitest run src/lib/admin/questions 'src/routes/admin/(protected)/questions'` 301/301.
- **Fix 7:** after the page test's `drag()` flushed between pointer events, the question-drop case failed without the fix (`expected [ 'q2', 'q3' ] to deeply equal [ 'q3', 'q2' ]`) and passed with it.

## E2E (details in `evidence/245-13-e2e.md`)

| Run | HEAD | Project counts | Verdict |
|-----|------|----------------|---------|
| `245-13-red-admin-questions` | 5a23ee464 + uncommitted spec | none: killed at the shell's 30-min limit during the restore, so no `results.json` | not evidence (see deviation 4) |
| `245-13-red-admin-questions-r2` | c2a84c375 (= 180ffb6d9) | admin-questions 40: **9 failed** (all at the missing Reorder questions), 31 passed, 0 did not run | expected RED |
| `245-13-admin-questions` | 3ee6bab2e | 39 passed, **1 failed** (question drag) | defect, fixed in 23f378697 |
| `245-13-admin-questions-r2` | 23f378697 | 40/40 | green |
| `245-13-admin-a11y-scan` | aa0659932 | 16/16 (16 = A11Y 14 + 0 review-session delta + 2) | green, pins OK |
| `245-13-admin-contestants` | aa0659932 | 47/47 (baseline 47) | green, pins OK |
| `245-13-voter-journey` | aa0659932 | 3/3 (baseline 3) | green, pins OK |
| `245-13-admin-questions-r3` | aa0659932 (last code commit) | 40/40 | green, pins OK |

Every run's applied versions matched the worktree's migrations, through 00036 (`verdict=OK`). Every counted run has wrapper exit as stated, restore ok, and no void marker.

**Deltas against the last full run / previous plan:** admin-questions **+9** (31 → 40; ADDED exactly the seven `reorder:` titles and the two `admin-questions-reorder-mode` scans, none REMOVED); admin-a11y-scan **0**; admin-contestants **0**; voter-journey **0**. `restoreBaseSortOrders()` runs in `afterEach` after every test and asserts every base `sort_order`; all 40 passed, so every restore was asserted.

## Gates (exits)

| Gate | Exit |
|------|------|
| `yarn lint:check` | 0 on `aa0659932` (a first pass exited 1 at `assert:project-scoped-queries`, deviation 3) |
| `yarn workspace @openvaa/frontend check` | 0 (2806 files, 0 errors, 0 warnings) |
| `yarn workspace @openvaa/frontend test:unit` (whole suite, after `paraglide:compile`) | 0: 482 files passed, 1 skipped; 12936 tests passed, 33 skipped (12969; 245-11 ended at 12931) |
| `yarn assert:admin-kit-markup` | 0 (128 files, 0 findings, self-test passed) |
| `yarn assert:comment-hygiene` | 0 |
| `yarn typecheck:tests` | 0 (run at the close, on `7e16dc74d`) |
| Staged-path guard before every commit | printed nothing |
| Acceptance greps | `test('reorder: ` 7; `admin-questions-reorder-mode` 1; `questionSetChanged: 'OV013'` 1; `rpc('admin_reorder_questions'` 1; `QuestionReorderPayloadSchema` in +page.server.ts 3; announcer/save/discard ids 3; `beforeNavigate` 2; `beforeunload` 2; `PreventNavigation` 0; imports of `#lib/components/ranking/sortable` under admin 0; `supabaseAdminWriter.ts` diff since the plan start: additions only (0 removed lines) |

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 1 - Bug] A question drag never dropped in the browser**
- **Found during:** Task 4, first green run (`245-13-admin-questions`, 1 red).
- **Issue:** during a question drag, each change of the sortable's `gap` / `draggingId` rebuilt the section's `reorder` object, and with it the dragged row's handle attachment. The old handle's cleanup (`if (press?.node === node) end()`) ended the drag. jsdom did not show it because the test dispatched every pointer event before the page could update.
- **Fix:** zone and handle attachments are now created once per item and reused (`memoizedHandles`, `categoryZone`, and `{ sortable, zone, handle }` per category). The page test's `drag()` flushes after each event and fails without the fix.
- **Files:** `+page.svelte`, `page.svelte.test.ts`. **Commit:** 23f378697. Afterwards all four targeted runs were green.

**2. [Rule 1 - Test] An obsolete page test was removed**
- The 245-07 placeholder `renders no action whose page or write does not exist yet` asserted that there was no Reorder questions button. That stopped being true by design, and the new `offers Reorder questions …` case replaces it. **Commit:** 3ee6bab2e.

**3. [Rule 3 - Blocking] `scripts/assert-project-scoped-queries.mjs` needed a disposition for the new RPC**
- `lint:check` refused `admin_reorder_questions` because the RPC had no entry in `PROJECT_SCOPED_RPCS`. It takes `p_project_id` and writes nothing outside that project, so it now has the entry `requires p_project_id`, with a paragraph like the one for `admin_question_answer_counts`. The script is outside the plan's file list. **Commit:** aa0659932. `admin-questions` was run again after it (`-r3`), so every targeted run follows the last code commit.

**4. [Environment] First RED run was not usable**
- `245-13-red-admin-questions` ran in a background shell with the default 30-minute limit. The shell was killed while the wrapper restored the stack, so no `results.json` was written and the stack was left down. The stack was brought back with `openvaa-stack-up` inside the lock, and the RED run was made again as `-r2`. The killed run also showed an unrelated red in test 1: Vite reloaded the page because I edited a source file under `apps/frontend/src` during the run. After that, no file under `apps/frontend` was edited while a run was in flight. Every later run used a 2-hour limit.
- So Task 1's verify path `tests/e2e-runs/245-13-red-admin-questions/summary.json` does not exist. The red evidence is `245-13-red-admin-questions-r2/summary.json`, which meets the same check: 9 failed, 31 passed, 0 did not run.

**5. [Ordering] The E2E RED ran after Task 2's commits**
- After the killed run, Task 2's RED and GREEN commits were made before the RED re-run, so the red tree is `c2a84c375`, with the writer and action present. The page still had no reorder mode, so each of the nine tests failed at the missing Reorder questions button, which is the failure Task 1 expects.

**6. [Plan detail] Test 1 moves `cat-b` up, not `cat-a`**
- The plan's test 1 moves "owned `cat-a` up by one". `cat-a` is the first owned category, so that move would swap it with the last base category. The acceptance criterion says every reorder test moves only owned rows, so test 1 moves `cat-b` up, above `cat-a`, and moves `q-ready` down inside `cat-a`. Tests 3, 4, 5 and the scan make the same category move.

**7. [Rule 2] Test ids added to `tests/tests/utils/adminQuestionsData.ts`** (outside the file list, as in 245-08): `refused` (`admin-questions-refused`), `reorderReload`, `reorderLeaveConfirm`. The page also has `admin-questions-reorder-instructions` on the instructions banner, which only the unit test reads.

**8. [Interpretation] The section interface gained two optional fields**
- `QuestionSectionReorder` adds `draggingQuestionId` and `questionGap` to the plan's interface. They carry R4's dimmed row and insertion cue into the kit table, which the section reaches through an attachment in the # cell. The attachment marks the row `data-reorder-item`, dims it, and makes it `relative` for the cue. The kit's `AdminTable` was not edited.

**9. [Interpretation] Drag spec steps take ids or locators**
- `dragCategory(categoryId, toCategoryId)` takes ids, because the page object has none of the spec's keys. `dragQuestion(name, to)` takes either a row name, to release over that row's upper quarter, or a locator, to release over its centre (used for the release over another category).

**10. [Environment] Worktree.** Every command ran in `/home/user/wt-245`, as in 245-01 deviation 1.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model.
- **T-245-50:** `adminFormAction` runs the gate before the form is read (unit-tested), and the RPC checks `user_can`.
- **T-245-51 / T-245-52:** the order is parsed by the strict, bounded schema before any write. Missing, unparsable, a non-uuid, an extra key and 1001 categories are each tested to give 400 with no writer call.
- **T-245-53:** one transaction. The E2E tests assert that the stored order is whole after a forced failure and after a stale refusal, and the arrangement stays on screen. The leave guard and beforeunload hold apply only while the order is changed.
- **T-245-54:** the action answers only codes (`invalid`, `stale`, `failed`). The writer logs only the call and the SQLSTATE.
- **T-245-55:** the tests move only owned rows. Base orders are restored and asserted after every test, and voter-journey is green at its baseline.

## Items for the operator

- The six non-English `reorder.*` texts were drafted in 245-01. This plan added no strings.
- A saved order gives every moved row a new `updated_at`. An edit page left open on a moved category or question meets OV007 on save, as 245-12 recorded (A9).
- Reorder mode spaces the categories 60 px apart (`gap-xxl`) so the drop rule holds at the zone edges. Outside reorder mode the list keeps its `gap-lg`.

## Self-Check: PASSED

- FOUND: evidence/245-13-e2e.md and this SUMMARY. The run directories `245-13-red-admin-questions-r2`, `245-13-admin-questions-r2`, `245-13-admin-questions-r3`, `245-13-admin-a11y-scan`, `245-13-admin-contestants` and `245-13-voter-journey` each hold `summary.json`.
- FOUND: commits 9b895fc64, d264e9c6e, 180ffb6d9, f20611eb7, 842aee984, 3ee6bab2e, 23f378697, aa0659932 and 7e16dc74d on `origin/feat/admin-content-editing`.
