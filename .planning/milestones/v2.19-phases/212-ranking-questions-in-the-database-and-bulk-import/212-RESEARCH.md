# Phase 212: Ranking Questions in the Database and Bulk Import - Research

**Researched:** 2026-12-09
**Domain:** PostgreSQL 17 enum, PL/pgSQL validation triggers and pgTAP on the local Supabase stack; the TypeScript fallout in `packages/supabase-types`, `@openvaa/dev-seed`, `@openvaa/app-shared` and the frontend Supabase data provider
**Confidence:** HIGH (both open technical checks were settled by reading the pinned CLI's source and by running probes against PostgreSQL 17.12. The code shapes were read this session.)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Factual baseline
- **D-01:** The discussion document's §0 facts 7–11 are this phase's baseline: no question-settings validation exists in the database today (DB-01 builds it); `bulk_import` is type-agnostic and `StoredAnswersSchema` already accepts a ranking, so DB-03's import and schema parts are proofs, not code changes; the type-change trigger refuses a choices edit that invalidates stored answers but fires on type/choices only; `yarn db:types` breaks two exhaustive switches in dev-seed; no phase owned the provider lift of bounds (now this phase's, D-08).

#### Storage and effective bounds (B1, B2)
- **D-02:** A ranking question's bounds are stored as `custom_data.min` and `custom_data.max` (the number precedent). No new column; `questions.settings` is not used.
- **D-03:** Effective bounds, identical to Phase 211's class: neither set → exactly n; otherwise `[min ?? 1, max ?? n]`. If Phase 211's executed class differs, the class wins and the database follows it.

#### Settings validation (B3)
- **D-04:** `validate_question_choices` (or a sibling it calls) gains `preferenceOrder`: at least 2 choices, each an object with an `id`, ids unique; each bound absent, null, or an integer with 1 ≤ min ≤ max ≤ n. Every refusal has a pgTAP test seen failing first. (The database is deliberately stricter than the data class, which clamps bounds above n.)

#### Answer validation (B4, B5)
- **D-05:** `validate_answer_value` is dropped and re-created with a 4th parameter, the question's `custom_data` (DEFAULT NULL); `validate_answers_jsonb` and the type-change trigger both pass it. For `preferenceOrder` it refuses: a non-array; `[]`; any item that is not a string or number; a duplicate id; an id not among the question's choices; a count outside the effective bounds. Each refusal is paired with an accepted case in pgTAP. Clearing an answer is a null/absent value, which the existing write path already treats as unanswered.

#### Question edits (B6)
- **D-06:** The type-change trigger also fires when `custom_data`'s bounds change, and refuses any question edit (choices or bounds) that would leave a stored ranking invalid — the existing invariant for every choice type. Phase 211's read-side drop of unknown ids stays as a safety net.

#### Dev-seed (B7)
- **D-07:** `packages/dev-seed/src/emitters/answers.ts` emits a random valid ranking within the effective bounds; `emitters/latent/project.ts` falls back to it as it does for text; `generators/QuestionsGenerator.ts` gives the type choices; unit tests cover them. No template changes.

#### Provider lift (B8)
- **D-08:** `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` lifts `custom_data.min/max` onto ranking question data exactly as it does for number rows, with a unit test; `packages/app-shared/src/data/customData.type.ts` documents `min`/`max` as applying to ranking questions too; the commented `preferenceOrder` stubs in `packages/app-shared/src/data/extendedData.type.ts` are uncommented or removed to match the shape actually used.

#### Tests and proof (B9)
- **D-09:** One new pgTAP file, `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql`, holding every settings refusal, every answer refusal paired with an accepted case, D-06's edit refusals, and a `bulk_import` of a ranking question (service role) followed by a valid answer write. Each assertion is red before migration `00026` and green after. A unit test in `app-shared` pins that `StoredAnswersSchema` accepts a ranking.

#### Plan split (B10)
- **D-10:** Two plans. 212-01: the `schema/` edits (`000-enums.sql` with the label last, `103-questions.sql`, `011-validation-functions.sql`, `105-answers.sql`), migration `00026_*` with its manifest line, and the pgTAP file written red first (DB-01, DB-02). 212-02: `yarn db:types`, the dev-seed cases, the provider lift, the app-shared stubs and test, the database-skill listings (enum count 9 → 10, pgTAP census), and the phase's closing full run (DB-03).

### Claude's Discretion
- Function and helper names inside the SQL, the migration's descriptive suffix, and the pgTAP plan count.

### Deferred Ideas (OUT OF SCOPE)
- Ranking questions in the default and E2E base templates → Phase 216
- An Admin App question editor → out of scope (no question editor exists)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DB-01 | The database accepts `preferenceOrder` as a question type, with its choices and min/max validated in the question's settings | § Technical check 1 (one migration is safe; the probe shows why). § Technical check 2 (the label goes last; the pg_dump probe). § Current shapes: `validate_question_choices`. § Pattern 2 (the settings rule in SQL). § Validation Architecture: the DB-01 rows |
| DB-02 | The answer validation accepts a valid ranking and refuses duplicates, unknown ids and counts outside the bounds; each refusal has a pgTAP test | § Current shapes: `validate_answer_value` and both callers. § DROP-and-recreate blast radius. § Pattern 3 (the answer rule) and Pattern 4 (the edit guard). § Pitfalls 3–6. § Validation Architecture: the DB-02 rows |
| DB-03 | The stored-answer schema in `app-shared` and the generated database types know the type; bulk import accepts ranking questions | § `bulk_import` path (no code change; how the test drives it). § Generated types fallout. § Dev-seed. § Provider lift. § Conflict C-1 (when `yarn db:types` is committed) |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

These carry the same authority as the locked decisions.

- **E2E Hard Rule.** A failing or "did not run" E2E test is a cardinal failure, and there is no "known-flaky" exemption. Within a phase the plans make **targeted** runs, one `tests/scripts/e2e-run.sh … --project <p>` run per project, because the wrapper keeps only its last `--project`. Each new or rewritten test is red first, then green, and each plan ends with a green targeted run after its last code commit. The **phase's final plan** makes one complete full-suite run, judged against the last full run with the summed deltas. A run that exits 8 and writes `VOID-host-suspend.txt` is void: it counts neither way, and the run is repeated under a new `--run-dir`.
- **After a schema change:** `yarn db:types` regenerates `packages/supabase-types/`, and `yarn db:lint:sql` lints the applied database (it needs the stack up).
- **A schema change** is the `schema/` edit, plus a new appended migration, plus its line in the manifest (`apps/supabase/README.md`).
- **Comment Hygiene** (`apps/`, `packages/`, `tests/`): no historical narrative; no planning references except a bare `see phase N`; nothing addressed to the reviewer; comments only where the code cannot explain itself. This applies to SQL comments and to the migration header too.
- **TypeScript strictly**: no `any`. **Missing values**: use `MISSING_VALUE` in matching contexts and `undefined` or empty literals elsewhere.
- **Code Review Checklist** (`.agents/code-review-checklist.md`):
  - every commit with migrations or other DB changes carries a `[db]` tag;
  - pgTAP files use `BEGIN`/`ROLLBACK` and `create_test_data()`;
  - `throws_ok()` is used for expected errors;
  - tests do not pin counts that grow with the codebase;
  - the PR has no fix-of-itself commits.
- **Never** commit `.env` or secrets.
- Memory rules that apply here (standing):
  - the stack is always free, so don't ask before using it;
  - targeted E2E per plan and the full run at the phase end;
  - CI evidence runs only at the phase end;
  - never read a gate's status through a pipe;
  - background long gates and poll them (the executor watchdog);
  - ignore the "CONTEXT WARNING NN%" hook line.

## Summary

The phase's database half is four PL/pgSQL edits and one enum label. All of them can safely share **one** migration, `00026`. The pinned Supabase CLI (`supabase` 3.3.0, TypeScript) applies each migration file as **one implicit transaction**: a single extended-protocol pipeline that ends in one `Sync`. PostgreSQL 17 refuses to *use* a label that was added in the same transaction. A probe on this machine's PostgreSQL 17.12 found three kinds of use: a SQL-language body that casts the label, a CHECK that names it, and a runtime cast. But it **accepts** a PL/pgSQL body that names the label, because PL/pgSQL defers parse analysis until the function first runs. Every object this phase changes is PL/pgSQL, and nothing in the migration calls them. So `ALTER TYPE … ADD VALUE 'preferenceOrder'` followed by the four function re-creations works in one file. This also satisfies roadmap criterion 4, "one appended migration".

The schema-equivalence check builds side S from `schema/` joined into one file, so there the label is declared inside `CREATE TYPE`. Side M builds from the migrations, where `ADD VALUE` appends it. A second probe dumped both forms with `pg_dump -s` and got **byte-identical** output when the label is declared last. Appending it last in `000-enums.sql` is therefore correct. The equivalence check also compares function bodies verbatim, comments inside `$$` included. So the migration must copy each re-created body from `schema/` byte for byte.

The TypeScript half is small:
- the regenerated types (an enum member, and a fourth optional `Args` key on `validate_answer_value`);
- the two exhaustive `never` switches in dev-seed, which break the moment the types regenerate;
- a one-condition widening of the provider's number-only bounds lift;
- doc and type stubs in `app-shared`.

