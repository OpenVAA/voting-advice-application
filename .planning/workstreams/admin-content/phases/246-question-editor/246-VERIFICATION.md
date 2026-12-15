---
phase: 246-question-editor
verified: 2026-12-15T09:35:00Z
status: human_needed
score: 10/10 must-haves verified (4/4 roadmap success criteria, 6/6 requirements)
overrides_applied: 0
human_verification:
  - test: "Native-speaker review of the editor catalogue added to apps/frontend/messages/{fi,sv,da,et,fr,lb}/adminApp.questions.json (127 editor keys per locale)"
    expected: "Each string reads naturally and says the same as the en source, notably editor.refused.*, editor.confirm.*, editor.changes.*, editor.leave.* and editor.translations.missing"
    why_human: "The keys exist and are non-empty in all seven locales (checked), but translation quality cannot be judged by grep or tests"
  - test: "Open an answered ordinal question in the editor, relabel a choice, change the type, change scope, then Save; also edit with a second tab to trigger a conflict, and navigate away with unsaved changes"
    expected: "The confirmation dialog reads clearly and names the candidate and party counts with each change listed in plain words; the conflict banner and Reload question / Save question again flow is understandable; the leave dialog and the browser's own unload prompt both appear"
    why_human: "E2E asserts the texts, focus and roles, but the clarity of the wording and the overall flow for an admin is a UX judgement"
---

# Phase 246: Question Editor Verification Report

**Phase Goal:** An admin creates and edits any question, of any type and in every locale, without silently changing what candidates' stored answers mean.
**Verified:** 2026-12-15T09:35:00Z
**Status:** human_needed (every automated check passes; two human-only checks remain)
**Re-verification:** No. This is the initial verification.

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Create and edit every question type with its own fields; choices have stable ids and an explicit `normalizableValue`; reordering changes neither | VERIFIED | `QuestionForm.svelte` offers all 10 types from `QUESTION_TYPE_KEYS` (labels.ts l.11-22). `TYPE_SETTING_KEYS` (questionForm.ts l.26) maps each type's settings, with bounds for number, multipleText, multipleChoiceCategorical and preferenceOrder (ranking). `buildChoices` (l.398) matches choices by id with its JSON type and keeps every stored key; on ordinal it writes `normalizableValue` from the posted value. `choices.order` carries `{key,id}`, and the inputs are keyed by a form-local key, never by the id. `newChoiceId` gives `choice-xxxxxx` once. E2E `editor: moving choices changes only their order; their ids and values stay` asserts that the stored choices equal the old objects permuted. Create E2E covers 8 types; image and date have no fields of their own and go through the same path (see Info). |
| 2 | Every localized field in every project locale; missing translations visible before publishing; external id on create, read-only after; election/constituency/entity-type/category assignment editable; job-written `custom_data` survives | VERIFIED | Inputs per `projectLocales()` for name, short_name, info and choice labels; `missingLine` notes and the readiness line (QuestionForm l.237-290). `createQuestion` inserts `external_id: generateQuestionExternalId()` (writer l.1334); `QUESTION_FIELD_KEYS` (l.351) excludes `external_id` and `draft`, so a save can never write them. The summary band shows the external id as text (l.643). Scope checkbox groups `election_ids`, `constituency_ids` and `entity_type` and the category select are in the form; the server validates them against the project's own (`allWithin`, `categoryMissing`). `applyCustomDataPatch` keeps unowned keys; the server builds the patch over the re-read row, and the version check catches a job write in between. E2E `a key a background job wrote after the page loaded survives a save` asserts `{...settings, [JOB_KEY]: jobValue}`. |
| 3 | Changing an answered question's type, category type, choice meaning or scope asks for confirmation naming the answer count; a database refusal shows a localised message naming no candidate | VERIFIED | `semanticDiff` (semanticDiff.ts) reports type, categoryType, choiceLabel (D-15 honoured: filling an empty locale is not a change), choiceValue, choiceRemoved, choiceAdded, bounds and scope. The browser runs it in `submit` (QuestionForm l.530-546). The server re-runs it against the re-read row and counts (`saveQuestionEdit` l.179-192) and answers 409 `confirm` unless `confirmed=true`; unknown counts also ask. OV012 maps to `answers`, then to the catalogue key `editor.refused.answers` (questionRefusals.ts), so no DB text reaches the page. E2E asserts the dialog shows `editor.confirm.counts` with the candidate and party counts, that Cancel writes nothing, and that the refused banner text has no UUID and no answering candidate's name, with the row unchanged. |
| 4 | Leave guard; conflict offers reload; `admin-questions` E2E drives the editor; phase closes on a green full E2E run | VERIFIED | `beforeNavigate` cancels a dirty navigation and opens the leave dialog; `beforeunload` is attached while the form is dirty (l.194-209). On a version mismatch the server returns 409 `changed` with the current row; the form shows the conflict alert, Reload question (`invalidateAll`) and Save question again. E2E `leaving with unsaved changes asks first…` and `a save over a newer version offers Reload question…` both passed. `tests/e2e-runs/246-full/summary.json`: total 1114, passed 1114, failed 0, flaky 0, didNotRun 0, `void: null`, wrapperExit 0; admin-questions 66/66. The run's HEAD is `f297d2c68`; `git diff f297d2c68..HEAD` outside `.planning` is empty, so the run covers the current tree. |

