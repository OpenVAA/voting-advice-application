# Phase 242: Draft Questions and Categories - Pattern Map

Each file the phase creates or changes, with the closest existing analog to copy its shape from. Read the analog before writing; copy structure, not text.

| File (new / changed) | Role | Analog | What to copy |
|---|---|---|---|
| `apps/supabase/supabase/tests/database/78-question-drafts.test.sql` (new) | pgTAP contract, red first | `76-preference-order-questions.test.sql` (frame, prefix convention, `eeeeeeee-…-0000000076NN` ids); `22-content-policies.test.sql` Section 3 (inline project editor `content_editor_a`) and cells 1–5 (count-under-identity form); `51-bulk-import-key-quoting.test.sql` (service-role `bulk_import`) | header with Depends-on list, `BEGIN`/`plan (N)`/`finish ()`/`ROLLBACK`, every description starting `DRAFT: ` |
| `schema/103-questions.sql` | table DDL | the existing `external_id` column and its comment | `-- <one-line meaning>` comment above the column; column last |
| `schema/301-auth-functions.sql` | visibility helpers | `private.entity_has_confirmed_nomination` (definer SQL, `search_path = ''`, no grant) and the file's header function list | header comment block (what it answers, why definer, deny-by-default), entry in the header list |
| `schema/302-rls.sql` | read policies | the current `anon_select_*` / `authenticated_select_*` of both tables | `(SELECT …)` wrapping, the comment above each policy |
| `schema/505-question-rpcs.sql` | `get_questions` | its own body | project predicate first, then the new draft predicates, then the scope filters |
| `schema/105-answers.sql` | answer trigger | `validate_answers_jsonb` itself; `upsert_answers`'s `RAISE … USING ERRCODE = 'OV002'` | constant message with the id, `USING ERRCODE` |
| `migrations/00027_question_drafts.sql` (new) | appended migration | `00026_preference_order_questions.sql`, `00015_entity_version_guard.sql` | banner, WHAT IT ADDS / CHANGES / LEAVES, bodies copied from formatted `schema/` |
| `migrations.manifest.json` | manifest | its last entry | `{ "file", "sha256" }` |
| `packages/dev-seed/src/template/permittedKeys.ts` | column mirror | `TABLE_COLUMNS.question_categories` / `.questions` | alphabetical insert |
| `apps/supabase/scripts/lint-schema.mjs` | 9001 allow-list | the `admin_jobs` entry of `SAME_PERMISSION_ALLOW` | one `//` reason line per entry |
| `tests/database/07-rpc-security.test.sql` | helper census | the "ten policy-only helpers" assertion and the `private.nomination_is_placeholder` hardening assertion | count string, regprocedure form |
| `tests/database/22-content-policies.test.sql` | structural policy assertions | Section 6 | `pg_policies` reads, `plan (N)` bump |
| `apps/frontend/src/lib/server/api/adapters/local/dataProvider/localServerDataProvider.ts` | local read parity | its own `appliesTo` helper (module-level, TSDoc'd) | a second module-level helper, TSDoc |
| `.../localServerDataProvider.test.ts` | unit tests | its own `getQuestionData` describe and `FIXTURES` | fixtures outside `ALL_CATEGORIES`/`ALL_QUESTIONS` |
| `.agents/code-review-checklist.md`, `.claude/skills/database/*.md` | docs | Phase 212's skill listing edits (`212-01-PLAN.md` Task 2 step 6) | fix only what the change makes wrong; dated "Updated" entry with measured counts |
