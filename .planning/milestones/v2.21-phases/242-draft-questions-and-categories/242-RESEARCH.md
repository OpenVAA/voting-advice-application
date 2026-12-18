# Phase 242: Draft Questions and Categories - Research

**Researched:** 2026-12-12
**Domain:** Supabase schema, RLS and triggers (draft state on `questions` and `question_categories`), plus the two frontend read paths
**Confidence:** HIGH on repo facts (every claim below was read on `feat/admin-content-editing` at `b68677fa1`); MEDIUM on the cost estimates, which are reasoned, not measured
**Phase context:** there is no `242-CONTEXT.md`. The locked decisions are the roadmap's operator rulings D1–D7 (2026-12-12), its standing rules and Phase 242's five success criteria (`ROADMAP.md`). Planning proceeds from ROADMAP + REQUIREMENTS + the milestone research.

## Summary

The phase is one schema change and one frontend parity fix. The schema change adds `draft boolean NOT NULL DEFAULT false` to both tables (D1), hides drafts and every question of a draft category from every reader who does not hold `project.edit_questions` (read policies) and from **every** caller of `get_questions` (unconditional filter), and refuses an answer to a draft question in `validate_answers_jsonb`. The frontend part makes the server-side local adapter drop the same rows, because nothing else stands between a static data file and `DataRoot`.

The two research flags are answered:

1. **Draft RLS through the category: a `private` SECURITY DEFINER helper, not an inline `EXISTS`.** The schema already decides this class of question this way. `rls-policy-map.md` rule 5 says a policy asks "its visibility question through the named visibility helpers", and the precedent is exact: `private.entity_has_confirmed_nomination` answers "is the row on another table that makes this row public in the required state" for the eight entity policies, as a STABLE SECURITY DEFINER SQL function in `private`, so that the policy does not depend on the other table's own row-level security. An inline `EXISTS (SELECT 1 FROM public.question_categories c …)` inside the questions policy would run under the **caller's** category RLS: it works today only because the category policy happens to hide the same rows, and it would silently change meaning the next time the category policy changes; for an entity grantee it also re-evaluates `user_can(read_structure)` once per question row. The helper reads one row by primary key and is called only on the non-editor arm.
2. **`DataRoot` does throw on a dangling category, and the Supabase path already never hands it one.** `Question.category` resolves through `DataRoot.getQuestionCategory` → `getChild`, which throws `DataNotFoundError` when the id is missing (`packages/data/src/objects/questions/base/question.ts` `get category()`; `packages/data/src/root/dataRoot.ts` `getChild`). `SupabaseDataProvider._getQuestionData` drops every question whose `category_id` is not in the returned categories (`.filter((row) => categoryRows.has(row.category_id))`), pinned by the unit test "drops a question whose category the RPC filtered out" in `supabaseDataProvider.test.ts`. So the voter app cannot crash on a draft category on the Supabase path even before this phase; this phase makes SQL exclude those questions itself so the adapter's guard is a second layer, not the only one. The **local** adapter is the gap: it applies its category-orphan drop only when a scope filter is passed (`localServerDataProvider.ts` `getQuestionData`: `filter` is `undefined` when no election, constituency or round is given), and it knows nothing of `draft`.