**Score:** 4/4 roadmap criteria; all six requirements are satisfied.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/frontend/src/lib/admin/questions/questionForm.ts` | parse, validate, diff, custom_data merge | VERIFIED | 645 lines, used by the browser form and the server |
| `apps/frontend/src/lib/admin/questions/semanticDiff.ts` | shared semantic diff | VERIFIED | imported by QuestionForm.svelte and questionEditor.ts |
| `apps/frontend/src/lib/server/admin/questionEditor.ts` | load, save, create with server re-check | VERIFIED | called from both routes' `+page.server.ts` |
| `apps/frontend/src/lib/admin/questions/components/{QuestionForm,ChoiceEditor,TypeSettings,SemanticChanges}.svelte` | editor UI | VERIFIED | mounted by the `[questionId=uuid]` and `new` routes |
| `apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/`, `.../new/` | routes | VERIFIED | load plus `save` action via `adminFormAction` |
| `supabaseAdminWriter.ts` `getQuestionForEditor`/`createQuestion`/`saveQuestion`/`lastQuestionSortOrder` | writer | VERIFIED | versioned update; OV007, OV012, 42501 and invalid are mapped |
| `packages/app-shared/src/utils/orderKeys.ts`, migration `00037_question_order_keys.sql` | fractional keys (D-01..D-13) | VERIFIED | used by createQuestion, the save move and reorderQuestions |
| `apps/frontend/messages/*/adminApp.questions.json` | 7-locale catalogue | VERIFIED | 127 editor keys in each of en, fi, sv, da, et, fr and lb; 0 empty |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| QuestionForm submit | semanticDiff / needsConfirmation | browser pre-check | WIRED |
| `save` action | `saveQuestionEdit` | re-read, parse, version check, semantic re-check | WIRED |
| `saveQuestionEdit` | `writer.saveQuestion(id, changes, expectedVersion)` | versioned PostgREST update | WIRED |
| DB OV012 | `answers`, then `editor.refused.answers` | `isRefusal(error,'answersInvalidated')`, then `questionRefusalKey` | WIRED |
| 409 `changed` | conflict banner / `invalidateAll` reload | `changedOf(form)`, then `newer` | WIRED |
| `createQuestion` | `generateQuestionExternalId`, `keyBetween(last, undefined)` | insert | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| QuestionForm summary band / confirm dialog | `counts` | `writer.questionAnswerCounts()` in load and save | Yes (E2E asserts the base question's real counts) | FLOWING |
| QuestionForm fields | `question` | `getQuestionForEditor`, RLS select of `ADMIN_QUESTION_EDITOR_COLUMNS` | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Editor units (form, diff, components, routes, writer) | `npx vitest run src/lib/admin/questions src/lib/server/admin/questionEditor.test.ts src/routes/admin/(protected)/questions src/lib/api/adapters/supabase/adminWriter` | 34 files, 698 passed | PASS |
| app-shared (orderKeys, schemas, interchange, tsup split) | `npx vitest run` in packages/app-shared | 30 files, 570 passed | PASS |
| DataRoot category-first order | `npx vitest run src/root` in packages/data | 23 passed | PASS |
| Full E2E | read `tests/e2e-runs/246-full/summary.json` (not re-run, as instructed) | 1114/1114, not void, exit 0 | PASS |

### Probe Execution

Not applicable. The phase declares no `probe-*.sh`; its proofs are the E2E run, the unit tests and pgTAP.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|------------|--------|----------|
| EDIT-01 | 05, 08, 10, 11, 13 | SATISFIED | Truth 1; create E2E for 8 types, edit E2E |
| EDIT-02 | 05, 08, 11 | SATISFIED | Truth 1; E2E for choice moves; `buildChoices` matches by id |
| EDIT-03 | 01, 10, 11 | SATISFIED | Truth 2; missing-translation E2E |
| EDIT-04 | 05, 07, 09, 11, 13 | SATISFIED | Truth 2; external id generated on create and excluded from save keys; job-key E2E; category move E2E |
| EDIT-05 | 06, 07, 09, 10, 12, 16 | SATISFIED | Truth 3; confirmation and OV012 E2E |
| EDIT-06 | 10, 11, 12 | SATISFIED | Truth 4; leave and conflict E2E |

No orphaned requirements: REQUIREMENTS.md maps exactly EDIT-01..06 to Phase 246. Their unchecked boxes are expected, since executors were told not to edit the file.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (phase diff, `apps` `packages` `tests`) | none | No TODO, FIXME, TBD or XXX added by this phase (`git diff` + lines checked) | none | none |
| supabaseAdminWriter.ts | 388 | `TODO: Rename…` | Info | Older than this phase; not introduced here |

### Info (non-blocking)

- Image and date questions are not created in E2E. They have no type-specific fields (`TYPE_SETTING_KEYS` empty, `TypeSettings` says "no settings"), they are offered in the type select, and they go through the same create and save path that the other eight types prove.
- Editing a question's scope (elections, constituencies, entity types) is covered by unit tests (`semanticDiff.test.ts` scope cases, `QuestionForm.svelte.test.ts`, server validation), not by an editor E2E. The category editor's scope E2E uses the same checkbox pattern.
- D-14 (app-shared split per module) and D-15 (filling an empty choice-label translation is not semantic) are both visible in the code: `labelChanged` returns false when the stored text was empty, and there are server and unit tests for it.

### Human Verification Required

1. **Translation review.** Test: a native speaker reads the editor strings in fi, sv, da, et, fr and lb. Expected: natural wording that says the same as en. Why human: quality of draft translations.
2. **Editor flow wording.** Test: walk through confirmation, conflict, refusal and leave on an answered question. Expected: the messages are clear to an admin. Why human: a UX judgement beyond the asserted texts.

### Gaps Summary

There are no gaps. All four roadmap criteria and EDIT-01..06 are backed by code that is substantive, wired and has data flowing through it. The server re-checks semantics and versions independently of the browser, and a green, non-void full E2E run (1114/1114) covers the current tree. The status is `human_needed` only because the translations and the UX wording need a human reader.

---

_Verified: 2026-12-15T09:35:00Z_
_Verifier: Claude (gsd-verifier)_
