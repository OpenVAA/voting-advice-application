# Phase 243: Question Integrity Guards - Pattern Map

**Mapped:** 2026-12-13
**Files analyzed:** 11 (6 SQL/schema/test, 3 generated/manifest/doc, 2 docs groups)
**Analogs found:** 11 / 11

Every file below is copied in **shape, not text**. Read the analog before writing. Schema bodies are written formatted in `schema/` first and copied verbatim into `00028` (`yarn check:schema-equivalence` compares them). Comment hygiene applies to every comment written (no history, no `.planning` refs, no `D-NN`).

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `apps/supabase/supabase/schema/103-questions.sql` (+ `validate_question_category_project()` + 2 triggers + REVOKE; + `enforce_row_version()` + 2 triggers) | trigger (tenancy + version guard) | event-driven (BEFORE row) | `011-validation-functions.sql:385-397` (`validate_nomination` Tenancy block) + `104-nominations.sql` trigger/REVOKE block; `507-admin-contestant-rpcs.sql:250-253` (OV007 wording) | exact |
| `apps/supabase/supabase/schema/105-answers.sql` (`validate_question_type_change`: MCC arm, `OV012`, header) | trigger (stored-answer protection) | event-driven / batch re-validate | its own body (lines 112-171) + `011` ranking-bounds branch (lines 245-289) | exact (self) |
| `apps/supabase/supabase/schema/011-validation-functions.sql` (+ `public.multiple_choice_selection_fits(...)`, optional) | utility (IMMUTABLE SQL helper) | transform | `public.nomination_requests_parent` (lines 518-532) / `nomination_shape_rule` (300-320) | exact |
| `apps/supabase/supabase/schema/505-question-rpcs.sql` (+ `admin_question_answer_counts(uuid)`, header list) | RPC (admin read) | request-response, aggregate | `503-entity-rpcs.sql:649-712` (`admin_get_entity_user_data`) | exact |
| `apps/supabase/supabase/migrations/00028_question_integrity_guards.sql` (new) | migration | batch DDL | `migrations/00027_question_drafts.sql` | exact |
| `apps/supabase/supabase/migrations.manifest.json` | config | — | its last entry (`00027`) | exact |
| `apps/supabase/supabase/tests/database/79-question-integrity-guards.test.sql` (new) | test (pgTAP, red first) | — | `78-question-drafts.test.sql` (frame, inline editor), `68-entity-version-guard.test.sql` (backdate), `76-preference-order-questions.test.sql` Section 6 (tightening refusals), `51-bulk-import-key-quoting.test.sql` (service-role `bulk_import`), `07-rpc-security.test.sql:231-263` (`to_regprocedure`) | exact |
| `packages/supabase-types/src/database.ts` | generated types | — | `yarn db:types` output | n/a (generated) |
| `packages/supabase-types/RPC-NULLABILITY.md` (+ § 5) | doc (gate evidence) | — | § 4 `admin_get_entity_user_data` (lines 249-281) | exact |
| `.claude/skills/database/{SKILL.md,schema-reference.md,rls-policy-map.md}` (243-02) | docs | — | 242's skill-listing edits (fix only what the change makes wrong) | role-match |
| `apps/frontend/.../supabaseAdminWriter.ts` | — | — | **not changed this phase**; `ADMIN_RPC_CODES.changed = 'OV007'` (lines 100-112) already maps the version refusal | reference only |

Untouched by design: `501-bulk-operations.sql` (Phase 244 owns it), `302-rls.sql`, `303-column-grants.sql`, dev-seed `permittedKeys`, frontend.

## Pattern Assignments

### `schema/103-questions.sql` — tenancy trigger (`validate_question_category_project`)

**Analog:** `apps/supabase/supabase/schema/011-validation-functions.sql` lines 385-397 (inside `validate_nomination`), and its trigger + REVOKE in `schema/104-nominations.sql` lines 91-105.