**Primary recommendation:** three plans. 242-01 (wave 1): red pgTAP first, then one `[db] [package]` commit holding the schema edits, migration `00027_question_drafts.sql`, its manifest line, regenerated types, dev-seed's `TABLE_COLUMNS`, the two `lint-schema.mjs` allow-list entries, and the amended checklist line; then targeted E2E. 242-02 (wave 1, parallel): local adapter parity with red-first unit tests. 242-03 (wave 2): the database-skill listings the change makes wrong, the phase's full E2E run and the migration-number / refusal-code re-check against v2.20.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MODEL-01 | Draft flag on both tables, default published; existing writers publish unchanged | `draft boolean NOT NULL DEFAULT false`, appended last in both tables. `bulk_import` passes every non-skipped key through (`501-bulk-operations.sql` `_bulk_upsert_record`), so a payload without `draft` stores `false` and one with `draft` sets it. No template or E2E dataset names the key today. dev-seed's `TABLE_COLUMNS` (`permittedKeys.ts`) must gain `draft` for both tables or dev-seed stops compiling |
| MODEL-02 | Drafts and questions of draft categories absent for anon, candidates and organization editors on every read path; pgTAP role matrix | Read policies of both tables (`302-rls.sql`), `get_questions` (`505-question-rpcs.sql`), Supabase provider (already orphan-safe), local adapter (needs code). Matrix identities exist: `candidate_a`, `organization_a`, `admin_a`, `admin_b` in `create_test_data()`; a project editor is built inline the way `22-content-policies.test.sql` builds `content_editor_a` |
| MODEL-03 | `project.edit_questions` holder reads drafts; the voter app viewed by a signed-in admin shows what voters see | The authenticated SELECT policies gain an `edit_questions` arm; `get_questions` filters drafts for every caller. Confirmed: the Admin App has no voter-preview route (`routes/admin/(protected)/` holds `argument-condensation`, `contestants`, `jobs`, `pending-tasks`, `question-info` only), so the roadmap's reading — the voter app viewed by a signed-in admin — stands. pgTAP proves `get_questions` as `admin_a` equals `get_questions` as anon |
| MODEL-04 | Answer to a draft question refused on write; stored answers kept | `validate_answers_jsonb` (`105-answers.sql`) gains a draft check on each changed key. Kept: nothing on a question UPDATE touches answers (`cascade_question_delete_to_answers` is DELETE-only; `validate_question_type_change` only re-validates), `upsert_answers` merges by default, and the trigger skips unchanged keys. `overwriteAnswers` (`universalDataWriter.ts`, the only `p_overwrite: true` caller) has no product call site |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Draft state | Database (`103-questions.sql`) | — | A column is the only shape every writer (editor, `bulk_import`, dev-seed, SQL) shares |
| Hiding drafts from non-editors | Database RLS (`302-rls.sql`) | — | `get_questions` is SECURITY INVOKER and PostgREST serves the tables directly; a frontend filter alone leaves direct reads open |
| Hiding drafts from every voter-app reader, admins included | `get_questions` | Supabase adapter orphan drop (existing) | MODEL-03: the admin viewing the voter app must see the anon set; RLS cannot do that because it must let the same admin read drafts directly |
| Static-data parity | Frontend server (`localServerDataProvider.ts`) | — | Reads JSON files, never the database |
| Answer refusal | Database trigger (`validate_answers_jsonb`) | — | Every answer writer (upsert_answers, admin writes, bulk_import, service role) passes through it |

## Current State (measured)