`bulk_import` needs no change. Two things in CONTEXT pull against project rules and need the planner's attention. First, D-10 puts `yarn db:types` and the database-skill listings in a different plan from the schema change. `apps/supabase/README.md` and the skill's same-commit rule say otherwise (Conflict C-1). Second, `buildMinimal`'s seeded answers have a fourth per-type site that CONTEXT does not name (Conflict C-3).

**Primary recommendation:** One migration, `00026_preference_order_questions.sql`, in this order:
1. `ALTER TYPE public.question_type ADD VALUE 'preferenceOrder';`
2. `DROP FUNCTION public.validate_answer_value (jsonb, public.question_type, jsonb);`
3. re-create the four PL/pgSQL functions, copied verbatim from `schema/`.

The migration contains no SQL-language function, no CHECK and no DEFAULT that names the label, and no `BEGIN`/`COMMIT`. Write every pgTAP refusal as `throws_ok`/`throws_like` **with its exact message**, so that the file is genuinely red before the migration.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| `preferenceOrder` as a question type | Database / Storage (`question_type` enum) | API (generated types) | The enum is the source of truth. `yarn db:types` projects it into TypeScript |
| Question settings validation (choices, bounds) | Database (BEFORE INSERT/UPDATE trigger `validate_question_choices`) | — | It must bind every writer: `bulk_import`, admin jobs through `merge_question_custom_data`, and direct SQL |
| Ranking answer validation | Database (`validate_answer_value`, called by `validate_answers_jsonb`) | Data model (Phase 211 `isAnswered` / `_ensureValue`) | The DB is the authority on stored data. The class is the read-side and UX rule. The DB is deliberately stricter (D-04) |
| Keeping stored rankings valid under question edits | Database (`validate_question_type_change`) | — | A question edit must not strand stored answers (D-06) |
| Import of ranking questions | API (`bulk_import`, SECURITY INVOKER RPC) | Database triggers | Type-agnostic. The triggers do the validating |
| Bounds reaching the data object | Frontend server/client (Supabase data provider `getQuestionData`) | `app-shared` (`CustomData` docs) | The provider is the only mapping from row to `AnyQuestionVariantData` |
| Seeded ranking answers | Tooling (`@openvaa/dev-seed` emitters) | — | Not a runtime tier. It must emit what the DB accepts |

## Standard Stack

No new dependency is installed. The phase uses the tools already pinned in the repository.

### Core
| Tool | Version | Purpose | Provenance |
|------|---------|---------|------------|
| PostgreSQL (local Supabase) | 17.12 | enum, PL/pgSQL triggers | [VERIFIED: `select version()` on `supabase_db_openvaa-local` → `PostgreSQL 17.12 on aarch64-unknown-linux-gnu`; `apps/supabase/supabase/config.toml:48` `major_version = 17`] |
| Supabase CLI (`supabase` npm) | 3.3.0 | `db reset`, `test db`, `db lint`, `gen types`, `db push` | [VERIFIED: `node_modules/.bin/supabase --version` → `3.3.0`; `.yarnrc.yml:47` `supabase: ^3.3.0`] |
| pgTAP | 1.3.3 | DB tests | [VERIFIED: `pg_available_extensions` → `pgtap|1.3.3`] |
| plpgsql_check | 2.8 | `yarn db:lint:sql` first half | [VERIFIED: `pg_extension` → `plpgsql_check|2.8`] |
| vitest | catalog `^5.1.1` | unit tests (app-shared, dev-seed, frontend) | [VERIFIED: `.yarnrc.yml:14`] |
| @faker-js/faker | 10.6.0 | dev-seed RNG | [VERIFIED: `node_modules/@faker-js/faker/package.json`] |

### Supporting
| Helper | Where | Use |
|--------|-------|-----|
| `public.is_valid_choice_id(jsonb, jsonb)` | `schema/011-validation-functions.sql:61-80` | The membership test for each ranked id. It returns TRUE when choices are NULL or carry no ids |
| `faker.helpers.arrayElements(array, { min, max })` | faker 10.6.0 | One call returns a random subset **in random order**, which is a ready-made ranking [VERIFIED: faker `.d.ts` doc: "Returns a subset with random elements of the given array in random order." … `faker.helpers.arrayElements([1, 2, 3, 4, 5], { min: 2, max: 4 }) // [3, 5, 1]`] |
| pgTAP `throws_ok` / `throws_like` / `lives_ok` / `is` / `enum_has_labels` | pgTAP 1.3.3 | `throws_like` is already used in `02-`, `08-`, `09-`, `14-` and `19-*.test.sql` [VERIFIED: grep] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| One migration `00026` | Two migrations (`00026` adds the label only; `00027` holds the functions) | It works too, because each file commits separately. But it breaks roadmap criterion 4 ("one appended migration") and B10's rejection of a two-migration split. It is needed only if something in the migration must *use* the label at creation time, and nothing does |
| One migration | A `-- pg-delta: transaction=false` first line, or authored `COMMIT;` | The CLI supports both (it runs the statements sequentially), but they lose atomicity: a failure half-way leaves a half-migrated DB with no history row. Not needed |

**Installation:** none.

## Package Legitimacy Audit

This phase installs no external package, so no `package-legitimacy check` was run.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| *(none installed)* | — | — | — | — | — | — |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Technical Check 1: Can `ADD VALUE` and the functions share migration `00026`?

**Answer: yes. Every object `00026` creates is PL/pgSQL, and nothing in the file uses the label at creation time or at run time.**

### The CLI applies one migration file as one implicit transaction
[VERIFIED: supabase/cli source at tag `v3.3.0`, the version pinned here]

- `apps/cli/src/command-internal/migration-apply.ts:367-370` (doc comment of `execMigrationBatch`):
  > "Statements batch inside an implicit transaction, except pipeline-incompatible ones ({@link isPipelineIncompatible}), which flush the batch, run standalone, then resume it. The history insert is part of the final batch, so it's recorded only once every statement succeeds."
- The pipeline-incompatible list (`migration-apply.ts:43-73`) is `CREATE/DROP INDEX CONCURRENTLY`, `REINDEX … CONCURRENTLY`, `VACUUM`, `ALTER SYSTEM` and `CLUSTER`. **`ALTER TYPE … ADD VALUE` is not on it**, so it stays inside the batch's transaction.
- `apps/cli/src/command-internal/db-connection.sql-pg.layer.ts:283-290` (`PgBatchQuery.submit`): every statement is a `parse`/`bind`/`describe`/`execute` and is followed by **one** `connection.sync()`. That is a single extended-protocol pipeline, and PostgreSQL treats it as one implicit transaction.
- `migration-apply.ts:483`: "A file with authored transaction boundaries owns those semantics; execute statements exactly as written". A file containing `BEGIN`/`COMMIT` is run statement by statement instead.
- `migrate-and-seed.ts` (`db reset`/`db start`) calls `applyMigrationFile` → `execMigrationBatch` for each file. Hosted deploys go through `supabase db push` (`infra/scripts/push-migrations.sh:360`) with the same CLI. Both paths therefore apply `00026` as one transaction.

