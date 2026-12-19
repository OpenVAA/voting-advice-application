---
phase: 242-draft-questions-and-categories
status: clean
reviewer: inline (the executing session had no sub-agent tool, so the gsd-code-review agents were not spawned; the review below was done by reading the phase diff)
files_reviewed: 13
findings: 0
---

# Phase 242 code review

Scope: the source changes of `c556a8684`, `27ba377e6`, `9618af11d` (schema 103/105/301/302/505, migration 00027, manifest, `lint-schema.mjs`, `database.ts`, `permittedKeys.ts`, the checklist line, pgTAP 07/22/78, `localServerDataProvider.ts` and its test).

## Checked, no finding

- **Every writer passes the refusal.** `validate_answers_jsonb` is the BEFORE INSERT/UPDATE trigger on both answer tables, so `upsert_answers`, admin writes, `bulk_import` and the service role all meet OV011 (pgTAP 78 cells for candidate, organization editor, admin, service role). The `p_question_id::uuid` cast now happens in the helper call, one statement earlier than before; the error for a non-uuid key is unchanged.
- **Stored answers survive.** Unchanged keys `CONTINUE` before the draft check; `cascade_question_delete_to_jsonb_answers` only removes keys; `validate_question_type_change` re-validates through `validate_answer_value`, not this trigger. Retention proven in 78 Section 5.
- **No reader gets an orphan.** The frontend reads questions only through `get_questions` (no `.from('questions')` / `.from('question_categories')` outside tests); `get_questions` drops questions of draft categories in SQL and `_getQuestionData` drops orphans as a second layer; the local adapter now does the same on every load.
- **Definer helpers.** Both in `private`, `search_path = ''`, boolean answers about a known id; unknown category = draft (deny by default), unknown question = not draft (keeps the "not found" message). Hardening pinned in `07`.
- **Policy cost.** The category helper is a primary-key probe and sits after the cheap `NOT draft` test; the editor arm is last, so a published row never evaluates it for a reader with `read_structure` or an open project.
- **Schema / migration parity.** Equivalence EQUAL; the explicit migration GRANT mirrors schema 301's `GRANT … ON ALL FUNCTIONS IN SCHEMA private`.
- **Local adapter.** No `as` cast; `isDraft` narrows with `'draft' in row`; the scope logic is unchanged and applied to the draft-free result.

## Accepted residue (as planned, not findings)

- Stored answers to a draft question remain in the entity's `answers` and are readable wherever the entity row is (T-242-07).
- The admin LLM jobs read through `get_questions` and skip drafts (REQUIREMENTS "Future": `p_include_drafts`).
- OV011 is not in the frontend's `REFUSAL_CODES`; the stale-page case is Phase 248's.
