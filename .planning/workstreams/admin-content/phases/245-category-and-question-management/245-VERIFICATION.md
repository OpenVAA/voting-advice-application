---
phase: 245-category-and-question-management
verified: 2026-12-14T16:30:00Z
status: passed
score: 11/11 must-haves verified (5 roadmap success criteria + 6 requirements)
overrides_applied: 0
---

# Phase 245: Category and Question Management Verification Report

**Phase Goal:** An admin oversees and organises a project's questions and categories in the Admin App: lists, categories, order, publication and deletion.
**Verified:** 2026-12-14T16:30:00Z at tip `188ad076e` (code unchanged since `168c454a7`, the code commit the full run tested)
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Admin opens question management from Admin nav and front page; questions grouped by category; filters by election, constituency, entity type, category type, draft state; answer count per question | VERIFIED | `AdminNav.svelte:46` and `routes/admin/(protected)/+page.svelte:34` link `getRoute.current('AdminAppQuestions')`. `questions/+page.server.ts` load reads rows (drafts included, via `readQuestionManagement`), `questionAnswerCounts`, scope choices. `listModel.ts buildQuestionList` groups by category in stored order and filters on all five dimensions (scope rule = `get_questions`'s, category AND question). Page renders five selects (`+page.svelte:887-944`); `QuestionCategorySection.svelte:105,213` renders candidate/party counts or "unavailable". E2E `list:`, `filters:`, `menu:`, `home:`. |
| 2 | Admin creates, edits and deletes a category, filling every localized field in every project locale | VERIFIED | `categories/new` and `categories/[categoryId=uuid]` routes with `save` actions; `CategoryForm.svelte` uses kit `LocalizedField` over `projectLocales()` for name, short name and info; `parseCategoryForm`/`changedCategoryFields` merge per locale; edit is version-guarded (409 `changed`). Delete via `deleteCategory` action. E2E `category:` x5, `delete: an empty owned category…`. |
| 3 | Reorder categories and questions by drag and by keyboard; order stands after reload; a failed save leaves the old order whole | VERIFIED | `reorderModel.ts`, `reorderDrag.svelte.ts` (`createZoneSortable`), `ReorderControls.svelte` (Move up/down); `?/reorder` action validates with `QuestionReorderPayloadSchema` and calls `admin_reorder_questions` (migration 00036, identical to `schema/505-question-rpcs.sql` body — diffed). RPC refuses before any write (42501/22023/OV013), locks rows, and refuses whole on row-count shortfall; pgTAP 83. E2E `reorder:` x7 incl. keyboard, question drag, category drag, reload persistence, failed save (stored order asserted unchanged), stale refusal. |
| 4 | Publish/unpublish question or category; unready publish refused with reason; publishing a draft category states how many questions it makes public | VERIFIED | `setQuestionDraft`/`setCategoryDraft` actions re-read the row, re-check `questionReadiness`/`categoryReadiness` (names in every locale, optional fields complete once started, ≥2 choices, choice labels per locale, non-draft questions of a category ready), answer `fail(422, notReady, reasons)`; page shows reasons and disables Publish with them. Publish-category dialog body `publish.categoryBody` states the count (plural forms), plus drafts-stay line; done banner restates server count. E2E `publish:` x5. |
| 5 | Deleting a question names answer count, requires type-to-confirm, offers unpublishing; deleting a non-empty category impossible with reason; `admin-questions` E2E project; green full run | VERIFIED | `ConfirmDialog tone=danger typeToConfirm={phrase}` with `DeleteQuestionBody` (`delete.questionAnswers` names total, candidate and party counts) and Unpublish instead; counts unknown → dialog that cannot delete. Non-empty category → `admin-questions-category-not-deletable` dialog with `categoryBlockedBody`; server relies on FK refusal (23503 → `notEmpty` 422). `admin-questions` project in `tests/playwright.config.ts` (owns `test-e2e-admin-questions-` rows, restores base `sort_order`). Full run `tests/e2e-runs/245-full`: exit 0, not void, counts 1088/1088 passed, 0 failed/flaky/skipped/didNotRun (read from the run's own summary JSON), HEAD `fc16f81ce`, = expected 1088. |

**Score:** 5/5 success criteria verified.

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/frontend/src/routes/admin/(protected)/questions/+page.server.ts` | VERIFIED | load + 5 actions (setQuestionDraft, setCategoryDraft, deleteQuestion, deleteCategory, reorder), all `adminFormAction` |
| `apps/frontend/src/routes/admin/(protected)/questions/+page.svelte` | VERIFIED | 1126 lines; filters, sections, dialogs, reorder mode, banners |
| `.../questions/categories/new/+page.{server.ts,svelte}`, `.../categories/[categoryId=uuid]/+page.{server.ts,svelte}` | VERIFIED | create (303 `?created=`) and version-guarded edit |
| `apps/frontend/src/lib/admin/questions/*` (listModel, listQuery, readiness, readinessMessages, reorderModel, reorderDrag, categoryForm, externalId, labels, components/*) | VERIFIED | substantive, imported by the routes, unit-tested |
| `SupabaseAdminWriter` reads/writes (readQuestionManagement, questionAnswerCounts, get*/set*Draft, create/update/delete category, deleteQuestion, reorderQuestions) | VERIFIED | `supabaseAdminWriter.ts`, wired from the routes |
| `apps/supabase/supabase/migrations/00036_admin_reorder_questions.sql` + `schema/505-question-rpcs.sql` + pgTAP `83-admin-reorder-questions.test.sql` | VERIFIED | function bodies identical; EXECUTE authenticated only |
| `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` | VERIFIED | row schemas, reorder payload schema; 20 unit tests pass |
| `adminApp.questions.json` in 7 locales | VERIFIED | 145 leaf keys in each of da, en, et, fi, fr, lb, sv |
| `tests/tests/specs/admin/admin-questions.spec.ts`, fixture, data util, project config | VERIFIED | 26 spec tests + themed scans = 42 in project |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| AdminNav / front page | `/admin/questions` | `getRoute.current('AdminAppQuestions')` | WIRED |
| list page | `?/setQuestionDraft`, `?/setCategoryDraft`, `?/deleteQuestion`, `?/deleteCategory`, `?/reorder` | `fetch` + `deserialize` + `invalidateAll` | WIRED |
| actions | DB | `createAdminWriter` → table writes under RLS / `admin_reorder_questions` RPC | WIRED |
| list page | category pages | `getRoute.current('AdminAppQuestionCategory'/'AdminAppQuestionCategoryNew')` | WIRED |
| delete category | FK refusal | writer maps 23503 → `notEmpty` → 422 → page alert | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| list page | `data.categories/questions` | `readQuestionManagement` (tables, drafts included) | Yes | FLOWING |
| list page | `data.counts` | `questionAnswerCounts` (`admin_question_answer_counts`, phase 243) | Yes; null → "unavailable" path | FLOWING |
| list filters | `data.elections/constituencies` | `readScopeChoices` | Yes | FLOWING |
| category edit | `category`, `answerTotal` | `getQuestionCategory` + counts | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Frontend phase units (lib/admin/questions, questions routes, lib/routes) | `npx vitest run …` in `apps/frontend` | 36 files, 715 tests passed | PASS |
| app-shared admin schemas | `npx vitest run src/data/schemas/questionAdmin.schema.test.ts` | 20 passed | PASS |
| Schema/migration parity of `admin_reorder_questions` | `diff` of the two function bodies | identical | PASS |
| Full E2E evidence is genuine | read `tests/e2e-runs/245-full/{exit,head}` and summary JSON | exit 0, head `fc16f81ce`, 1088/1088, void null; no code diff `168c454a7..HEAD` | PASS |

### Probe Execution

Not a probe-based phase (no `scripts/*/tests/probe-*.sh` declared). The 245-03 OV007 PostgREST probe is recorded in `evidence/245-03-probe.md`; it was a one-off diagnosis, not a verification probe. No E2E or DB run made, per instruction.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| MANAGE-01 | List grouped by category, 5 filters, answer counts | SATISFIED | SC 1 |
| MANAGE-02 | Create, edit, delete categories, every localized field in every locale | SATISFIED | SC 2 |
| MANAGE-03 | Reorder by drag and keyboard, saved in one transaction | SATISFIED | SC 3 (single RPC call, refuses whole) |
| MANAGE-04 | Publish/unpublish; refused with reason until ready; draft-category publish states count | SATISFIED | SC 4 |
| MANAGE-05 | Question delete names answers, type-to-confirm, unpublish instead; non-empty category not deletable with reason | SATISFIED | SC 5 |
| MANAGE-06 | Navigation and front page link to question management | SATISFIED | SC 1, E2E `menu:` (en + fi) and `home:` |

No orphaned requirements: REQUIREMENTS.md maps exactly MANAGE-01..06 to Phase 245. (Their checkboxes there still read Pending; updating them is the orchestrator's close step.)

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | No `TBD`/`FIXME`/`XXX`/`TODO`/`HACK` line added by the phase (checked on `git diff` of the phase range); no planning references (`D-NN`, `.planning/`, plan numbers) in touched code | — | none |

Notes (Info, not gaps):
- `buildQuestionList` keeps an empty category listed under a question-level filter (documented behaviour, so an empty category stays reachable for edit/delete).
- Every non-`notReady` publish refusal is shown as the generic `errors.writeFailed` (documented in 245-08; the catalogue has no finer message). Acceptable for MANAGE-04, which concerns readiness refusals.

### Human Verification Required

None blocking. All flows in the success criteria, including drag and keyboard reorder, are driven in a real browser by the `admin-questions` project, and the list is axe-scanned in light and dark themes (`admin-a11y-scan` +2, `admin-questions-list-states`).

### Gaps Summary

No gaps. Each requirement is implemented in code reachable from the Admin navigation and front page, backed by the database (RLS-gated writes, FK-enforced category delete, one-transaction reorder RPC with whole refusal), covered by unit tests that pass here and by an E2E project whose 42 tests passed in a non-void full run of 1088/1088 matching the committed expectation.

---

_Verified: 2026-12-14T16:30:00Z_
_Verifier: Claude (gsd-verifier)_