### PostgreSQL's rule, and what counts as a "use"
- [CITED: postgresql.org/docs/17/sql-altertype.html, Notes] "If `ALTER TYPE ... ADD VALUE` (the form that adds a new value to an enum type) is executed inside a transaction block, the new value cannot be used until after the transaction has been committed."
- [VERIFIED: probe this session, throwaway database `probe_enum_212` on the local PostgreSQL 17.12 and dropped afterwards; `psql -c` with several statements is one implicit transaction, the same semantics as the CLI's pipeline]. Pasted output:

```
--- probe 1: ADD VALUE + plpgsql body naming the label, one implicit transaction
ALTER TYPE
CREATE FUNCTION
text,number,preferenceOrder          <- label appended last
t                                    <- f1('preferenceOrder') in a LATER transaction works
--- probe 2: ADD VALUE + SQL-language body casting the label, one implicit transaction
ALTER TYPE
ERROR:  unsafe use of new value "p2" of enum type qt
HINT:  New enum values must be committed before they can be used.
--- probe 3: ADD VALUE + runtime use of the label in the same implicit transaction
ERROR:  unsafe use of new value "p3" of enum type qt
--- probe 4: ADD VALUE + CHECK naming the label, same transaction
ERROR:  unsafe use of new value "p4" of enum type qt
--- probe 5: plpgsql CASE with no matching WHEN and no ELSE
ERROR:  case not found
HINT:  CASE statement is missing ELSE part.
```

(In probes 2–4 the `ALTER TYPE` itself rolled back with the failed transaction. Probe 1's function body used both `IF p NOT IN ('preferenceOrder')` and `CASE p WHEN 'preferenceOrder'`, which are exactly the forms `validate_question_choices` and `validate_answer_value` use.)

### Rules for writing `00026`
1. `ALTER TYPE public.question_type ADD VALUE 'preferenceOrder';` comes first, with no `BEFORE`/`AFTER`, so the label is appended last (Technical check 2).
2. Every re-created function is `LANGUAGE plpgsql`. **No** `LANGUAGE sql` function, **no** CHECK constraint, **no** column DEFAULT, **no** `DO` block and **no** `SELECT`/`UPDATE` may name `'preferenceOrder'` in this file.
3. Use no `BEGIN`/`COMMIT` and no `-- pg-delta: transaction=false`, so the file stays atomic.
4. The migration calls none of the functions it creates, so the label is never resolved inside the transaction.

### What the project's conventions allow if a split were ever needed
`apps/supabase/README.md:16,26-36`: a schema change is "one commit with three parts". Each change is "one appended migration per schema change". `yarn assert:migrations-frozen` fails only on gaps, repeats and edited bytes, so two numbered files in one commit would pass the gate. **No split is needed**, though, and roadmap criterion 4 asks for one migration.

## Technical Check 2: Is the label last in `000-enums.sql` equivalent to `ADD VALUE`?

**Answer: yes, it is byte-identical in `pg_dump -s`.**

- [VERIFIED: probe this session] Two throwaway databases. A: `CREATE TYPE qt AS ENUM('text','multipleChoiceCategorical','preferenceOrder')`. B: the same type without the last label, then `ALTER TYPE qt ADD VALUE 'preferenceOrder'`. `pg_dump -s` of both, comments stripped, `diff` → `IDENTICAL`. Dump A:
  ```
  CREATE TYPE public.qt AS ENUM (
      'text',
      'multipleChoiceCategorical',
      'preferenceOrder'
  );
  ```
- [CITED: postgresql.org/docs/17/sql-altertype.html] "Otherwise, the new item is added at the end of the list of values."
- The equivalence script builds side S as "one migration file that is every .sql file of the schema directory joined in filename order", and compares "a schema-only pg_dump of the whole database" [VERIFIED: `apps/supabase/scripts/check-schema-equivalence.sh` header]. The same header names the trap that matters more here: "A function re-created by a migration must have the same body text as in schema/, comments inside the body included."

Current enum, verbatim [VERIFIED: `apps/supabase/supabase/schema/000-enums.sql:13-23`]:
```sql
CREATE TYPE public.question_type AS ENUM(
  'text',
  'number',
  'boolean',
  'image',
  'date',
  'multipleText',
  'singleChoiceOrdinal',
  'singleChoiceCategorical',
  'multipleChoiceCategorical'
);
```
The live database agrees [VERIFIED: `pg_enum` on the local DB → `text,number,boolean,image,date,multipleText,singleChoiceOrdinal,singleChoiceCategorical,multipleChoiceCategorical`; `max(version)` of `supabase_migrations.schema_migrations` → `00025`]. `'preferenceOrder'` goes after `'multipleChoiceCategorical'`. The label spelling is the data package's [VERIFIED: `packages/data/src/objects/questions/base/questionTypes.ts:36` `// PreferenceOrder: 'preferenceOrder', // TODO: Implement`]. The file's header comment (lines 1-12) needs no change.

## Current Shapes (read this session)

### `validate_answer_value` — `schema/011-validation-functions.sql:162-241`
[VERIFIED: read] Signature and preamble:
```sql
CREATE OR REPLACE FUNCTION public.validate_answer_value (
  p_answer_val JSONB,
  p_q_type public.question_type,
  p_valid_choices JSONB DEFAULT NULL
) RETURNS VOID LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  p_answer_value JSONB;
  p_answer_info JSONB;
  p_item JSONB;
BEGIN
  p_answer_value := p_answer_val -> 'value';

  IF p_answer_value IS NULL OR p_answer_value = 'null'::jsonb THEN
    RETURN;
  END IF;
```
The multiple-choice branch, which is the starting point for the ranking branch (lines 213-225):
```sql
    WHEN 'multipleChoiceCategorical' THEN
      IF jsonb_typeof(p_answer_value) != 'array' THEN
        RAISE EXCEPTION 'Answer for multiple choice question must be an array';
      END IF;
      -- Validate each item is a valid choice ID
      IF p_valid_choices IS NOT NULL THEN
        FOR p_item IN SELECT * FROM jsonb_array_elements(p_answer_value)
        LOOP
          IF NOT public.is_valid_choice_id(p_item, p_valid_choices) THEN
            RAISE EXCEPTION 'Answer choice ID % not in valid choices', p_item;
          END IF;
        END LOOP;
      END IF;
```
The `CASE p_q_type` (line 188) has **no ELSE**. Probe 5 shows that a type with no `WHEN` raises `case not found`. So if the label ever existed without the function's new branch, every non-null ranking answer would fail with that error, not with a real message.

Its catalogue state [VERIFIED: `pg_proc` on the local DB]: `proacl = {=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}`, `prosecdef = f`, `proconfig = {"search_path=\"\""}`, `provolatile = v`. The signature on the live DB is `p_answer_val jsonb, p_q_type question_type, p_valid_choices jsonb`. `search_path` was pinned by `migrations/00007_advisor_fixes.sql:96-98`:
```sql
ALTER FUNCTION public.validate_answer_value (jsonb, public.question_type, jsonb)
SET
  search_path = '';
```

### `validate_question_choices` — `schema/103-questions.sql:111-156`
[VERIFIED: read] The type gate and the trigger:
```sql
  IF NEW.type NOT IN ('singleChoiceOrdinal', 'singleChoiceCategorical', 'multipleChoiceCategorical') THEN
    RETURN NEW;
  END IF;
...
CREATE TRIGGER validate_question_choices_before_insert_or_update
BEFORE INSERT OR UPDATE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.validate_question_choices ();
```
The current messages are `'Choice-type question must have a choices array (type: %)'`, `'Question choices must be a JSON array, got %'`, `'Choice-type question must have at least 2 choices, got %'`, `'Each choice must be a JSON object'` and `'Each choice must have an "id" property'`. The function does **not** check id uniqueness, and it does not read `custom_data`. Its catalogue state matches `validate_answer_value`'s (default ACL, `search_path=""`, volatile). The trigger has no `OF` column list, so it fires on **every** update of a question.

### `validate_answers_jsonb` — `schema/105-answers.sql:19-77`
[VERIFIED: read] The only lookup, and the call (lines 50-64):
```sql
    SELECT q.type, q.choices
    INTO p_question_record
    FROM public.questions q
    WHERE q.id = p_question_id::uuid
      AND q.project_id = NEW.project_id;
...
    PERFORM public.validate_answer_value(
      p_answer_value,
      p_question_record.type,
      p_question_record.choices
    );
```
It is registered as `validate_answers_before_insert_or_update` on `public.candidates` and `public.organizations`, `BEFORE INSERT OR UPDATE`. On UPDATE it validates only the keys that are new or changed.

### `validate_question_type_change` — `schema/105-answers.sql:107-159`
[VERIFIED: read] The early return (lines 114-118) and both calls (lines 131, 146):
```sql
  IF OLD.type IS NOT DISTINCT FROM NEW.type
     AND OLD.choices IS NOT DISTINCT FROM NEW.choices THEN
    RETURN NEW;
  END IF;
...
      PERFORM public.validate_answer_value(p_entity_record.answer_value, NEW.type, p_valid_choices);
...
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Cannot change question % type/choices: existing answer for candidate % would be invalid: %',
        NEW.id, p_entity_record.id, SQLERRM;
```
The trigger is `validate_question_type_change_trigger BEFORE UPDATE ON public.questions FOR EACH ROW` (no column list). On `questions`, both BEFORE UPDATE triggers fire in name order: `validate_question_choices_before_insert_or_update` sorts before `validate_question_type_change_trigger`. So the settings are checked before the stored answers are re-validated against them [ASSUMED from PostgreSQL's documented alphabetical firing order of same-event triggers. Not re-probed].

### Every caller of `validate_answer_value`
[VERIFIED: `grep -rn validate_answer_value` over `*.sql`, `*.ts`, `*.mjs`, `*.md` and `*.json`, excluding `node_modules` and `.planning`]

| Caller | Kind | Effect of DROP + re-create |
|--------|------|----------------------------|
| `schema/105-answers.sql:60` (`validate_answers_jsonb`) | PL/pgSQL `PERFORM` | It resolves at run time, so the DROP does not fail on it. It must be edited to pass the 4th argument (D-05) |
| `schema/105-answers.sql:131,146` (`validate_question_type_change`) | PL/pgSQL `PERFORM` | Same as above |
| `migrations/00001_initial_schema.sql:303,1624,1691,1706` and `00007_advisor_fixes.sql:96` | frozen history | Never edited. They are already applied before `00026` runs |
| `packages/supabase-types/src/database.ts:1768-1771` | generated `Functions` entry | Regenerated by `yarn db:types`. No TypeScript code calls the RPC (grep) |
| `tests/database/08-triggers.test.sql` | exercises it through the triggers | Section 1 to Section 3 messages must stay unchanged. Keep every existing message string |
| `packages/app-shared/src/data/schemas/storedAnswers.schema.ts:26-56` and its test | comments citing line numbers `:165-169`, `:171-177`, `:197-216`, `:217-227` | These line citations are **already stale** (the function now starts at :162). Re-pointing them is optional, and if done should use content anchors |
| `packages/dev-seed/src/templates/_helpers/buildMinimal.ts:149,161` | comments | None |
| `.claude/skills/database/schema-reference.md:482` | listing `validate_answer_value(jsonb, question_type, jsonb)` | Must become the 4-argument signature |

### DROP-and-recreate blast radius
- **Dependent objects:** none. No view, trigger, default, index or constraint references `validate_answer_value`; PL/pgSQL callers are not tracked in `pg_depend`. A plain `DROP FUNCTION public.validate_answer_value (jsonb, public.question_type, jsonb);` succeeds without `CASCADE` [ASSUMED from PostgreSQL semantics. Consistent with the grep: the only callers are PL/pgSQL bodies]. The precedent is `migrations/00015_entity_version_guard.sql:11` `DROP FUNCTION public.upsert_answers (public.entity_type, uuid, jsonb, boolean);`, followed by a re-create with the new signature.
- **ACL:** the function was never revoked or granted explicitly (grep over `schema/` and `migrations/`), so a re-create as `postgres` gets the same default ACL on both sides of the equivalence check. **Do not add a GRANT or REVOKE** in one place and not the other.
- **`search_path`:** the new function must carry `SET search_path = ''`. `tests/database/60-function-hardening.test.sql` asserts that every `public` function pins its search path ("a new function that misses either fails here and names itself").
- **Volatility:** keep the default (VOLATILE), as the current body has it. Adding `IMMUTABLE`/`STABLE` would also change the dump.
- **Triggers:** none needs re-creating. `CREATE OR REPLACE` of the three trigger functions keeps their OIDs, and the trigger definitions in `schema/` are unchanged.
- **Generated types:** `validate_answer_value.Args` gains `p_custom_data?: Json` (the name is your choice), and `Enums.question_type` and `Constants.public.Enums.question_type` gain `'preferenceOrder'`.
- **`db:lint:sql`:** plpgsql_check runs with its default `extra_warnings`, and the script has `--fail-on warning`. An unused variable, an unused parameter or an implicit numeric↔integer assignment in the new bodies fails the lint. Declare only what is used, and cast explicitly [ASSUMED: plpgsql_check's default options. The CLI's lint call is `plpgsql_check_function(p.oid, format:='json')` with no options, VERIFIED at `apps/cli/src/commands/db/lint/lint.lint-sql.ts:20-21` @v3.3.0].

## Architecture Patterns

### System Architecture Diagram

```
 writers                                   database (public)
 ───────                                   ─────────────────
 bulk_import(questions) ──INSERT/UPSERT──▶ questions
 merge_question_custom_data ──UPDATE────▶   │ BEFORE INSERT/UPDATE: validate_question_choices
 direct SQL / admin ─────────────────────▶   │   └─ preferenceOrder: ≥2 object choices with unique ids,
                                            │      bounds absent|null|integer, 1 ≤ min ≤ max ≤ n  ──refuse──▶ error
                                            │ BEFORE UPDATE: validate_question_type_change
                                            │   └─ type, choices or custom_data.min/max changed?
                                            │        └─ for every stored answer of this question
                                            │             validate_answer_value(ans, NEW.type, NEW.choices, NEW.custom_data)
                                            │                               ──refuse──▶ "Cannot change question … would be invalid"
 upsert_answers (contestant) ──UPDATE───▶ candidates / organizations .answers (jsonb)
 bulk_import(candidates)     ──UPSERT───▶   │ BEFORE INSERT/UPDATE: validate_answers_jsonb
 dev-seed importAnswers      ──UPDATE───▶   │   └─ per new/changed key: SELECT type, choices, custom_data FROM questions
                                            │        └─ validate_answer_value(ans, type, choices, custom_data)
                                            │             preferenceOrder: array, non-empty, scalar items,
                                            │             known ids, no duplicates, count in effective bounds ──refuse──▶ error
                                            ▼
 get_questions RPC ─▶ supabaseDataProvider.getQuestionData ─▶ { type:'preferenceOrder', choices, customData, min?, max? }
                                                               └─ lifted from custom_data when numeric (D-08)
                                                                  ─▶ @openvaa/data PreferenceOrderQuestion (Phase 211)
```

### Recommended file set
```
apps/supabase/supabase/
├── schema/000-enums.sql                 # + 'preferenceOrder' last
├── schema/011-validation-functions.sql  # validate_answer_value: 4th param + ranking branch; header list line 8
├── schema/103-questions.sql             # validate_question_choices: ranking settings; custom_data column comment (line 65)
├── schema/105-answers.sql               # validate_answers_jsonb passes custom_data; type-change guard watches bounds
├── migrations/00026_preference_order_questions.sql   # suffix is your choice
├── migrations.manifest.json             # + {"file": "00026_…sql", "sha256": "<shasum -a 256>"}
└── tests/database/76-preference-order-questions.test.sql
packages/supabase-types/src/database.ts  # yarn db:types (see Conflict C-1 for which commit)
packages/dev-seed/src/emitters/answers.ts, emitters/latent/project.ts, generators/QuestionsGenerator.ts (+ tests)
packages/app-shared/src/data/customData.type.ts, extendedData.type.ts, schemas/storedAnswers.schema.test.ts
apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts (+ .test.ts)
.claude/skills/database/SKILL.md, schema-reference.md        # listings (see Conflict C-1)
```

### Pattern 1: The migration's shape
A migration opens with `WHAT IT ADDS.` / `WHAT IT CHANGES.` / `WHAT IT LEAVES.` paragraphs [VERIFIED: `apps/supabase/README.md:32-34`; example `migrations/00015_entity_version_guard.sql:1-9`]. A function that changes signature is dropped and then created, "so no overload is left" (00015). Skeleton (the names `p_custom_data` and the suffix are your choice; the other identifiers are quoted above):
```sql
--------------------------------------------------------------------------------
-- Ranking (preferenceOrder) questions and their answers
--
-- WHAT IT ADDS. The question_type label 'preferenceOrder', appended last. …
--
-- WHAT IT CHANGES. public.validate_answer_value takes a fourth argument, the question's custom_data (DEFAULT NULL), … Because its signature changes, the three-argument function is dropped and the four-argument one created, so no overload is left; it keeps its search_path and its default privileges. public.validate_question_choices … public.validate_answers_jsonb … public.validate_question_type_change …
--
-- WHAT IT LEAVES. Every table, trigger, policy and grant, and every other function.
--------------------------------------------------------------------------------
ALTER TYPE public.question_type ADD VALUE 'preferenceOrder';

DROP FUNCTION public.validate_answer_value (jsonb, public.question_type, jsonb);

-- then each function's header comment and CREATE OR REPLACE body, copied byte for byte from schema/
```

### Pattern 2: Settings rule (`validate_question_choices`, D-04)
Add `'preferenceOrder'` to the type gate. Inside the function, guarded by `IF NEW.type = 'preferenceOrder'`, after the existing per-choice loop:
- **Unique ids:** compare `count(DISTINCT c ->> 'id')` with `p_choice_count`. Compare **as text** (`->>`), so that `1` and `"1"` collide. They would otherwise be distinct jsonb values but the same `Id` string in the data model.
- **Each bound:** take `v := NEW.custom_data -> 'min'` (and `'max'`). Absent and JSON `null` both pass. Otherwise require `jsonb_typeof(v) = 'number'` and an integral value: `(v #>> '{}')::numeric = trunc((v #>> '{}')::numeric)`. Compare as `numeric`, not `::integer`, so a huge number refuses instead of overflowing.
- **Range:** `1 ≤ min ≤ n`, `1 ≤ max ≤ n`, and `min ≤ max` when both are set (n = `p_choice_count`). This implements D-04's "1 ≤ min ≤ max ≤ n" for every partial combination.
- `custom_data` that is not an object (an array or a scalar) yields NULL from `->`, so the bounds count as absent. This is acceptable, because D-04 names only the bounds.
- Give every refusal its own **constant** message without `%` interpolation, so `throws_ok` can match it exactly.

### Pattern 3: Answer rule (`validate_answer_value`, D-05)
Add the 4th parameter and a `WHEN 'preferenceOrder' THEN` branch. Recommended order, each step with its own message:
1. `jsonb_typeof(value) != 'array'` → refuse.
2. `jsonb_array_length(value) = 0` → refuse. Check this explicitly (do not rely on the bounds), so `[]` is refused even when choices are NULL.
3. Each item: `jsonb_typeof(item) NOT IN ('string','number')` → refuse; then `NOT public.is_valid_choice_id(item, p_valid_choices)` → refuse.
4. Duplicates: `(SELECT count(DISTINCT e) FROM jsonb_array_elements(value) e) != count`. Here jsonb equality is enough, because step 3 already forced each id to exactly match a choice's id.
5. Bounds, only when `jsonb_typeof(p_valid_choices) = 'array'` (n is unknown otherwise; this mirrors the multiple-choice branch's `IF p_valid_choices IS NOT NULL`). n = `jsonb_array_length(p_valid_choices)`. If neither bound is set (absent or null), then lo = hi = n; otherwise lo = `COALESCE(min, 1)` and hi = `LEAST(COALESCE(max, n), n)`. Refuse when the count is `< lo` or `> hi`. The `LEAST` keeps parity with Phase 211's clamp, though D-04 means the database never stores max > n.

The existing early return for a NULL or JSON-null value, and the `info` check, stay where they are. A cleared answer (`{"value": null}`) is therefore accepted (D-05).

### Pattern 4: Edit guard (`validate_question_type_change`, D-06)
Widen the early return so that the bounds count as a change too:
```sql
IF OLD.type IS NOT DISTINCT FROM NEW.type
   AND OLD.choices IS NOT DISTINCT FROM NEW.choices
   AND (OLD.custom_data -> 'min') IS NOT DISTINCT FROM (NEW.custom_data -> 'min')
   AND (OLD.custom_data -> 'max') IS NOT DISTINCT FROM (NEW.custom_data -> 'max') THEN
  RETURN NEW;
END IF;
```
Both calls then pass `NEW.custom_data`. **Compare `min`/`max` only, never the whole `custom_data`.** `merge_question_custom_data` (`schema/504-admin-rpcs.sql:10`) is how both admin job features write other `custom_data` keys. A whole-object comparison would make every admin job write re-validate every stored answer of that question. You may also restrict the bounds clause to `NEW.type = 'preferenceOrder'` to avoid re-scanning number questions when their `min`/`max` change; the outcome is the same, since the number branch does not check range. Rewording the message's "type/choices" is optional: no test pins it (grep `Cannot change question` over the tests and source → no hits).

### Anti-Patterns to Avoid
- **`CREATE OR REPLACE FUNCTION validate_answer_value(… 4 args)` without the DROP.** That creates an overload beside the 3-argument function. The 3-argument call in an un-updated caller would then still hit the old body, and the equivalence check fails.
- **A `LANGUAGE sql` helper** that names `'preferenceOrder'` (for example an effective-bounds helper). Inside `00026` it fails with `unsafe use of new value` (probe 2). Keep the helpers PL/pgSQL, or keep them type-agnostic.
- **Copying the bounds logic into a CHECK constraint on `questions`.** That also fails in `00026` (probe 4), and it splits the rule.
- **Interpolating the offending value into the message** (`'… % …', p_item`) for the new refusals. pgTAP must then use `throws_like`. That is fine for the type-change wrapper, but a needless loss of precision for the base messages.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Membership of a ranked id in the choices | a new loop over `choices` | `public.is_valid_choice_id(item, p_valid_choices)` | It already defines the id-equality semantics (jsonb containment) that every choice type uses |
| A random valid ranking in dev-seed | a hand-written Fisher–Yates plus a length draw | `faker.helpers.arrayElements(ids, { min: lo, max: hi })` | It is one seeded faker call and returns a random subset in random order. That keeps faker reads per question fixed, which the determinism contract depends on (`answers.ts:107` "ONE `faker.number.int` draw whatever the range") |
| The import path for ranking questions | a new RPC or a `bulk_import` branch | `public.bulk_import` unchanged | It is type-agnostic: it quotes `type` as a string literal, which casts to the enum at INSERT [VERIFIED: `schema/501-bulk-operations.sql:171-183`] |
| Asserting a wrapped trigger message | string building in SQL | pgTAP `throws_like(sql, '%would be invalid%…', desc)` | It is already used across the estate |

**Key insight:** every rule here already has a precedent function in the schema. The phase extends four functions and adds no new mechanism.

## Runtime State Inventory

This is not a rename or migration-of-data phase. It is answered explicitly anyway, because a new enum label touches stored state.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | None. No row of any database holds `'preferenceOrder'` today, and no existing answer becomes invalid, because the validator's other branches keep their bodies byte for byte. Verified: the type is new, and the live enum (read above) lacks the label | None |
| Live service config | The hosted Supabase project gets `00026` through `supabase db push` in the gated deploy pipeline (`infra/scripts/push-migrations.sh:360`), applied as one transaction like locally. `infra/scripts/check-drift.sh` compares the hosted DB with the migrations through `supabase db diff` | None in this phase. Deployment follows the normal pipeline |
| OS-registered state | None | None |
| Secrets/env vars | None. No variable names the type | None |
| Build artifacts | `packages/supabase-types/src/database.ts` is generated from the **running** DB (`packages/supabase-types/package.json:14` `supabase gen types typescript --workdir ../../apps/supabase > src/database.ts && prettier --write src/database.ts`). It is stale until the local DB has `00026` applied and `yarn db:types` runs. `packages/data/build/` is rebuilt by `yarn build` after Phase 211 | `yarn db:reset`, then `yarn db:types`. `yarn build` before frontend checks |

## Common Pitfalls

### Pitfall 1: A vacuous "red first" for refusals
**What goes wrong:** before `00026`, inserting a `preferenceOrder` question raises `22P02 invalid input value for enum question_type`. A `throws_ok(sql, 'desc')` with no expected errcode or message passes on **any** error, so the refusal tests are "green" before the migration exists.
**How to avoid:** every refusal states its exact message, either `throws_ok(sql, NULL, '<exact message>', desc)` (the `08-triggers` style) or `throws_like(sql, '<pattern>', desc)`.
**Warning signs:** a refusal assertion that passes on the pre-migration run.

### Pitfall 2: A plain-SQL fixture insert aborts the whole file
**What goes wrong:** if the ranking question fixtures are plain `INSERT … 'preferenceOrder'` statements, the pre-migration run aborts the transaction at the first one, and pg_prove reports a plan mismatch instead of per-assertion red.
**How to avoid:** create the fixtures inside `lives_ok(...)` assertions (they double as DB-01's accepted cases). Each later assertion then fails on its own before the migration ("Question … not found in project", or the enum error) and passes after it. Either form is red before the migration; per-assertion red is the clearer evidence.

### Pitfall 3: The equivalence check fails on a function body
**What goes wrong:** the migration's copy of a function differs from `schema/` in one comment line inside `$$`, so `yarn check:schema-equivalence` exits 1.
**How to avoid:** write the body in `schema/` first, then copy it into the migration (do not retype it), and run the check. Comments *outside* `$$` (the header blocks) are invisible to the check, so keep them equal by hand.

### Pitfall 4: An overload left behind
Covered under Anti-Patterns. `DROP` first. After the reset, check that `select pg_get_function_identity_arguments(oid) from pg_proc where proname='validate_answer_value'` returns exactly one row.

### Pitfall 5: The dev-seed typecheck goes red between commits
**What goes wrong:** `yarn db:types` adds `'preferenceOrder'` to `Enums<'question_type'>`. The `const _exhaustive: never = type;` lines at `packages/dev-seed/src/emitters/answers.ts:87` and `emitters/latent/project.ts:102` then stop compiling [VERIFIED: read]. A commit holding the regenerated types without the new `case` arms breaks `yarn typecheck`/`lint:check` at that commit.
**How to avoid:** put the regenerated types and the two `case 'preferenceOrder'` arms in the same commit. See Conflict C-1 for how this interacts with D-10.

### Pitfall 6: Provider lift written before the types regenerate
**What goes wrong:** `row.type === 'preferenceOrder'` against a `question_type` union that lacks the member is a TS2367 "no overlap" error under `svelte-check`.
**How to avoid:** run `yarn db:types` (with the local DB at `00026`) before editing `supabaseDataProvider.ts`.

### Pitfall 7: A stale DB under `--no-db-reset`
**What goes wrong:** `tests/scripts/e2e-run.sh --no-db-reset` only runs `yarn db:start` [VERIFIED: wrapper header lines 15, 32], so a DB without `00026` stays at `00025`. Targeted runs then test the old validator.
**How to avoid:** run `yarn db:reset` once after the migration lands (it also starts the stack), or make the first targeted run without `--no-db-reset`.

### Pitfall 8: Numeric choice ids in dev-seed
`extractChoiceIds` keeps only **string** ids (`answers.ts:141`). A template ranking question with numeric ids would get a too-short ranking, which the DB refuses for a complete-ranking question. Templates use string ids (`LIKERT_5`, `CATEGORICAL_3`). The ranking emitter should use the same extractor, and its tests should use string ids.

## Code Examples

### pgTAP file skeleton (conventions verified from `51-bulk-import-key-quoting.test.sql:10-31,153-155` and `README.md:292-297`)
```sql
-- 76-preference-order-questions.test.sql: <one line on what it holds>
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, reset_role)
-- - 011-validation-functions.sql, 103-questions.sql, 105-answers.sql, 501-bulk-operations.sql
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (<n>);

SELECT
  create_test_data ();

-- DB-01 accepted: a ranking question with neither bound (fixture created inside lives_ok)
SELECT
  lives_ok (
    format(
      $$INSERT INTO questions (id, project_id, type, category_id, name, choices) VALUES ('%s', '%s', 'preferenceOrder', '%s', '{"en":"Rank"}'::jsonb, '[{"id":"a"},{"id":"b"},{"id":"c"}]'::jsonb)$$,
      '<uuid>', test_id ('project_a'), test_id ('question_category_a')
    ),
    'a ranking question with three choices and no bounds is stored'
  );

-- DB-02 refusal, exact message
SELECT
  throws_ok (
    format(
      $$UPDATE candidates SET answers = jsonb_build_object('<uuid>', '{"value": ["a","a","b"]}'::jsonb) WHERE id = '%s'$$,
      test_id ('candidate_a')
    ),
    NULL,
    '<exact duplicate-id message>',
    'a ranking that names a choice twice is refused'
  );

-- DB-03: bulk_import as the service role (the seeder's role)
SELECT
  set_config('request.jwt.claims', '', true);

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.bulk_import (
      jsonb_build_object(
        'questions',
        jsonb_build_array(
          jsonb_build_object(
            'project_id', test_id ('project_a'),
            'external_id', 'po-import',
            'type', 'preferenceOrder',
            'category', test_id ('question_category_a')::text,
            'choices', '[{"id":"a"},{"id":"b"}]'::jsonb,
            'custom_data', '{"min":1,"max":2}'::jsonb
          )
        )
      )
    ),
    '{"questions": {"created": 1, "updated": 0}}'::jsonb,
    'bulk_import creates a ranking question'
  );

SELECT
  reset_role ();
-- then: lives_ok of a valid ranking written to candidate_a for (SELECT id FROM questions WHERE external_id = 'po-import'), and is() of the stored value

SELECT
  *
FROM
  finish ();

ROLLBACK;
```
Notes on the values: `test_id('project_a')`, `test_id('question_category_a')` and `test_id('candidate_a')` exist [VERIFIED: `00-helpers.test.sql` `test_id` CASE arms `'project_a'`, `'question_category_a'`, `'candidate_a'`]. `bulk_import`'s `category` accepts a bare UUID string [VERIFIED: `schema/501-bulk-operations.sql:16-19` `"uuid-string" -> casts and returns directly`]. The `{"<collection>": {"created": n, "updated": m}}` return shape is [VERIFIED: `51-bulk-import-key-quoting.test.sql` `'{"elections": {"created": 1, "updated": 0}}'::jsonb`]. The fixture's existing `question_a` uses **numeric** choice ids `[{"id":1,…},{"id":2,…}]` [VERIFIED: `create_test_data` line `(test_id('question_a'), … 'singleChoiceOrdinal', … '[{"id":1,"label":{"en":"Agree"}},{"id":2,"label":{"en":"Disagree"}}]'::jsonb)`]. The new ranking fixtures should use string ids, and one case may use numbers to prove the scalar path. The messages and the `'<uuid>'` placeholders are yours to fill in.

### Dev-seed arm (D-07), shape only
```ts
case 'preferenceOrder':
  return emitRankingInDeclaredBounds(q, faker); // arrayElements(extractChoiceIds(q), { min: lo, max: hi })
```
The effective bounds follow D-03: if neither `custom_data.min` nor `custom_data.max` is a number, lo = hi = n; otherwise `lo = min ?? 1`, `hi = Math.min(max ?? n, n)`. If n is 0, return `null`, as `pickOneChoiceId` does. In `emitters/latent/project.ts`, add `case 'preferenceOrder':` to the fallback arm list (`case 'text': … case 'image':`, lines 89-94).

### Provider lift (D-08)
Current [VERIFIED: `supabaseDataProvider.ts:657-664`]:
```ts
        const numberRange =
          row.type === 'number'
            ? {
                ...(typeof customData.min === 'number' ? { min: customData.min } : {}),
                ...(typeof customData.max === 'number' ? { max: customData.max } : {})
              }
            : {};
```
Widen the condition to `row.type === 'number' || row.type === 'preferenceOrder'`. Rename the variable if it no longer reads right (e.g. `bounds`), and update the comment on line 657, which says "for number rows only". The test goes beside `'drops a non-numeric custom_data min/max rather than coercing it'` (`supabaseDataProvider.test.ts:2295`), in the same `rpcPayload({ categories, questions })` form: a ranking row with numeric bounds lifted, a ranking row with a string bound dropped, and a negative control (a `singleChoiceCategorical` row with `custom_data.min` is **not** lifted).

## Generated Types, `app-shared` and the Fallout

- `packages/supabase-types/src/database.ts:1768-1771` today [VERIFIED]:
  ```ts
      validate_answer_value: {
        Args: { p_answer_val: Json; p_q_type: Database['public']['Enums']['question_type']; p_valid_choices?: Json };
        Returns: undefined;
      };
  ```
  `question_type` appears at line 1806 (the `Enums` union) and line 1963 (the `Constants` array). `yarn db:types` regenerates all three.
- **The only exhaustive consumers** of `Enums<'question_type'>` are the two dev-seed `never` switches [VERIFIED: grep over `packages`, `apps` and `tests` for `question_type`]. `QuestionsGenerator.ts:55-60` `TYPE_ROTATION` and `:104-107` `CATEGORICAL_TYPES` are typed but not exhaustive. `templates/defaults/questions-override.ts:30` uses the type for a plan list. Frontend zod schemas do not enumerate `question_type`. No parity test compares `Constants.public.Enums.question_type` with `QUESTION_TYPE`.
- `StoredAnswersSchema` already admits a ranking [VERIFIED: `storedAnswers.schema.ts:30-37`]:
  ```ts
  const StoredAnswerValueSchema = z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.union([z.string(), z.number(), z.record(z.string(), z.unknown())])),
    z.record(z.string(), z.unknown()),
    z.null()
  ]);
  ```
  The D-09 unit test (`storedAnswers.schema.test.ts`) therefore passes from the start. Its **negative control** has to be a deliberate, temporary mutation (for example dropping the `z.array(...)` member), seen red and reverted. Record that run, because the standing rule counts a test only once it has been seen failing.
- `customData.type.ts:60,76` say "For number questions: …"; widen them to ranking questions (D-08). `extendedData.type.ts:54-57` and `:77` hold the commented stubs:
  ```ts
  // Not supported yet
  // | {
  //     type: typeof QUESTION_TYPE.PreferenceOrder; choices: Array<LocalizedChoice>; min?: number; max?: number;
  //   };
  ...
    // preferenceOrder: Array<Choice['id']>;
  ```
  Neither `QuestionTypeSettings` nor app-shared's own `AnswerValue` is imported anywhere (grep: `localized.type.ts` imports `AnswerValue` from `@openvaa/data`, not this one). Recommend **uncommenting** both. The stub's `min?/max?` already matches D-02, and the sibling `MultipleChoiceCategorical` member has the same shape. This needs `QUESTION_TYPE.PreferenceOrder` from Phase 211.

## Dev-seed

| File | Today | Change (D-07) | Test |
|------|-------|---------------|------|
| `src/emitters/answers.ts:63-92` `emitValueFor` | exhaustive switch, `never` default | `case 'preferenceOrder'` → a random valid ranking within the effective bounds | `tests/emitters/answers.test.ts` (pure, no Supabase): over many draws, every ranking has unique ids, all from choices, and a length in `[lo, hi]`; cases for neither, min only, max only and both bounds |
| `src/emitters/latent/project.ts:73-106` `defaultProject` | exhaustive switch; text/number/… fall back to `defaultRandomValidEmit` | add `'preferenceOrder'` to the fallback arm | `tests/latent/project.test.ts` (style: `it('text → non-empty string', …)` at :177) |
| `src/generators/QuestionsGenerator.ts:103-112` | `LIKERT_5` for ordinal, `CATEGORICAL_3` for `CATEGORICAL_TYPES` | add `'preferenceOrder'` to the set that gets `CATEGORICAL_3`. **Do not** add it to `TYPE_ROTATION` (see Conflict C-2) | `tests/generators/QuestionsGenerator.test.ts`: see C-2 for how to reach the branch |
| `src/templates/_helpers/buildMinimal.ts:131-181` `defaultAnswerForQuestion` | if-chain; anything else falls to "first choice id" (a **scalar**) | **not in CONTEXT**: see Conflict C-3 | — |

The command is `yarn workspace @openvaa/dev-seed test:unit` (vitest). Its integration test skips unless `SUPABASE_URL` is set; per memory, the repo's root `yarn test:unit` needs the stack running.

## Conflicts Between CONTEXT and the Code or Project Rules

**C-1 — Where `yarn db:types` and the database-skill listings are committed (D-10 vs the project's same-commit rules).**
- `apps/supabase/README.md:51-52`: "**Run `yarn db:types` after any schema change**, so `packages/supabase-types/` matches the applied schema. Commit its output with the same change." [VERIFIED: read]
- `.claude/skills/database/extension-patterns.md:197`: "Re-check this skill's own files … and update whatever the extension invalidated, in the same commit." [VERIFIED: read]
- Precedent: commit `061a7b709 feat(209-03): … migration 00023 [db] [package]` touched `packages/supabase-types/src/database.ts` together with its migration [VERIFIED: `git log -- packages/supabase-types/src/database.ts`].
- D-10 puts `yarn db:types` and the skill listings in **212-02**, a different plan and so a different commit from the schema change in 212-01. Pitfall 5 adds that the regenerated types break dev-seed's typecheck unless the two `case` arms ship in the same commit.
- **Recommendation (keeps D-10's two plans):** 212-01's schema commit carries the regenerated `database.ts`, the two dev-seed `case 'preferenceOrder'` arms with their emitter logic and unit tests (small), and the database-skill listings the schema change invalidates. Those listings are `SKILL.md:108-109` "`question_type` (9 values)", `schema-reference.md:482`'s signature, and the trigger descriptions at `SKILL.md:98-99`. 212-02 keeps the provider lift, the app-shared docs, stubs and test, the `QuestionsGenerator` choices, the pgTAP census in the skill, and the closing full run. If the operator prefers D-10 as written, the alternative is a 212-01 that commits no regenerated types; but then the tree between the plans has a `database.ts` that disagrees with the applied schema, which is exactly what the README forbids. **This needs confirmation, because D-10 is locked.**

**C-2 — "`QuestionsGenerator` gives the type choices" is unreachable through `generate()`.** Synthetic rows take their types only from `TYPE_ROTATION = ['singleChoiceOrdinal', 'boolean', 'singleChoiceCategorical', 'text']` [VERIFIED: `QuestionsGenerator.ts:55-60`]. Fixed rows pass through untouched (`:75-81`). Adding `'preferenceOrder'` to `TYPE_ROTATION` would change every seeded synthetic question set, and with it the pinned-seed output of templates that use synthetic questions. That contradicts "No template changes" and the Phase-216 rule. Recommendation: extract the choice assignment into a small exported function (for example `choicesForType(type)`), unit-test it directly for `'preferenceOrder'` → `CATEGORICAL_3`, and leave `TYPE_ROTATION` unchanged.

**C-3 — A fourth per-type site: `buildMinimal`'s `defaultAnswerForQuestion`.** A `preferenceOrder` question falls to its last branch and gets `{ value: choices[0].id }`, a scalar, which `00026` refuses ("must be an array"). Only templates built with `buildMinimal` (the E2E `perm-*` templates) reach it, and none has a ranking question until Phase 216. CONTEXT does not name it. Recommendation: add a ranking branch in 212 (the first `lo` choice ids, in order). It is cheap, and it closes the same gap D-07 closes for the emitters. Otherwise record it for Phase 216.

**C-4 — The skill census in CONTEXT ("pgTAP census") is already stale beyond this phase.** `SKILL.md:37` says "69 pgTAP files: 68 declare plans summing to 3110". Measured today: **83 files, 82 with a plan, planned sum 3785** [VERIFIED: `ls …/*.test.sql | wc -l` → 83; summing `^  plan (` → `3785` over 82; `grep -L` → `00-helpers.test.sql`]. `SKILL.md:107` also names `010-utility-functions.sql` as the home of the enums; it is `000-enums.sql`. The listing update must **re-measure** at edit time, not add one to the old number.

**C-5 — The choice-id type for ranking questions (not decided).** D-05 refuses ranked items that are not a string or number, so a ranking choice whose `id` is an object, array, boolean or null can never be ranked. A question requiring a complete ranking is then unsatisfiable, which is the class of setting criterion 1 asks the database to refuse. D-04 says only "each an object with an `id`". Recommendation: for `preferenceOrder`, also refuse a choice `id` that is not a string or number (one more refusal, with a test). Because it goes beyond D-04's wording and is not covered by Claude's Discretion, **flag it for confirmation**.

No conflict was found in facts 7–11 of D-01. Each re-reads true: no settings validation exists; `bulk_import` is type-agnostic; the schema already accepts arrays; the trigger fires on type and choices only; the two `never` switches exist; and the provider lift is number-only.

## E2E Projects for the Targeted Runs

Today's tree has no ranking question in any dataset (Phase 216), so these runs prove **non-regression** of the paths the phase's source changes serve. One wrapper run per project; run `yarn db:reset` first (Pitfall 7).

| Plan | Change served | Projects | Why |
|------|---------------|----------|-----|
| 212-01 | `validate_answer_value` replaced (every answer write); `validate_question_choices` and the type-change guard (every question import and upsert) | `voter-journey` (its `data-setup-base` imports `e2e/base` questions and answers through `bulk_import`, so both validators run on the import), `contestant-journey` (a candidate saves answers through `upsert_answers` → `validate_answers_jsonb`), `perm-candidate-editing` (autosave of answers) | The routes and helpers the DB change serves |
| 212-02 | `getQuestionData` (every question load in both apps); dev-seed emitters (every seeded dataset) | `voter-journey`, `contestant-journey`, `cold-entry-dataroot` | Question loading on voter and contestant routes, cold entry included |
| Phase end (212-02) | — | **full suite** via `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/212-full` | Judged against the last full run on record at that time (Phase 211's closing run, or `206-full` 1018/1018 if 211's run is not yet recorded) with the summed deltas. Expected delta: 0 E2E tests |

Project names are verified [VERIFIED: `tests/playwright.config.ts` `name: 'voter-journey'`, `'contestant-journey'`, `'perm-candidate-editing'`, `'cold-entry-dataroot'`]. Which specs drive which writes was inferred from a grep for answer-saving in `tests/tests/specs` (`contestant-journey.spec.ts`, `perm-candidate-editing/autosave.spec.ts`, `voter-journey.spec.ts`) [ASSUMED: not traced call by call].

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pgTAP 1.3.3 through `supabase test db` (CLI 3.3.0, pg_prove); vitest for TypeScript; Playwright for E2E |
| Config file | `apps/supabase/supabase/config.toml`; package `vitest.config.ts` files; `tests/playwright.config.ts` |
| Quick run (DB) | `cd apps/supabase && npx supabase test db supabase/tests/database/00-helpers.test.sql supabase/tests/database/76-preference-order-questions.test.sql` (the established form: 00-helpers first, then the file) |
| Full DB suite | `cd apps/supabase && npx supabase test db` |
| Quick run (TS) | `yarn workspace @openvaa/dev-seed test:unit`, `yarn workspace @openvaa/app-shared test:unit`, `yarn workspace @openvaa/frontend test:unit -- supabaseDataProvider` |
| Gates | `yarn db:reset`, `yarn db:types`, `yarn db:lint:sql` (stack up), `yarn check:schema-equivalence` (Docker; ports 55400-55409 and 55500-55509 free), `yarn assert:migrations-frozen`, `yarn typecheck`, `yarn lint:check`, `yarn build` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DB-01 | the label exists, last | pgTAP `enum_has_labels('public','question_type', ARRAY[…10…]::name[], …)` | quick DB run | ❌ Wave 0 (`76-…`) |
| DB-01 | accepted settings: no bounds / min only / max only / both / explicit nulls | pgTAP `lives_ok` | quick DB run | ❌ |
| DB-01 | refused settings: <2 choices; non-object choice; missing id; duplicate ids (incl. `1` vs `"1"`); a non-integer bound (`1.5`, `"2"`); bound 0; max > n; min > n; min > max | pgTAP `throws_ok(…, NULL, '<exact>', …)` | quick DB run | ❌ |
| DB-02 | accepted answers: complete ranking (no bounds); partial ranking inside bounds; `{"value": null}`; ranking with `info`; numeric ids | pgTAP `lives_ok` + `is()` on the stored value | quick DB run | ❌ |
| DB-02 | refused answers, each paired with an accepted case: non-array; `[]`; object item; boolean/null item; duplicate; unknown id; count < lo; count > hi; partial ranking when neither bound is set | pgTAP `throws_ok` exact | quick DB run | ❌ |
| DB-02 / D-06 | edit refusals: raise min above a stored count; lower max below it; add a choice to a complete-ranking question; remove a ranked choice; plus an accepted widening of bounds | pgTAP `throws_like(…, '%would be invalid%', …)` / `lives_ok` | quick DB run | ❌ |
| DB-02 | existing types unchanged | pgTAP `08-triggers.test.sql` (116 planned) and the whole estate | full DB suite | ✅ |
| DB-02 | one function, pinned search path | pgTAP `60-function-hardening.test.sql`; `select … from pg_proc where proname='validate_answer_value'` → 1 row | full DB suite | ✅ |
| DB-03 | `bulk_import` creates a ranking question (service role), then a valid answer write succeeds and is read back | pgTAP `is(bulk_import(…), '{"questions": {"created": 1, "updated": 0}}')`, `lives_ok`, `is` | quick DB run | ❌ |
| DB-03 | `StoredAnswersSchema` accepts a ranking | vitest `storedAnswers.schema.test.ts` | app-shared unit | ✅ file, ❌ case |
| DB-03 | the generated types know the type | `yarn db:types` then `git diff --stat packages/supabase-types` shows `'preferenceOrder'`; `yarn typecheck` green | gate | — |
| DB-03 (D-07) | dev-seed emits valid rankings | vitest `tests/emitters/answers.test.ts`, `tests/latent/project.test.ts`, `tests/generators/QuestionsGenerator.test.ts` | dev-seed unit | ✅ files, ❌ cases |
| DB-03 (D-08) | provider lifts bounds for ranking rows | vitest `supabaseDataProvider.test.ts` | frontend unit | ✅ file, ❌ case |
| criterion 4 | one appended migration; types and lint pass | `yarn assert:migrations-frozen`; `yarn check:schema-equivalence` exit 0; `yarn db:lint:sql` exit 0 (status read directly, never through a pipe) | gates | — |

### Negative Controls (each seen failing first, per the standing rule)
- **pgTAP file 76:** run it on the DB at `00025` (before the migration). Every assertion must be `not ok` (Pitfalls 1 and 2). Then add `schema/` and `00026`, run `yarn db:reset`, and run it again: all `ok`. Paste both outputs into the plan summary.
- **Edit guard on bounds:** with D-06's `custom_data` clause commented out, the "raise min above stored count" assertion goes red.
- **Duplicate-id settings rule:** with the uniqueness check removed, its assertion goes red. With the comparison done as jsonb instead of text, the `1` vs `"1"` case goes red. That proves the `->>` choice.
- **StoredAnswersSchema:** temporarily remove the array member, see the new case red, restore (it already passes).
- **Provider lift:** before widening the condition, the ranking-lift test is red. The `singleChoiceCategorical` control stays green throughout.
- **Dev-seed:** before the `case` arm exists, the new emitter test cannot import a working branch (red). The length-in-bounds assertion goes red against a deliberately off-by-one `hi`.
- **Equivalence check:** a deliberate one-character difference in a re-created body makes `check:schema-equivalence` exit 1. This is optional; the check's own floor already guards against vacuity.

### Sampling Rate
- **Per task commit:** the quick DB run (SQL tasks) or the package's `test:unit` (TS tasks).
- **Per plan end:** the full pgTAP suite, `yarn db:lint:sql`, `yarn check:schema-equivalence` (212-01), `yarn typecheck` / `yarn lint:check`, and the targeted E2E runs in the table above.
- **Phase gate:** one full E2E run, judged against the last full run (212-02).

### Wave 0 Gaps
- [ ] `apps/supabase/supabase/tests/database/76-preference-order-questions.test.sql`, written and run red against `00025` first (covers DB-01, DB-02, D-06, DB-03 import)
- [ ] New cases in `packages/app-shared/src/data/schemas/storedAnswers.schema.test.ts`, `packages/dev-seed/tests/emitters/answers.test.ts`, `tests/latent/project.test.ts`, `tests/generators/QuestionsGenerator.test.ts` and `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts`
- Framework install: none.

## Security Domain

`security_enforcement` is absent from `.planning/config.json`, so it is treated as enabled.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | unchanged |
| V3 Session Management | no | unchanged |
| V4 Access Control | no change | `bulk_import` and `merge_question_custom_data` stay SECURITY INVOKER under the existing RLS; the re-created `validate_answer_value` keeps its default ACL and is not SECURITY DEFINER |
| V5 Input Validation | **yes** | The database triggers are the authoritative validator for every writer (contestant `upsert_answers`, `bulk_import`, admin jobs, direct SQL). The client-side `ensureValue` (Phase 211) is UX only |
| V6 Cryptography | no | — |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| A contestant posts a malformed ranking (duplicates, foreign ids, an object item, an oversize array) straight to `upsert_answers` | Tampering | `validate_answers_jsonb` → `validate_answer_value` ranking branch refuses it (D-05) |
| An admin or import edits bounds or choices so stored rankings silently become invalid | Tampering / Repudiation | `validate_question_type_change` re-validates every stored answer on a type, choices or bounds change and refuses the edit (D-06) |
| A `search_path` hijack of the re-created function | Elevation of privilege | `SET search_path = ''` and schema-qualified calls (`public.is_valid_choice_id`), guarded by `60-function-hardening.test.sql` |
| Settings with a huge numeric bound | Denial of service (cast overflow) | Compare bounds as `numeric`, never `::integer` (Pattern 2) |
| An answer array far longer than n | DoS (validator cost) | Each item is membership-checked, and the count against `hi ≤ n` is checked in the same pass. Cost is linear in the answer length; no change of order from the multiple-choice branch |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker | local stack, `check:schema-equivalence` | ✓ | 29.7.2 | — |
| Local Supabase stack (`openvaa-local`, ports 54321/54322) | `db:reset`, pgTAP, `db:types`, `db:lint:sql`, E2E | ✓ running, at migration `00025` | CLI 3.3.0 / PG 17.12 | — |
| Node | TS gates | ✓ | v24.21.0 | — |
| Yarn | workspaces | ✓ | 4.18.1 | — |
| pgTAP / plpgsql_check | tests / lint | ✓ | 1.3.3 / 2.8 | — |
| Phase 211 executed (`QUESTION_TYPE.PreferenceOrder`, `PreferenceOrderQuestion`, its data type with top-level `min`/`max`) | D-08 provider lift, `extendedData.type.ts` stubs | ✗ not yet (`questionTypes.ts:36` is still a comment) | — | **Blocking for 212-02 only.** 212-01 (SQL and pgTAP) does not depend on it |

Also noted: containers `supabase_db_openvaa-local-s1` (a second stack slot) and an untracked `.stack-slot` holding `1` exist. `config.toml:8` `project_id = "openvaa-local"`, so this worktree's `yarn db:*` drives the default `openvaa-local` stack [VERIFIED: read]. The two probes above ran in throwaway databases (`probe_enum_212`, `probe_dump_a`, `probe_dump_b`) on that stack and were dropped. The project's database was not touched.

**Missing dependencies with no fallback:** Phase 211's executed code (for 212-02).
**Missing dependencies with fallback:** none.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `ALTER TYPE … ADD VALUE` forbidden inside a transaction block | allowed; the new value is unusable until commit | PostgreSQL 12 | One migration file can add the label, provided nothing in it uses the label (Technical check 1) |
| Supabase CLI in Go (`pkg/migration`) | CLI 3.x in TypeScript (`apps/cli/src/command-internal/migration-apply.ts`) | before 3.3.0 | The per-file implicit transaction is preserved. Cite the TS source, not the Go file, for this repo's pin |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Same-event BEFORE UPDATE triggers on `questions` fire in name order, so the settings are checked before the type-change re-validation | Current Shapes | Low. If the order were reversed, a bad-settings edit with stored answers would report the answer error instead of the settings error. The pgTAP message match would show it |
| A2 | `DROP FUNCTION` of `validate_answer_value` needs no `CASCADE` (PL/pgSQL callers are not dependencies) | DROP blast radius | Low. `yarn db:reset` fails loudly if wrong |
| A3 | plpgsql_check's defaults report extra warnings (unused variables or parameters) that `--fail-on warning` turns into a failure | DROP blast radius / Pitfalls | Low. `yarn db:lint:sql` shows it either way |
| A4 | Which E2E specs exercise the answer-write and import paths was inferred from a grep, not traced | E2E Projects | Medium-low. An extra project might deserve a targeted run. The phase-end full run covers all of them anyway |
| A5 | The recommended reconciliation of D-10 with the same-commit rules (C-1), the `QuestionsGenerator` helper extraction (C-2), the `buildMinimal` branch (C-3) and the choice-id type refusal (C-5) | Conflicts | These are decisions, not facts. They need the operator's or the planner's confirmation, because D-07 and D-10 are locked |

## Open Questions

1. **D-10 vs "commit `db:types` output with the same change" (C-1).**
   - What we know: the README, the skill and precedent commit 061a7b709 all put the types and the skill listings in the schema commit. Leaving the regenerated types without the dev-seed arms breaks typecheck.
   - What's unclear: whether the operator meant D-10's split to override that rule.
   - Recommendation: keep two plans, but move `db:types`, the two dev-seed arms with their tests and the schema-invalidated skill listings into 212-01's schema commit. Ask for confirmation.
2. **Refuse non-scalar choice ids for ranking questions (C-5)?**
   - Recommendation: yes, with one extra pgTAP refusal. Confirm, because it extends D-04.
3. **`buildMinimal` ranking branch now or in Phase 216 (C-3)?**
   - Recommendation: now, small. Otherwise record it in Phase 216's context.
4. **The last full run to judge 212's closing run against.**
   - What we know: `206-full` (1018/1018) is the last on record. Phase 211's closing run will supersede it.
   - Recommendation: the 212-02 plan names "the last full run on record when the plan executes" and reads it from STATE.md at that point.

## Sources

### Primary (HIGH confidence)
- supabase/cli @ tag `v3.3.0`, read via `gh api`:
  - `apps/cli/src/command-internal/migration-apply.ts` (lines 43-73, 365-380, 479-487, 552-566)
  - `apps/cli/src/command-internal/db-connection.sql-pg.layer.ts` (lines 256-300, 1005-1057)
  - `apps/cli/src/command-internal/migration-file.ts` (lines 5-39)
  - `apps/cli/src/command-internal/migrate-and-seed.ts` (lines 6, 98-113)
  - `apps/cli/src/command-internal/test-db.command-handler.ts` (`paths` variadic argument)
  - `apps/cli/src/commands/db/lint/lint.lint-sql.ts` (lines 18-21)
- PostgreSQL 17 docs, `ALTER TYPE`: the Notes on `ADD VALUE` in a transaction block, and the placement of a new value at the end of the list.
- Live probes on PostgreSQL 17.12 (`supabase_db_openvaa-local`, throwaway databases): enum-label use rules and pg_dump equivalence (outputs pasted above).
- Repository files read this session:
  - `apps/supabase/supabase/schema/` files 000, 011, 103, 105, 501 and 504
  - `migrations/` 00007, 00015 and 00025; the tail of `migrations.manifest.json`
  - `apps/supabase/README.md`; `apps/supabase/scripts/check-schema-equivalence.sh`
  - `tests/database/00-helpers.test.sql`, `08-triggers.test.sql`, `51-bulk-import-key-quoting.test.sql`, `60-function-hardening.test.sql`, `10-schema-migrations.test.sql`
  - `packages/supabase-types/src/database.ts` and `package.json`
  - dev-seed `answers.ts`, `latent/project.ts`, `QuestionsGenerator.ts`, `buildMinimal.ts` and `questions-override.ts`
  - app-shared `storedAnswers.schema.ts`, `extendedData.type.ts` and `customData.type.ts`
  - `supabaseDataProvider.ts` and `.test.ts`
  - `.claude/skills/database/SKILL.md` and `extension-patterns.md`; `.agents/code-review-checklist.md`
  - `tests/playwright.config.ts`; the header of `tests/scripts/e2e-run.sh`
  - the faker 10.6.0 `.d.ts`

### Secondary (MEDIUM confidence)
- None needed.

### Tertiary (LOW confidence)
- A1–A4 in the Assumptions Log.

## Metadata

**Confidence breakdown:**
- Migration transactionality and enum rule: HIGH. Read from the pinned CLI source and proven by probe.
- Equivalence (label last): HIGH. pg_dump probe gave identical output.
- Function shapes and callers: HIGH. Read this session.
- TypeScript fallout: HIGH for the named sites. MEDIUM that no other consumer exists (grep-based).
- E2E project selection: MEDIUM (A4).

**Research date:** 2026-12-09
**Valid until:** 2027-01-08 (stable; re-check if the `supabase` catalog pin moves off 3.3.0)