- `public.question_categories` and `public.questions` (`103-questions.sql`) have no draft-like column. `external_id` is the last column of each.
- Read policies: `anon_select_*` = `(SELECT project_open_for_voters(project_id))`; `authenticated_select_*` = `(SELECT user_can('project', project_id, 'project.read_structure')) OR (SELECT project_open_for_voters(project_id))`. Every entity grant holds `project.read_structure` (`rls-policy-map.md` matrix), so a draft predicate on the anon policy alone would leak drafts to candidates and party editors.
- Write policies: insert/update/delete on `project.edit_questions` for both tables.
- `get_questions(p_project_id, p_election_id, p_election_round …)`: `LANGUAGE sql STABLE SECURITY INVOKER`, filters categories and questions independently on scope; no category join.
- `validate_answers_jsonb`: plain (INVOKER) plpgsql trigger on `candidates` and `organizations`. Looks the question up with `WHERE q.id = p_question_id::uuid AND q.project_id = NEW.project_id`; on no row raises `Question % not found in project` (no SQLSTATE). Because the lookup runs under the caller's RLS, **after this phase a candidate's lookup of a draft question returns no row** and would raise "not found" before any draft check — the explicit refusal must be asked first, through a definer helper, for the refusal to be the same for every caller.
- Refusal codes: `OV001`–`OV010` are taken (`OV008`, `OV010` are not in the frontend's `REFUSAL_CODES`, so that list is not exhaustive). The database skill says "a new refusal the app must recognise takes the next code". v2.20 (`origin/feat/voter-production-readiness` at `bd953a303`) uses `OV001`–`OV010` only and has added no migration past `00026`.
- Migrations: last is `00026_preference_order_questions.sql`. pgTAP files: last is `77-question-choice-ids-unique.test.sql`.
- Local adapter: `getQuestionData` passes a filter only when a scope option is given; its orphan drop lives inside that filter.

## Recommended Design

### Schema (`schema/103-questions.sql`, migration `00027_question_drafts.sql`)

- `draft boolean NOT NULL DEFAULT false` on both tables, **declared last** in each `CREATE TABLE` (after `external_id`), with a column comment. A column added by migration lands last, and `yarn check:schema-equivalence` reports a different column order as a difference (`check-schema-equivalence.sh` header, "Two properties a developer meets").
- No index: drafts are rare and every read predicate already narrows by `project_id`; `idx_questions_category_id` serves the helper's primary-key probe on categories.

### Helpers (`schema/301-auth-functions.sql`, beside the other visibility helpers; header function list updated)

- `private.question_category_is_draft(p_category_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''` — `SELECT COALESCE((SELECT c.draft FROM public.question_categories c WHERE c.id = p_category_id), true)`. Deny by default: an unknown id answers "draft" (hidden). No GRANT/REVOKE: like the ten existing policy helpers it keeps the default EXECUTE so policies, which run as the caller, can call it; `private` is not exposed by PostgREST.
- `private.question_is_draft(p_question_id uuid, p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''` — true when a question with that id exists in that project and it or its category is a draft; false otherwise (so an unknown id keeps today's "not found" message). Used by the answer trigger only.
- Naming: neither name may contain `published` — `22-content-policies.test.sql` Section 6 asserts the three authenticated read policies match no `(can_access_project|has_role|uid\(\)|published)`.

### Read policies (`schema/302-rls.sql`), shapes to write

- `anon_select_question_categories`: `(SELECT project_open_for_voters (project_id)) AND NOT draft`
- `authenticated_select_question_categories`: `(NOT draft AND ((SELECT user_can ('project', project_id, 'project.read_structure')) OR (SELECT project_open_for_voters (project_id)))) OR (SELECT user_can ('project', project_id, 'project.edit_questions'))`
- `anon_select_questions`: `(SELECT project_open_for_voters (project_id)) AND NOT draft AND NOT (SELECT private.question_category_is_draft (category_id))`
- `authenticated_select_questions`: `(NOT draft AND NOT (SELECT private.question_category_is_draft (category_id)) AND ((SELECT user_can (…, 'project.read_structure')) OR (SELECT project_open_for_voters (project_id)))) OR (SELECT user_can (…, 'project.edit_questions'))`

Order matters twice. (a) Evaluation cost: the cheap column test first, the editor arm last, so a published row never pays for the `edit_questions` call and a draft row skips the read arm (OR and AND are evaluated left to right, as `29-authenticated-disjunct-order.test.sql` relies on for the entity policies). (b) `22-content-policies.test.sql`'s policy→permission census extracts the **first** permission literal of each qual with `substring(... from '((feedback|project|entity|nomination|account)\.[a-z_]+)')` and expects `authenticated_select_question_categories=project.read_structure` and `authenticated_select_questions=project.read_structure`; keeping `read_structure` first keeps those lines true.

In the migration the four policies are re-created with `DROP POLICY … ON …; CREATE POLICY …` (same names), so every census that counts policies by name keeps its count.

### `get_questions` (`schema/505-question-rpcs.sql`)

Add `AND NOT qc.draft` to the categories sub-select and `AND NOT q.draft AND NOT private.question_category_is_draft (q.category_id)` to the questions sub-select, right after the project predicate; amend the header to say drafts are excluded for every caller, so an admin's voter app shows what anon sees. Signature unchanged, so `assert:rpc-nullability` and the generated `Args` are unaffected. Leave `p_include_drafts` out (REQUIREMENTS "Future": LLM jobs and drafts).

### Answer refusal (`schema/105-answers.sql` `validate_answers_jsonb`)

Inside the loop, after the unchanged-key `CONTINUE` and **before** the question lookup: `IF private.question_is_draft (p_question_id::uuid, NEW.project_id) THEN RAISE EXCEPTION 'Question % is a draft and takes no answers', p_question_id USING ERRCODE = 'OV011'; END IF;`. Consequences: (1) every caller — candidate, organization editor, admin, service role, `bulk_import` — gets the same refusal; (2) an unchanged stored answer to a question that became a draft is skipped by the existing `CONTINUE` and is kept; (3) a candidate removing its own answer to a draft question (the key disappears, merge strips nulls) is not validated and is allowed. `OV011` is the next free code; the frontend needs no handling in this phase (the Contestant App never shows a draft question; the stale-page case is Phase 248's contestant-concurrency E2E), so `REFUSAL_CODES` is not touched. Note: `p_question_id::uuid` already raises on a non-uuid key today in the lookup; the helper call moves that cast earlier, which changes no message.

### What must change outside `schema/` in the same commit

| File | Change | Why |
|------|--------|-----|
| `migrations/00027_question_drafts.sql` | WHAT IT ADDS / CHANGES / LEAVES paragraphs; `ALTER TABLE … ADD COLUMN draft boolean NOT NULL DEFAULT false` ×2 + `COMMENT ON COLUMN` if the schema uses column comments (it uses `--` comments inside `CREATE TABLE`, which are not in the database, so none); the two helpers; `CREATE OR REPLACE` of `get_questions` and `validate_answers_jsonb` with bodies copied from the formatted `schema/`; the four policies dropped and re-created | README convention; equivalence compares function bodies verbatim |
| `migrations.manifest.json` | append `{"file": "00027_question_drafts.sql", "sha256": …}` | `assert:migrations-frozen` |
| `packages/supabase-types/src/database.ts` | `yarn db:types` | README: commit with the change |
| `packages/dev-seed/src/template/permittedKeys.ts` | `'draft'` in `TABLE_COLUMNS.question_categories` and `.questions` (alphabetical position as the lists are kept) | compile-time two-way check against the generated types |
| `apps/supabase/scripts/lint-schema.mjs` | two `SAME_PERMISSION_ALLOW` entries: `['public', 'question_categories', 'project.edit_questions']`, `['public', 'questions', 'project.edit_questions']`, each with its reason | **Check 9001 fails otherwise**: it reports any table whose read-permission set intersects its write-permission set; the new `edit_questions` read arm makes them intersect. See Pitfall 1 |
| `apps/supabase/supabase/tests/database/07-rpc-security.test.sql` | the "ten policy-only helpers" census becomes eleven (`question_category_is_draft`), `'11/0/11'`; one assertion that `private.question_is_draft` is SECURITY DEFINER with `search_path=''` | 07 is where private definer helpers' hardening is pinned |
| `apps/supabase/supabase/tests/database/22-content-policies.test.sql` | Section 6: description of the "no per-row publication column" assertion amended to the D1 rule; one new structural assertion that the four question read policies carry `draft` and only the two authenticated ones carry `project.edit_questions` | the old text states the retired rule |
| `.agents/code-review-checklist.md` | the Supabase line amended | Success criterion 5 |
| `.claude/skills/database/SKILL.md`, `extension-patterns.md`, `rls-policy-map.md`, `schema-reference.md` (in 242-03, not the schema commit) | each listing the change makes wrong: the "no per-row publication column" lines (SKILL.md review item 1, extension-patterns step text), the refusal-code list (`OV011`), the helper table (two helpers), the questions/categories policy row and columns, the `get_questions` and `validate_answers_jsonb` descriptions | Same practice as Phase 212; the narrative docs (docs site) are Phase 248's CLOSE-03 |

## Common Pitfalls

### Pitfall 1: `yarn db:lint:sql` check 9001 fails on the new read arm
**What goes wrong:** `apps/supabase/scripts/lint-schema.mjs` check 9001 collects, per table, the permission literals of SELECT policies and of INSERT/UPDATE/DELETE policies and reports an ERROR when the two sets intersect, unless `SAME_PERMISSION_ALLOW` lists that exact `[schema, table, permission]`. `project.edit_questions` in the authenticated read policies makes `questions` and `question_categories` intersect.
**Avoid:** add the two allow-list entries with a stated reason in present tense (a draft is read only by whoever may edit the project's questions; the matrix has no separate draft-read member) — the file calls these lists "a security surface", so the plan records the widening as a decision taken under D1/MODEL-03 and the phase report surfaces it. Seen failing first: run `yarn db:lint:sql` after the reset and before adding the entries, and record the 9001 finding.
**Do not:** hide the permission inside a helper to dodge the check (that is the "mechanism helper" route, LIST 3, meant for visibility questions, not authority).

### Pitfall 2: Column order breaks schema equivalence
Put `draft` last in both `CREATE TABLE`s.

### Pitfall 3: The red pgTAP file aborts instead of failing
At migration `00026` the column does not exist: any plain statement or `is()` query that names `draft` raises and aborts the transaction, so the run reports a bad plan instead of N failures. Write every write that names `draft` inside `lives_ok`/`throws_ok` (dynamic SQL strings), and read the flag as `to_jsonb(q) ->> 'draft'` (NULL at 00026, `'true'`/`'false'` after), never as `q.draft`. Assertions whose expected value is the same before and after (an editor sees a row that exists anyway; a stored answer is still present) must be paired with the draft state in the same `is()` (for example `ROW(visible, to_jsonb(q)->>'draft')`), so every assertion is red at 00026.

### Pitfall 4: The answer refusal reads as "not found" for candidates
The lookup in `validate_answers_jsonb` runs under the caller's RLS. Ask `private.question_is_draft` first.

### Pitfall 5: `get_questions` filters categories and questions independently
A published question under a draft category survives a category-only filter. The questions sub-select must test the category through the helper.

### Pitfall 6: The local adapter's orphan drop runs only with a scope filter
Make the draft-and-orphan pass unconditional, then apply the scope filter.

### Pitfall 7: A test passes for the wrong reason because the fixture is shared
`22` and `11` use `question_a` / `question_category_a`; flipping those to draft would change sibling assertions inside the same transaction. 78 creates its own rows in an id range no other file uses (`eeeeeeee-eeee-eeee-eeee-0000000078NN`, the 212 convention for `76`).

### Pitfall 8: Concurrency with v2.20 on numbers
`00027`, `78-…test.sql` and `OV011` are all "next free" numbers that v2.20 can also take. Re-check `origin/feat/voter-production-readiness` before the phase closes (242-03) and renumber at merge if taken; the roadmap's standing rule already says so for migrations.

## Accepted residue (recorded, not built)

- Stored answers to a draft question remain in the entity's `answers` jsonb and are readable wherever that entity row is readable. Voters' matching ignores them (the question is absent from `DataRoot`). Low-value leak; the milestone research (ARCHITECTURE § 3) records it the same way.
- The admin LLM jobs read through `get_questions` and therefore skip drafts (REQUIREMENTS "Future": `p_include_drafts`).
- `packages/data` has no draft concept: drafts never reach a `DataRoot`.

## Code Examples (shapes, not implementations)

- Helper precedent: `private.entity_has_confirmed_nomination` in `schema/301-auth-functions.sql` (definer, `search_path = ''`, SQL, no grant).
- Policy wrapping precedent: every policy wraps calls in `(SELECT …)`.
- pgTAP project editor fixture: `22-content-policies.test.sql` Section 3 (inserts one `grants` row for `content_editor_a`, impersonates with an empty grant array).
- Service-role `bulk_import` in pgTAP: `51-bulk-import-key-quoting.test.sql` (`set_config('request.jwt.claims', '', true)`, `set_config('role', 'service_role', true)`, then `reset_role()`).
- Red-then-green pgTAP run: `yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/78-question-drafts.test.sql`; the 212-01 plan's evidence form (`Failed N/N subtests`, no `Bad plan`).

## Environment Availability

| Dependency | Required By | Available | Fallback |
|------------|------------|-----------|----------|
| Docker + local Supabase | pgTAP, `db:reset`, `db:types`, `db:lint:sql`, `check:schema-equivalence`, E2E | Not started at boot; `openvaa-stack-up` from the repo root starts it (user CLAUDE.md) | none — execution starts with it |
| `E2E_SLOW_HOST=1` | full E2E on this 4-CPU box | set environment-wide; this branch carries the support (`tests/playwright.config.ts` runs 3 workers on a declared slow host) | — |
| `psql` | read-only checks | on PATH | — |

No new npm or Deno dependency: nothing to audit for package legitimacy.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pgTAP via `supabase test db` (database); vitest (frontend, dev-seed); Playwright through `tests/scripts/e2e-run.sh` (E2E) |
| Config file | `apps/supabase/supabase/tests/database/00-helpers.test.sql` (fixtures); `apps/frontend/vitest.config.*`; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/78-question-drafts.test.sql` |
| Full suite command | `yarn workspace @openvaa/supabase test:db` (all pgTAP); `yarn test:unit`; `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/242-full --no-db-reset` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MODEL-01 | default `false` on insert and on `bulk_import` without the key; `draft` key honoured by `bulk_import` | pgTAP | 78 quick run | ❌ Wave 0 (242-01 Task 1) |
| MODEL-01 | templates and E2E datasets carry no `draft` key | full E2E green, unchanged fixtures | `242-full` | ✅ existing suite |
| MODEL-02 | six-identity matrix on direct reads and `get_questions` | pgTAP | 78 quick run | ❌ Wave 0 |
| MODEL-02 | local adapter drops drafts, questions of draft categories and orphans, with and without scope filters | vitest | `yarn workspace @openvaa/frontend test:unit src/lib/server/api/adapters/local/dataProvider/localServerDataProvider.test.ts` | ✅ file exists, cases new (242-02) |
| MODEL-02 | Supabase provider never hands `DataRoot` an orphan | vitest | existing "drops a question whose category the RPC filtered out" | ✅ |
| MODEL-03 | editor and admin read drafts directly; `get_questions` as admin equals as anon | pgTAP | 78 quick run | ❌ Wave 0 |
| MODEL-04 | OV011 for candidate, organization editor, admin and service role on a draft question and on a question of a draft category; stored answers kept through draft → publish | pgTAP | 78 quick run | ❌ Wave 0 |
| structural | helper hardening; policy shapes; 9001 allow-list | pgTAP 07, 22; `yarn db:lint:sql` | full pgTAP; lint | ✅ files exist, assertions amended |

### Sampling Rate
- Per task commit: the 78 quick run (database tasks) or the one vitest file (frontend task)
- Per plan: full pgTAP on a freshly reset database + targeted E2E projects
- Phase gate: `242-full` green against the last full run on record plus summed deltas (expected delta 0: no spec or fixture changes)

### Wave 0 Gaps
- [ ] `apps/supabase/supabase/tests/database/78-question-drafts.test.sql` — the whole MODEL-01..04 database contract, red at `00026`
- [ ] new cases in `localServerDataProvider.test.ts` — red before the adapter change

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V4 Access Control | yes | RLS read arm on `project.edit_questions` via `user_can`; definer helpers in `private` with `search_path = ''` |
| V5 Validation | yes | answer trigger refuses writes to draft questions for every caller |
| V2/V3 Authentication/Session | no | unchanged |
| V6 Cryptography | no | — |

### Known Threat Patterns
| Pattern | STRIDE | Mitigation |
|---------|--------|------------|
| Draft read by an entity grantee through PostgREST | Information disclosure | draft term in both authenticated read policies; pgTAP cells for candidate and organization editor |
| Published question under a draft category read directly | Information disclosure | category term through `private.question_category_is_draft` in both question policies |
| Admin's voter-app session shows drafts | Information disclosure (to the admin's audience, e.g. a demo) | unconditional filter in `get_questions`; equality assertion admin vs anon |
| Definer helper as cross-tenant oracle | Information disclosure | lives in `private` (not exposed); answers only a boolean about a known id |
| Answer injected for a hidden question to skew matching later | Tampering | OV011 in `validate_answers_jsonb` before the RLS-scoped lookup |
| Widened lint allow-list hides a real read/write collapse | Elevation of privilege (process) | entries scoped to the two tables and the one permission, reason stated, decision surfaced in the phase report |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The cost of one definer call per question row on the non-editor arm is negligible at tens to low hundreds of questions per project | Recommended Design | Voter question load slower; measurable later with `EXPLAIN ANALYZE` on the e2e dataset |
| A2 | No E2E project drives the local server adapter (no `dataAdapter` local configuration in `tests/`) | 242-02 E2E scope | If one does, add it to 242-02's targeted runs |
| A3 | `25-matrix-conformance.test.sql` Section 3 is unaffected: it reads only "discriminating" policies (exactly one permission literal), and the two re-written read policies carry two, so they drop out of that set without changing any member's first discriminating policy | Structural tests | A red 25; the fix is to the expected set, recorded in the SUMMARY |

## Open Questions (RESOLVED)

1. **The 9001 allow-list widening.** RESOLVED: two `SAME_PERMISSION_ALLOW` entries with a stated reason, as the mechanical consequence of D1 + MODEL-03 (242-01 Task 2). Surfaced to the user in the phase report rather than blocking. If the operator prefers a different shape (for example a separate draft-read permission member), that is an enum and matrix change — a new phase decision.
2. **`OV011` versus a standard SQLSTATE.** RESOLVED: `OV011`, so the Contestant App can recognise the refusal when Phase 248 adds the stale-page case; re-checked against v2.20 in 242-03.
3. **Skill listings in the schema commit or later.** RESOLVED: the checklist line goes in the schema commit (success criterion 5: "in the same change"); the database-skill listings follow in 242-03, before the full run, to keep 242-01's single commit within scope.

## Sources

### Primary (HIGH)
- `apps/supabase/supabase/schema/103-questions.sql`, `105-answers.sql`, `301-auth-functions.sql`, `302-rls.sql` (lines 945–1077), `501-bulk-operations.sql`, `503-entity-rpcs.sql` (`upsert_answers`), `505-question-rpcs.sql`
- `apps/supabase/supabase/tests/database/07-rpc-security.test.sql` (policy-only helper census), `22-content-policies.test.sql` (Sections 3 and 6, permission census), `25-matrix-conformance.test.sql` (Section 3), `29-authenticated-disjunct-order.test.sql`, `00-helpers.test.sql`
- `apps/supabase/scripts/lint-schema.mjs` (check 9001), `check-schema-equivalence.sh` (header), `apps/supabase/README.md`
- `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` (`_getQuestionData`) and its test; `apps/frontend/src/lib/server/api/adapters/local/dataProvider/localServerDataProvider.ts` and its test; `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` (`REFUSAL_CODES`); `apps/frontend/src/lib/api/base/universalDataWriter.ts`
- `packages/data/src/objects/questions/base/question.ts`, `packages/data/src/root/dataRoot.ts`; `packages/dev-seed/src/template/permittedKeys.ts`
- `.agents/code-review-checklist.md`; `.claude/skills/database/SKILL.md`, `rls-policy-map.md`, `extension-patterns.md`
- `.planning/milestones/v2.19-phases/212-ranking-questions-in-the-database-and-bulk-import/212-01-PLAN.md` (the repo's plan form for a red-first migration phase)
- `origin/feat/voter-production-readiness` at `bd953a303` (migrations end at 00026; codes OV001–OV010)

### Secondary
- Milestone research `research/SUMMARY.md`, `ARCHITECTURE.md` § 3, `PITFALLS.md` Pitfall 5, `FEATURES.md` (draft section)

## Metadata

**Confidence breakdown:** schema and test facts HIGH; design HIGH (it follows existing helpers and policy shapes); cost MEDIUM (reasoned).
**Research date:** 2026-12-12 · **Valid until:** the next schema change on this branch or v2.20's first migration.