**Core tenancy check** (011, lines 385-391):
```sql
  -- Tenancy: the nomination's election and constituency must belong to the nomination's own project. The foreign keys name the rows, not their project, so without this an entity grantee of project A could write or move a nomination into project B's contest. Checked for every writer, admins and service_role included, because a cross-project nomination is corrupt data whoever wrote it. ...
  IF NOT EXISTS (
    SELECT 1 FROM public.elections e WHERE e.id = NEW.election_id AND e.project_id = NEW.project_id
  ) THEN
    RAISE EXCEPTION 'Nomination election % does not belong to the nomination''s project %', NEW.election_id, NEW.project_id
      USING ERRCODE = 'check_violation';
  END IF;
```
Apply as: `IF NOT EXISTS (SELECT 1 FROM public.question_categories c WHERE c.id = NEW.category_id AND c.project_id = NEW.project_id) THEN RAISE EXCEPTION 'Question category % does not belong to the question''s project %', NEW.category_id, NEW.project_id USING ERRCODE = 'check_violation';`. Category arm (`TG_TABLE_NAME = 'question_categories'`): when `NEW.project_id IS DISTINCT FROM OLD.project_id AND EXISTS (SELECT 1 FROM public.questions q WHERE q.category_id = NEW.id AND q.project_id <> NEW.project_id)` → same code. Function: `RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''` (DEFINER so the lookup ignores the writer's RLS; say so in the header comment, as the nomination comment does).

**Trigger + REVOKE** (104-nominations.sql, lines 95-105):
```sql
CREATE TRIGGER validate_nomination_before_insert_or_update
BEFORE INSERT OR UPDATE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION public.validate_nomination ();

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.validate_nomination ()
FROM
  PUBLIC,
  anon,
  authenticated;
```
Apply as `CREATE TRIGGER validate_question_category_project BEFORE INSERT OR UPDATE OF category_id, project_id ON public.questions …` and `… BEFORE UPDATE OF project_id ON public.question_categories …`. The REVOKE is required by the `60-function-hardening` FH census (lines 88/111/137: no API role may execute a DEFINER trigger function of `public`).

**Column-filtered trigger form in this same file** (103, lines 45-48), the precedent for `UPDATE OF`:
```sql
-- Refuses an entity type filter that is not null or a JSON array of entity types, for every writer; the function is declared in 011-validation-functions.sql.
CREATE TRIGGER validate_entity_type_list
BEFORE INSERT OR UPDATE OF entity_type ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.validate_entity_type_list ();
```
Placement: question_categories triggers sit after line 48; questions triggers after `validate_question_choices_before_insert_or_update` (line 225-227). Add one line to the file header (lines 1-3) naming the new guards.

---

### `schema/103-questions.sql` — version guard (`enforce_row_version`)

**Analog:** `schema/507-admin-contestant-rpcs.sql` lines 250-253 (wording + code), `set_updated_at` trigger at 103 lines 41-43 / 96-98 (the trigger it must sort before).

```sql
  IF (v_old ->> 'updated_at')::timestamptz IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'admin_update_entity: the entity has changed since it was read'
      USING ERRCODE = 'OV007';
  END IF;
```
```sql
CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at ();
```
Body (RESEARCH Pattern 3): NULL `NEW.updated_at` → `'%: the version is required', TG_TABLE_NAME USING ERRCODE = '22023'`; `NEW.updated_at IS DISTINCT FROM OLD.updated_at` → `'%: the row has changed since it was read', TG_TABLE_NAME USING ERRCODE = 'OV007'`. INVOKER (reads only OLD/NEW), `SET search_path = ''`. Trigger **must be named `enforce_row_version`** (`BEFORE UPDATE OF updated_at`) on both tables — alphabetical firing puts it before `set_updated_at`; a later-sorting name refuses every current-version write (measured). State the ordering dependency in the trigger comment. Being INVOKER it needs no REVOKE for FH's definer census, but `60`'s "every function of public sets search_path" (line 65) applies.

---

### `schema/105-answers.sql` — `validate_question_type_change` (MCC arm, OV012)

**Analog:** its own body, lines 112-171.

**Early-return condition to widen** (lines 124-130):
```sql
  IF OLD.type IS NOT DISTINCT FROM NEW.type
     AND OLD.choices IS NOT DISTINCT FROM NEW.choices
     AND (NEW.type != 'preferenceOrder'
          OR ((OLD.custom_data -> 'minSelections') IS NOT DISTINCT FROM (NEW.custom_data -> 'minSelections')
              AND (OLD.custom_data -> 'maxSelections') IS NOT DISTINCT FROM (NEW.custom_data -> 'maxSelections'))) THEN
    RETURN NEW;
  END IF;
```
→ `NEW.type NOT IN ('preferenceOrder', 'multipleChoiceCategorical')`.

**Loop + refusal to extend** (lines 136-148; the organization loop 150-162 is identical):
```sql
  LOOP
    BEGIN
      PERFORM public.validate_answer_value(p_entity_record.answer_value, NEW.type, p_valid_choices, NEW.custom_data);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Cannot change question % type, choices or bounds: existing answer for candidate % would be invalid: %',
        NEW.id, p_entity_record.id, SQLERRM;
    END;
  END LOOP;
```
Add, inside the same `BEGIN … EXCEPTION` block after `PERFORM`, the MCC "newly broken" check (fits OLD effective bounds — or OLD type was not MCC — and not NEW) raising `Multiple-choice answer selects fewer choices than the question requires` / `… more choices than the question allows`. Add `USING ERRCODE = 'OV012'` to both outer `RAISE`s. Update the header comment (lines 113-116) to state the MCC rule and the code.

**Wording/bounds precedent** (011 ranking branch, lines 265-288):
```sql
        IF p_min IS NULL AND p_max IS NULL THEN
          p_min := p_choice_count::numeric;
          p_max := p_choice_count::numeric;
        ELSE
          p_min := COALESCE(p_min, 1::numeric);
          p_max := COALESCE(p_max, p_choice_count::numeric);
        END IF;
        IF p_count < p_min THEN
          RAISE EXCEPTION 'Ranking answer ranks fewer choices than the question requires';
        END IF;
```
MCC effective bounds differ (data-model rule): `min = LEAST(GREATEST(COALESCE(mn,1),1), n)`, `max = LEAST(COALESCE(mx,n), n)`, `mn`/`mx` read only when `jsonb_typeof = 'number'`; count = `count(DISTINCT e)`; null/absent/empty array → never "newly broken". Do **not** touch `validate_answer_value`'s MCC branch (011 lines 219-231).

---

### `schema/011-validation-functions.sql` — `multiple_choice_selection_fits` (optional helper)

**Analog:** `public.nomination_requests_parent`, lines 518-532:
```sql
-- True when the custom data carries `requestedParentOrganization` as a string holding something other than white space. ...
--
-- `validate_nomination_parent_required` and `enforce_nomination_confirmation` ask it, so the two read the request alike.
--
-- Reads no table, so it is IMMUTABLE and not SECURITY DEFINER. It lives in `public` because this file is applied before the `private` schema exists.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.nomination_requests_parent (p_custom_data jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    ...,
    false
  );
$$;
```
Signature: `public.multiple_choice_selection_fits (p_value jsonb, p_choices jsonb, p_custom_data jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = ''`. Keep the `-----` banner + "Reads no table … lives in `public` because …" sentence. It appears in generated types (harmless); INVOKER, so no definer census changes. Inlining in the trigger is the alternative if the planner prefers no new public function.

---

### `schema/505-question-rpcs.sql` — `admin_question_answer_counts(uuid)`

**Analog:** `schema/503-entity-rpcs.sql` lines 649-712 (`admin_get_entity_user_data`).

**Header comment shape** (503, lines 650-657):
```sql
--------------------------------------------------------------------------------
-- admin_get_entity_user_data: the editable row of ONE entity of a project the caller administers, or no row
--
-- The row get_entity_user_data returns ... for a caller who holds `project.edit_entities` on p_project_id: ...
--
-- Returns no row -- never raises -- to a caller without that permission on the project, ...
--
-- SECURITY INVOKER: the row comes back only when the caller's own row-level security admits it too. EXECUTE is authenticated only.
--------------------------------------------------------------------------------
```
**Signature + gate** (503, lines 658-697):
```sql
CREATE OR REPLACE FUNCTION public.admin_get_entity_user_data (
  p_project_id uuid,
  ...
) RETURNS TABLE (
  id uuid,
  ...
) LANGUAGE sql STABLE SECURITY INVOKER
SET
  search_path = '' AS $$
  SELECT ...
  FROM public.candidates c
  WHERE ...
    AND c.project_id = p_project_id
    AND COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false)
  UNION ALL
  ...
$$;
```
**Grants** (503, lines 699-706):
```sql
REVOKE
EXECUTE ON FUNCTION public.admin_get_entity_user_data (uuid, public.entity_type, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_get_entity_user_data (uuid, public.entity_type, uuid) TO authenticated;
```
Apply: `RETURNS TABLE (question_id uuid, candidate_count integer, organization_count integer)`, gate `COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false)` (use the analog's `COALESCE` form), body per RESEARCH Pattern 4 (key-present counts via `jsonb_object_keys`, `LEFT JOIN`, `::integer` counts, drafts included). INVOKER — a DEFINER function here would redden the `07-rpc-security` § 8c census. Add `- admin_question_answer_counts() - …` to 505's `-- Functions:` header list (lines 3-4); place after `get_questions` (ends line 80).

---

### `migrations/00028_question_integrity_guards.sql` (new)

**Analog:** `migrations/00027_question_drafts.sql` lines 1-9 (banner):
```sql
--------------------------------------------------------------------------------
-- Draft questions and question categories
--
-- WHAT IT ADDS. ...
--
-- WHAT IT CHANGES. ...
--
-- WHAT IT LEAVES. Every other table, column, policy, trigger, grant and function, the write policies of the two tables included.
--------------------------------------------------------------------------------
```
Then the bodies copied byte-for-byte from formatted `schema/` (each with its own `-----` comment block, as 00027 does for `question_category_is_draft` at lines 17-37), in dependency order: helper (011) → `validate_question_category_project` + triggers + REVOKE → `enforce_row_version` + triggers → `CREATE OR REPLACE validate_question_type_change` (trigger itself unchanged, no re-create) → `admin_question_answer_counts` + REVOKE/GRANT. ADDS: the two trigger functions, four triggers, the RPC (and helper). CHANGES: `validate_question_type_change` (MCC arm, OV012). LEAVES: `validate_answer_value`, `bulk_import`, policies, grants, `admin_audit_log`.

### `migrations.manifest.json`

**Analog:** its last entry:
```json
    {
      "file": "00027_question_drafts.sql",
      "sha256": "24ef5aa5a0f711d1bdc5a575049127277b4bc301e8ccc40e169e192ad2f80fce"
    }
```
Append `00028_question_integrity_guards.sql` with its sha256; `yarn assert:migrations-frozen` verifies.

---

### `tests/database/79-question-integrity-guards.test.sql` (new, red first)

**Frame analog:** `78-question-drafts.test.sql` lines 1-20:
```sql
-- 78-question-drafts.test.sql: draft questions and question categories
--
-- <one paragraph: the contract, how red-first is kept from aborting, "Every assertion's description begins with `DRAFT: `.">
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 103-questions.sql (...)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (N);

SELECT
  create_test_data ();
```
Prefix `GUARD: `; ids `eeeeeeee-eeee-eeee-eeee-0000000079NN`; foreign reference `test_id('question_category_b')` (`dddddddd-dddd-dddd-dddd-000000000014`, 00-helpers line 42/109); end `SELECT * FROM finish (); ROLLBACK;`.

**Inline project editor** (78, lines 92-130 then 525-531): one `auth.users` row `cccccccc-cccc-cccc-cccc-0000000079e1` + `grants (user_id, scope, target_type, target_id, role) VALUES (…, 'project', NULL, test_id ('project_a'), 'editor')`; switch with
```sql
SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-0000000078e1',
    '[]'::jsonb
  );
```
Other identities: `set_test_user ('anon')`; `set_test_user ('authenticated', test_user_id ('candidate_a'), test_user_grants ('candidate_a'))`; `reset_role ()` back to owner.

**Stale-version fixture** (68, lines 25-44) — `now()` is constant inside the file:
```sql
CREATE FUNCTION pg_temp.backdate (...) RETURNS timestamptz LANGUAGE plpgsql AS $fn$
DECLARE
  v_version timestamptz;
BEGIN
  IF p_entity_type = 'candidate' THEN
    ALTER TABLE public.candidates DISABLE TRIGGER set_updated_at;
    UPDATE public.candidates SET updated_at = now() - interval '1 hour' WHERE id = p_entity_id RETURNING updated_at INTO v_version;
    ALTER TABLE public.candidates ENABLE TRIGGER set_updated_at;
  ...
```
Adapt to `questions` / `question_categories`. Note: at `00028` the backdating UPDATE itself names `updated_at` with a non-stored value, so it would be refused by `enforce_row_version` — the helper must also `DISABLE TRIGGER enforce_row_version` (or `ALTER TABLE … DISABLE TRIGGER USER` is too broad; disable the two by name, guarded by existence so the red run at `00027` does not raise).

**Tightening refusal shape** (76, Section 6, lines 568-580):
```sql
SELECT
  throws_like (
    $$UPDATE questions SET custom_data = '{"maxSelections": 2}'::jsonb WHERE id = 'eeeeeeee-eeee-eeee-eeee-000000007601' AND type = 'preferenceOrder'$$,
    '%candidate%would be invalid: Ranking answer ranks more choices than the question allows',
    'RANK: lowering maxSelections below a stored ranking''s length is refused'
  );
```
79: `throws_ok (…, 'OV012', NULL, 'GUARD: …')` for the code (message carries ids) and/or `throws_like` for the message; `throws_ok (…, '23514', 'Question category … does not belong …', …)` where the message is constant only if the ids are literal; `throws_ok (…, 'OV007', 'questions: the row has changed since it was read', …)`.

**Red-run safety for the missing RPC** (07, lines 231-263): read privileges through `to_regprocedure('public.admin_question_answer_counts(uuid)')`, call the RPC via dynamic SQL in `lives_ok`/`results_eq` strings or guard with `to_regprocedure(...) IS NOT NULL`, so at `00027` the file reports "Failed N/N" without "Bad plan".

**Service-role `bulk_import`** (51, line 30): `SELECT set_config('role', 'service_role', true);` then `public.bulk_import (jsonb_build_object('questions', …))` inside `throws_ok` / `lives_ok`. Existing refusal text to pin (501 line 51): `'External reference not found: external_id "%" in table "%"'`.

---

### `packages/supabase-types/RPC-NULLABILITY.md` (+ § 5)

**Analog:** § 4 (lines 249-281). Heading form `## 5. \`admin_question_answer_counts\` — 3 columns, 0 overridden, 3 no-change`, a "Declared in … generated `Returns` under …" paragraph, "The decisive body fact" (counts are `count(...)::integer`, never NULL; `q.id` from the PK), then the 7-column table (`# | Column | SQL type | Generated TS | Semantically nullable? | Evidence | Disposition`) with `No change needed` rows. Generate with `node scripts/assert-rpc-return-nullability.mjs --write`, then hand-fill dispositions.

### `packages/supabase-types/src/database.ts`

`yarn db:types` after the reset; commit the diff (new `admin_question_answer_counts` under `Functions`, plus the helper if it lives in `public`). Not hand-edited.

## Shared Patterns

### Refusal codes (SQLSTATE)
**Source:** `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` lines 100-112
```ts
const ADMIN_RPC_CODES = {
  /** The row was written since the caller read it. */
  changed: 'OV007',
  ...
```
**Apply to:** `enforce_row_version` (reuse OV007, same meaning), `validate_question_type_change` (new `OV012`, next free after 242's OV011; 244 takes OV013 if needed), tenancy (standard `check_violation`/23514 — tampering, not a user message). Every refusal the app must tell apart uses `USING ERRCODE`; never a bare `RAISE`.

### Function hardening
**Source:** `104-nominations.sql` lines 99-105 (REVOKE), `60-function-hardening.test.sql` lines 65, 88, 111, 137.
**Apply to:** every new `public` function: `SET search_path = ''`, schema-qualified references. DEFINER trigger functions: REVOKE EXECUTE FROM PUBLIC, anon, authenticated. RPCs callable by API roles: INVOKER (07 § 8c), REVOKE PUBLIC/anon + GRANT authenticated.

### Comment blocks
**Source:** every schema analog above: `-----` banner, `-- name: one-line meaning`, blank `--`, paragraphs stating behaviour, who it binds, why DEFINER/INVOKER; one-line `--` comment above each `CREATE TRIGGER`. Present tense, no history.

### Permission gate in SQL
**Source:** `503-entity-rpcs.sql` line 689: `COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false)`.
**Apply to:** the count RPC with `'project.edit_questions'`; no row, never a raise, when false.

### Stack discipline (process, not code)
`flock -o /tmp/claude-0/openvaa-stack.lock` around `db:reset`, full pgTAP and E2E (Wave B shares the stack); check `supabase_migrations.schema_migrations` is at `00027` before the red run.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| (MCC "newly broken" rule inside `validate_question_type_change`) | trigger logic | batch re-validate | No existing guard compares OLD-fit vs NEW-fit; ranking relies on `validate_answer_value` enforcing bounds at write. Use RESEARCH Pattern 2's effective-bounds formula, transcribed from `packages/data/src/objects/questions/base/multipleChoiceQuestion.ts` (`getEffectiveSelectionBounds`). |
| (`enforce_row_version` as a table trigger) | trigger | event-driven | Every existing version guard is inside an RPC (`admin_update_entity`, `upsert_answers`); no trigger-based guard exists. Shape from RESEARCH Pattern 3; wording/code from `507` lines 250-253. |

## Metadata

**Analog search scope:** `apps/supabase/supabase/schema/` (010, 011, 103, 104, 105, 501, 503, 505, 507), `migrations/00027*`, `migrations.manifest.json`, `tests/database/` (00, 07, 51, 60, 68, 76, 78), `packages/supabase-types/RPC-NULLABILITY.md`, `supabaseAdminWriter.ts`
**Files scanned:** 19
**Pattern extraction date:** 2026-12-13
