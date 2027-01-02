---
name: database
description: 'Domain expert for the OpenVAA Supabase backend: 49-table PostgreSQL schema with JSONB localization, 128 RLS policies over a single grant model (four scopes, two role levels, a 23-member permission enum and one user_can predicate), JWT claims via Access Token Hook, invitations that promise a grant ahead of time, nominations held to their election's nomination shape, written by an entity's editor through one function or stated by an admin's invitation, 7 Edge Functions, bulk import/delete RPCs with external_id-based idempotent upsert, a pgTAP estate of 136 files, 132 of them planning 6133 assertions, storage bucket configuration, and a frozen baseline migration, after which a schema change is an appended numbered migration listed in a manifest. Activate when working in apps/supabase/ or packages/supabase-types/, writing migrations, RLS policies, database functions, pgTAP tests, or understanding the Supabase auth and service layer.'
targets:
  - apps/supabase/
  - packages/supabase-types/
---

# OpenVAA Database Expert

## Backend Overview

Supabase backend with a PostgreSQL schema of 25 tables in `public` and 24 in `private`, multi-tenant
via accounts and projects. `auth.users` carries one trigger of the project's, `sync_identity_match_value`,
which keeps `private.identity_match_values` (the `identity_match_value` of each account's app metadata,
indexed for `identity_account_find`); the project adds no index to an `auth` table, which hosted
Supabase refuses.
All content tables reference `projects` via `project_id` FK with `ON DELETE CASCADE`.

Every count in this section was measured on 2026-12-28; § _Freshness Record_ names the command behind
each. A count is a snapshot: re-run its command before relying on it.

- JSONB localization for all user-facing text (name, short_name, info) using locale-keyed objects
- GoTrue authentication; authority is rows of `public.grants` (four scopes, two roles), read by
  row-level security for `(SELECT auth.uid())` and projected into the JWT by the Access Token Hook for
  the frontend's app-entry gates
- 128 RLS policies (112 in `public`, 16 in `storage`) enforcing tenant isolation
- Nominations: an election's nomination shape (`nomination_shape`, four members) says which entity types it
  admits; an entity's editor writes the entity's whole set through `set_entity_nominations`
  (Schema Conventions § 7, RLS and Auth Patterns § 9)
- Invitations: a row of `public.invitations` promises one grant; `create_invitations` seeds, stating
  whether each invited entity is confirmed and which nominations it holds, `claim_invitations`
  fulfils, and an open candidate or organization invitation is honoured only under a registration mode
  its project allows for that type (RLS and Auth Patterns § 10)
- 9 Edge Functions: `account-access`, `contestant-admin`, `identity-callback`, `limit-notify`, `mass-mail`, `password-sign-in`, `support-notify`, `user-notice`, `voter-session`
- Bulk import/delete RPCs with external_id-based idempotent upsert
- 139 pgTAP files: 135 declare plans summing to 6244, and four run under `no_plan()`: `00-helpers.test.sql`
  (9 smoke tests), `99x`, `99y` and `99z` (122,150 lines in all; a run on a freshly reset database reads `Files=139, Tests=6401`)
- Schema files: `apps/supabase/supabase/schema/` (71 SQL files, `000-enums.sql` through
  `900-test-helpers.sql`, numbered by **concern**: `0xx` types and functions, `1xx` content tables,
  `200` indexes, `3xx` auth, RLS and the audit triggers, `400` storage, `5xx` RPCs, `600` the scheduled jobs, `900` test helpers)

**The migrations are frozen: a schema change is appended, never edited in.** `supabase/schema/` is the
hand-edited current view of the schema, organised by concern; `config.toml` sets
`[db.migrations] schema_paths = []`, so the CLI **never** reads it. `supabase/migrations/` is what a
database is built from: the frozen baseline `00001_initial_schema.sql` (the
manifest's `baseline.commit` names the commit whose `schema/` it was generated from, tagged
`schema-baseline-00001`) and, after it, appended migrations named by the next five-digit version, an underscore and a name (for example
`00002_add_example.sql`); `supabase db reset` and `supabase db push` apply them in version order. Each
is listed with its sha256 in `supabase/migrations.manifest.json`, and a listed migration is never
edited. A file that `supabase migration new` names with a timestamp is renamed to the next number. A
migration opens with a `WHAT IT ADDS.` or `WHAT IT CHANGES.` paragraph and a `WHAT IT LEAVES.`
paragraph, which state its delta against the previous migration; the full description of a function it
re-issues stays in `schema/`. So a schema change is **one commit with three parts** -- the `schema/`
edit, the numbered migration, and its manifest line -- after which `yarn check:schema-equivalence`
builds one database from `schema/` and one from the migrations and fails when they differ; it needs
Docker, and runs in CI in the `sql-lint` job. **A gate keeps the migrations frozen**:
`yarn assert:migrations-frozen`, a link of `yarn lint:check`, fails when a listed migration's
bytes change, when a migration has no manifest line, and when versions repeat, go down or leave a gap.
Two obligations no tool enforces: **read
the migration you wrote** in that same commit, and run `yarn db:types` so `packages/supabase-types/`
matches. The two storage buckets are created by the migration; a deployment's own rows are written by
`infra/scripts/bootstrap.sql`. Full treatment: `apps/supabase/README.md`.

## Schema Conventions

1. **Common column pattern**: Every content table (elections, candidates, etc.) shares these
   columns:
   - `id` (uuid PK, `gen_random_uuid()`)
   - `project_id` (uuid FK to projects, NOT NULL, ON DELETE CASCADE)
   - `name`, `short_name`, `info` (jsonb -- localized)
   - `color`, `image` (jsonb). On the four entity tables `color` is held to one shape by the trigger
     `validate_entity_color`: null, or an object whose only members are `normal` and `dark`, each absent,
     null or `#` and three or six hexadecimal digits. The other content tables' `color` is not validated.
   - `sort_order` (integer; `double precision` order keys on `question_categories` and `questions`, see schema-reference.md § Question order)
   - `subtype` (text)
   - `custom_data` (jsonb)
   - `created_at`, `updated_at` (timestamptz, auto-managed by `set_updated_at` trigger)
   - `external_id` (text, composite unique with project_id; NOT NULL with a generated default on the four entity tables, nullable elsewhere)

2. **JSONB localization storage**: Store all user-facing text as locale-keyed JSONB:
   `{"en": "Election 2024", "fi": "Vaalit 2024"}`. Never use bare strings for localizable
   content.
   - `get_localized(val, locale, default_locale)` provides 3-tier fallback: requested locale
     -> project default locale -> first available key -> NULL. Marked IMMUTABLE for query
     planner optimization. Source: `apps/supabase/supabase/schema/010-utility-functions.sql`.
   - `get_localized()` is used only by `private.admin_contestant_matches` and `admin_contestant_page` (`508-admin-contestant-service-rpcs.sql`)
     to sort organizations, NOT for API responses -- client-side locale selection per v2.0 decision.
     `private.mailing_variables` answers names by locale, without a fallback.
   - Cross-reference: the TypeScript type of a stored localized value is `LocalizedString` in `@openvaa/app-shared`; the data model holds no localization.

3. **Answer storage as JSONB**: Candidates and organizations store answers in a JSONB column:
   `{"question-uuid": {"value": 3, "info": "Optional explanation"}}`.
   - Smart validation trigger (`validate_answers_jsonb`) only validates changed keys on UPDATE,
     short-circuits when the answers column is unchanged.
   - A new or changed answer to a draft question, or to a question of a draft category, is refused
     with `OV011` for every writer (`private.question_is_draft`, asked before the trigger's own
     RLS-scoped lookup); an unchanged stored answer to one is skipped and kept.
   - Question delete cascade removes orphaned answer keys via the JSONB `-` operator
     (`cascade_question_delete_to_jsonb_answers`).
   - Question edit protection prevents a change of type, choices or a ranking or multiple-choice
     question's `custom_data` `minSelections`/`maxSelections` that would invalidate existing answers
     (`validate_question_type_change`, SQLSTATE `OV012` for every refusal and every writer); only those
     two `custom_data` keys are compared, and only for those two types (migrations `00028` and `00034`).
     Since `00037` the trigger asks two private helpers, `private.question_change_rechecks_answers`
     (whether the change re-validates anything) and `private.answer_misfit_reason` (the reason
     one stored answer does not fit, or NULL), over the answers `private.question_stored_answers` lists, which `admin_question_answers_fit` asks too, so the
     import preview's answer-fit check and the trigger always agree.
     Consequence for rankings: once any entity has stored an answer to a ranking question with
     neither `minSelections` nor `maxSelections`, adding a choice is refused (the stored complete ranking would no longer
     rank every choice; "Ranking answer ranks fewer choices than the question requires"). The edit
     passes when the same update sets `custom_data.maxSelections` to the former choice count, or after the
     stored answers are removed. Pinned by `76-preference-order-questions.test.sql` ("adding a
     choice under a stored complete ranking is refused"). Documented for publishers in
     `publishers-guide/preparing/the-statements-or-questions-posed` (§ Ranking questions).
   - Multiple-choice bounds are judged against stored answers only when a question is edited: an edit
     is refused when a stored `multipleChoiceCategorical` answer fits the OLD effective bounds (or the
     question was not multiple choice before) and does not fit the NEW ones
     (`private.multiple_choice_selection_fits(value, choices, custom_data)`, IMMUTABLE, over
     `public.effective_selection_bounds`, the data model's `getEffectiveSelectionBounds`, with the multiple-choice defaults: least `minSelections ?? 1`, at
     least 1, most `maxSelections ?? n`, each at most n). An answer already outside the old bounds, an
     empty or non-array selection, and every loosening are accepted. The most choices are also checked when an answer is written, see the next point.
   - A new answer is held to its question's limits (migration `00098`): `validate_answers_jsonb` refuses with `OV025`,
     for every writer, a value outside `min`/`max` of a number, `maxlength` of a text in any language, `maxItems` of a list
     of texts or `maxSelections` of a multiple-choice question; `private.answer_outside_limit` names the limit. A
     ranking over its `maxSelections` is refused by `validate_answer_value` with the same code, which the trigger catches
     to raise its own refusal. The error's DETAIL is always the JSON `{"questionId", "limit"}`. Too few texts or
     choices is stored, since an answer may be incomplete, except in a ranking. Only a changed `value` is checked, so
     an answer older than a limit stays, and its open answer can still be edited; changing a limit other than the
     selection bounds re-checks no stored answer. `99za-answer-limits.test.sql`.
   - A question's `category_id` must name a category of the question's own project
     (`validate_question_category_project`, SECURITY DEFINER, EXECUTE revoked from the API roles,
     `23514` for every writer, `bulk_import`'s bare-UUID reference included); the same function
     refuses moving a category to another project while it holds questions of its current one.
   - Ranking (`preferenceOrder`) answers are validated by `validate_answer_value`, which takes the
     question's `custom_data` as its fourth argument: a non-empty array of distinct choice id strings whose
     length lies in the effective bounds (every choice when neither `minSelections` nor
     `maxSelections` is set, otherwise `minSelections ?? 1` to `maxSelections ?? n`).
     `validate_question_choices` (`103-questions.sql`) refuses a ranking question whose choice ids
     are not strings or are blank as `private.blank_trimmed` judges them (migration `00029`), or whose bounds are not whole numbers with
     1 <= minSelections <= maxSelections <= n, and a multiple-choice question whose minSelections is
     not a whole number >= 0, whose maxSelections is not a whole number >= 1, or whose minSelections
     exceeds its maxSelections. `custom_data.min`/`max` belong to the number question's value range only.
   - `validate_question_choices` also refuses any choice question whose choice ids repeat
     ('Question choice ids must be unique'), compared as JSON values as `is_valid_choice_id` matches
     an answer (the numbers `1` and `1.0` are one id; the strings `"1"` and `"1.0"` are two). For a
     ranking it runs on every write; for the other three types on insert and when `choices` changes,
     so a legacy row with repeated ids stays editable until its choices are edited (migration
     `00028`).
   - Source: `apps/supabase/supabase/schema/105-answers.sql`.

4. **StoredImage structure**: Image columns store:
   `{"path": "project-id/entity/id/file.jpg", "pathDark": "...", "alt": "...", "width": 800, "height": 600, "focalPoint": {"x": 0.5, "y": 0.3}}`.
   Required: `path`. Optional: `pathDark`, `alt`, `width`, `height`, `focalPoint` (with `x`
   and `y`).

5. **4 enums**: Define all type-safe enumerations in `000-enums.sql`:
   - `question_type` (10 values): text, number, boolean, image, date, multipleText,
     singleChoiceOrdinal, singleChoiceCategorical, multipleChoiceCategorical, preferenceOrder
   - `entity_type` (4 values): candidate, organization, faction, alliance
   - `category_type` (2 values): info, opinion; `question_categories.category_type` is `NOT NULL DEFAULT 'opinion'` (migration `00030`)
   - `grant_scope_type` (4 values, in `000-enums.sql`): global, account, project, entity
   - `grant_role_type` (2 values, in `000-enums.sql`): admin, editor -- deliberately two and not
     three (`000-enums.sql:28`)
   - `grant_permission` (23 values, in `000-enums.sql`): the verbs `user_can` is written in,
     canonical in `162-IMPLEMENTATION-BRIEF.md` section 3.2. `scripts/assert-grant-permission-enum.mjs`
     holds the same list as a committed canon and reddens `lint:check` on drift.
   - `storage_verb` (2 values, in `000-enums.sql`): read, write
   - TODO: add test or type assertion ensuring DB enums stay in sync with data package
     TypeScript equivalents (ENTITY_TYPE, QUESTION_TYPE, QUESTION_CATEGORY_TYPE).

6. **External ID system**: `external_id` column on all 11 content tables, NOT NULL with a generated default on the four entity tables.
   - Composite unique partial index: `(project_id, external_id) WHERE external_id IS NOT NULL`.
   - Immutability trigger: once set, cannot change (NULL -> value allowed; value -> different
     value blocked; value -> NULL blocked).
   - Used by `bulk_import` for idempotent upsert matching.
   - Source: `apps/supabase/supabase/schema/500-external-id.sql`.

7. **Nominations CHECK constraint**: The nominations table uses separate FK columns
   (candidate_id, organization_id, faction_id, alliance_id) with a CHECK constraint enforcing
   exactly one is NOT NULL. A generated `entity_type` column derives from whichever FK is set.
   `parent_nomination_id` enables hierarchy. The `validate_nomination()` trigger enforces the
   nomination-shape rule, parent-child type rules and election/constituency/round consistency. Source:
   `011-validation-functions.sql` and `104-nominations.sql`.
   - **The nomination shape decides who may be nominated.** `elections.nomination_shape` is a
     `public.nomination_shape`: `organization_only`, `candidate_only`, `organization_list` or
     `organization_list_and_independents`, the last being the column's default.
     `public.nomination_shape_rule(shape, entity_type)` is the matrix, stated ONCE in SQL: it answers a
     member of the enum `public.nomination_admission` (`admitted`, `parent_required` or `refused`), so a
     misspelt literal compared with it raises `22P02`, and NULL for a pair it does not name, which every
     caller treats as a refusal. A function that needs the answer asks it, never a copy. The TypeScript
     statement of the same matrix is `isNominableInShape` / `allowedParentTypes` in `@openvaa/data`
     (the data skill), and `packages/data/README.md` § _Nomination rules: the data model and the
     database_ compares the two.
   - **The row rule.** `validate_nomination` refuses, on INSERT and UPDATE and for every writer (the
     service role and `bulk_import` included), a row whose entity type its election's nomination shape does not
     admit: `Nomination shape refused: …`, SQLSTATE `23514`. Changing an election's nomination shape re-checks
     nothing; a later write of a row the new shape refuses is refused.
   - **The constituency rule.** `validate_nomination` also refuses, for every writer, a row whose
     constituency no constituency group of its election holds (`election_constituency_groups` joined to
     `constituency_group_constituencies`): `Nomination constituency <id> is no constituency of its
     election <id>`, SQLSTATE `23514`. It judges every INSERT and an UPDATE that changes `election_id` or
     `constituency_id`; a stored row that stays where it is is not judged again, so it can still be
     edited after its constituency is unlinked. A writer links an election to its constituencies before
     it inserts a nomination there (`bulk_import`'s link keys, Service Patterns § 2).
     `54-nomination-constituency-rule.test.sql` pins it.
   - **The end-of-transaction rule.** `validate_nomination_parent_required` is the schema's one
     CONSTRAINT TRIGGER, named as its function and `DEFERRABLE INITIALLY DEFERRED`: where the matrix
     answers `parent_required` (a candidate in an `organization_list` election), the row must, when the
     transaction ends, have a parent nomination or ask for one, as
     `public.nomination_requests_parent(custom_data)` answers (`requestedParentOrganization` in
     `custom_data`): `Nomination parent required: …`,
     `23514`. Deferred so that a writer may insert the candidate's row, then its party's, then link
     them. Its function re-reads the row by id and never judges the row the queued event carries.
   - **Forcing the deferred rule.** A function that must report that refusal inside its own call runs
     `SET CONSTRAINTS public.validate_nomination_parent_required IMMEDIATE;` and then
     `SET CONSTRAINTS public.validate_nomination_parent_required DEFERRED;` before it returns. The second
     statement is not optional: while the constraint is immediate, a candidate's row without a parent is
     refused at its own statement. In a pgTAP file, which never commits, the rule does not fire by
     itself: assert it through `set_entity_nominations`, or with `SET CONSTRAINTS ALL IMMEDIATE` inside
     the asserted statement, and leave no statement in the mode IMMEDIATE.
   - `custom_data.requestedParentOrganization` holds the typed name of a parent that is not in the
     system, a party for a candidate and an alliance for an organization. A row that carries it cannot
     be confirmed (`enforce_nomination_confirmation`, rule 1, which asks the same
     `nomination_requests_parent`, and which is judged before an edit turns the
     confirmation off — so an UPDATE that adds the key to a confirmed row must state `confirmed` false
     in the same statement, as `set_entity_nominations` does).
   - **A nomination is confirmed only under a confirmed parent** (`enforce_nomination_confirmation`, rule 3,
     for every writer, the service role included): the parent nomination and its entity must both be
     confirmed (`private.nomination_ready`), so everything above a confirmed nomination is confirmed.
     Confirming under another parent is `OV018`; moving a confirmed one there unconfirms it. The AFTER
     triggers of `unconfirm_nominations_under` on nominations, organizations, factions and alliances take
     the confirmation away from what is under a row that loses its own; confirming it again restores
     nothing below. A caller without `nomination.confirm` cannot edit a confirmed nomination with
     confirmed ones under it (`OV019`). `99m-confirmed-parents.test.sql` pins all of it. In a seed or an
     import, write parents first and confirmed.

8. **Trigger conventions**: Follow these naming patterns:
   - `set_updated_at` on all content tables (BEFORE UPDATE)
   - `validate_answers_jsonb` on candidates and organizations (BEFORE INSERT OR UPDATE)
   - `enforce_external_id_immutability` on all 11 content tables (BEFORE UPDATE)
   - `validate_nomination`, `enforce_nomination_entity_columns` and `enforce_nomination_confirmation`
     on nominations (BEFORE INSERT OR UPDATE), and the constraint trigger `validate_nomination_parent_required`
     (AFTER INSERT OR UPDATE, deferred to the end of the transaction; § 7)
   - `validate_question_type_change` on questions (BEFORE UPDATE)
   - `validate_question_category_project` on questions (BEFORE INSERT OR UPDATE OF category_id,
     project_id) and question_categories (BEFORE UPDATE OF project_id)
   - `enforce_row_version` on the nine content tables an admin edits (elections, constituency_groups,
     constituencies, organizations, candidates, factions, alliances, question_categories, questions;
     BEFORE UPDATE OF updated_at; the name
     sorts before `set_updated_at`, so it compares the written version before the new one is stored)
   - `enforce_entity_immutability` on the four entity tables (BEFORE UPDATE OF the protected columns and
     `confirmed`). Registered with the columns it protects: `first_name`, `last_name`, `short_name` on
     `candidates`; `name`, `short_name` on `organizations`, `factions` and `alliances`. A change to
     `confirmed` needs `entity.confirm`; a change to a protected column of a row that was already
     confirmed needs `entity.edit_immutable`. It binds the `authenticated` role alone, so a service-role
     write is not refused. `19-entity-immutability.test.sql`.
   - `validate_entity_color` on the four entity tables (BEFORE INSERT OR UPDATE OF color) and
     `validate_entity_type_list` on `question_categories` and `questions` (BEFORE INSERT OR UPDATE OF
     entity_type). Both are SECURITY INVOKER with `search_path = ''`, read no role and no grant, and so
     bind every writer, the service role and `bulk_import` included. `entity_type` on those two tables is
     a filter list: null or an empty array addresses every entity type, any other value is a JSON array
     of `entity_type` enum values. `40-entity-type-list.test.sql`, `41-entity-color.test.sql`.
   - All three functions are in `011-validation-functions.sql`.
   - Storage cleanup triggers, all in `400-storage.sql`: `cleanup_storage_on_delete` (AFTER DELETE,
     ten tables), `cleanup_image_on_update` (BEFORE UPDATE, ten tables) and
     `cleanup_answer_files_on_update` (BEFORE UPDATE, `candidates` and `organizations`). Each deletes
     through `delete_storage_object()`, which sends ONE object per call via `net.http_delete` on
     `/storage/v1/object/{bucket}/{path}`; pg_net sends only after the transaction commits.
   - A path is deleted only if it matches the upload-convention whitelist
     (`<uuid>/<table>/<uuid>/<uuid>.<ext>` in `public-assets`/`private-assets`), lies in the row's own
     folder `<project_id>/<table>/<id>/`, and is no longer referenced by the new row
     (`referenced_storage_paths (to_jsonb (NEW))`) -- 162.1 D-20. Stored paths are written by the
     entity's editor, so all three limits are load-bearing.
   - Deleting a project is one step of its own: its `cleanup_storage_on_delete` trigger asks for every
     object in the project's folder, whatever its name, and the entity triggers stand aside for rows its
     cascade deletes. The daily `pg_cron` job in `600-scheduled-clean-up.sql` asks again for what is left.
     `99n-deleted-project-clean-up.test.sql`.
   - Its `note_users_on_delete` trigger (BEFORE DELETE, while the grants still exist) notes the project's
     people in `private.user_removals`; a daily job deletes from `auth.users` those still without a grant
     or an open invitation 30 days later. `309-user-removals.sql`, `99o-left-over-accounts.test.sql`.
   - Source: individual schema files; cleanup triggers in `400-storage.sql`.

9. **Indexing strategy**: Add these indexes for every new content table:
   - B-tree on `project_id` (tenant isolation queries)
   - B-tree on any FK columns (account_id, organization_id, category_id, parent_id)
   - Composite unique partial index on `(project_id, external_id) WHERE external_id IS NOT NULL`

## RLS and Auth Patterns

Full inventory: `.claude/skills/database/rls-policy-map.md`, derived from the applied database.

1. **The grant model, and no other decides authority.** A grant is a row of `public.grants`:
   `(user_id, scope, target_type, target_id, role)`. The eight user types of
   `162-IMPLEMENTATION-BRIEF.md` section 3.1 are eight shapes of that row -- RootAdmin `(global, admin)`,
   AccountAdmin `(account, admin)`, ProjectAdmin `(project, admin)`, ProjectEditor `(project, editor)`,
   and the four entity editors `(entity, <type>, id, editor)`. Source:
   `apps/supabase/supabase/schema/300-auth-tables.sql`.
   - **An entity-scope grant carrying the `admin` role opens NOTHING.** The CHECK constraints admit the
     shape, the user-type mapping never produces it, and the matrix gives it the empty set. Never gate on
     a role name without a scope beside it.
   - **The one exception is a self-row table for a statement a user makes about themself.**
     `public.terms_of_use_acceptances` (`304-terms-of-use-acceptances.sql`) records a user's acceptance of
     a project's terms of use: its two policies are keyed on `user_id = (SELECT auth.uid())` and ask no
     grant, and an acceptance gives no authority. It lifts one refusal: `enforce_terms_of_use_accepted`
     refuses an editor's write before it with `OV026`. Columns, keys and privileges are
     in `schema-reference.md`; the policies, the linter exemption and the pgTAP census of the table's
     readers are in `rls-policy-map.md` § _The one table outside the grant model_.

2. **JWT claims via Access Token Hook**: `custom_access_token_hook(event jsonb)` in
   `301-auth-functions.sql` runs on every token refresh/issue. It projects `public.grants` and injects
   `{"grants": [{"scope": "...", "target_type": "...", "target_id": "...", "role": "..."}]}` into the JWT
   claims. Configured in `config.toml` under `[auth.hook.custom_access_token]`. **No row-level-security
   decision reads the claim**: `user_can` and `user_has_account_grant` read the caller's rows of
   `public.grants` for `(SELECT auth.uid())`, so a grant counts from the moment it is written and a
   deleted grant is denied at once, for the next read and the next write made with the same token. **A
   connected program's token is the exception**: one with a `client_id` gets the role and the audience
   `connected_program` and an empty `grants` claim, and `user_can` answers it only for a project the user
   chose for the program that has the feature `connected_programs` on, never at account or global scope,
   and answers no when the user owes a second factor and allowed the program without one
   (`schema-reference.md`, `program_access`). The
   claim is written for the frontend's app-entry gates only (`apps/frontend/src/lib/auth/roles.ts`),
   which decide which app a signed-in user is shown, so a session is still refreshed after a claim.
   The second hook, `send_email_hook(event jsonb)` in the same file, takes every mail the auth service
   would send and sends none (`[auth.hook.send_email]`): the application's mails are sent by
   `account-access` alone. Only `supabase_auth_admin` may execute it, because its event holds an
   address and a token. `07-rpc-security.test.sql` § 8d censuses the functions of `public` that
   `supabase_auth_admin` can execute and no API role can: exactly the two hooks. `[auth]` keys and hook
   tables are served only after `yarn db:stop` and `yarn db:start`; a reset does not serve them.

3. **`public.grants` isolation**: only `supabase_auth_admin` and `service_role` reach the table --
   `auth_admin_read_grants` and `service_role_manage_grants` are its only two policies, and
   `authenticated` / `anon` are REVOKEd. The two authority functions read it as SECURITY DEFINER, keyed
   on `(SELECT auth.uid())`, and no policy on the table reads it, so there is no circular RLS. No index is
   added for that read: the unique key `grants_user_scope_target_role_key` leads with `user_id`. Source:
   `300-auth-tables.sql`.

4. **One authority function.** `public.user_can(scope, target_id, permission, target_type)` is the single place the
   role x permission matrix is encoded, delegating to `public.grant_role_permissions`. It reads the
   caller's rows of `public.grants` for `(SELECT auth.uid())`, never the token's claim, and resolves them
   DOWNWARD: `global` answers for every account, `account` for every project it owns, `project` for every
   entity in it, and `entity` for that entity and -- through `is_child_nominee` -- its child nominees.
   - **At entity scope the entity is named by its type and id together**, because the four entity tables
     have independent primary keys and a project admin chooses an inserted entity's `id`: one uuid can name
     a candidate in one project and an organization in another. A NULL `target_type` denies at entity
     scope, an entity grant reaches only the entity of its own `target_type`, and every hop resolves the
     pair (`private.entity_project_id(entity_type, uuid)`, `private.is_child_nominee(parent_type,
     parent_id, child_type, child_id)`). Every entity-scope call passes the type; at every other scope
     `target_type` defaults to NULL, so project-scope RPC callers pass three arguments.
     `33-entity-type-collision.test.sql` is the negative control. `get_entity_basic_data(entity_type,
     uuid)` probes only the named table.
   Named `SECURITY DEFINER` helpers a policy may reach INSTEAD of `user_can`, each the single definition
   of one question:
   - `user_has_account_grant(account_id)`: grant EXISTENCE, which `user_can` cannot express because
     `user_can` takes a permission. The `accounts` read asks this. It reads the caller's rows of
     `public.grants`, as `user_can` does.
   - `project_open_for_voters(project_id)` and `entity_has_confirmed_nomination(type, id, project_id)`:
     the two anon visibility sub-rules, the second needing nothing of what is above the nomination,
     since a confirmed one stands only under confirmed ones (§ 7). Beside the first, `project_default_locale(project_id)` answers the
     project's `default_locale` to anon and authenticated (NULL for a missing project, whether or not the
     project is open): the frontend's one source of the project's default locale, since anon cannot read
     `public.projects`. No policy calls it.
   - `project_for_host(host)` (`306-project-domains.sql`): the one lookup from a request's host to its
     project, for anon and authenticated, since anon cannot read `public.project_domains`. It trims and
     lower-cases its argument and strips the port and trailing dots itself. NULL alike for an unknown
     host, an unverified host and a host of an archived project; a suspended project still resolves.
     No policy calls it. `85-project-domains.test.sql`.
   - `private.require_project_permission(function, project_id, permission, on_account)`
     (`510-tenancy-rpcs.sql`, SECURITY DEFINER, executable by `authenticated`): the one statement of "authority before
     existence" for a definer function that acts on a named project. `42501` without the permission on the
     project (on its account with `on_account`), `P0002` for a missing project only to a global holder.
     `set_project_status`, `set_project_features`, `set_project_locales`, `project_features` and
     `admin_project_people` ask it; a new project function asks it instead of writing the check.
   - `set_project_status(project_id, status)` (`510-tenancy-rpcs.sql`): the one writer of
     `projects.status` for an API role, since the column is outside every column grant. `42501`
     unless the caller holds `account.manage_projects` on the project's account; a project that does
     not exist is `P0002` only for a holder of that permission at global scope and `42501` for
     everyone else, so it is no existence oracle; `22023` for a NULL argument. Every transition is
     allowed. Executable by `authenticated`, not by `anon`. `87-project-status.test.sql`.
   - `set_project_features(project_id, features)` (`512-project-settings-rpcs.sql`): the one writer of
     `projects.features` for an API role, under the same authority as `set_project_status`
     (`account.manage_projects` on the project's account, so not a project admin; `P0002` only to a
     global holder; `22023` for a NULL project id); a NULL list resets to the deployment default, a
     malformed list is `23514`. `project_features(project_id)` answers the stored list, else
     `deployment_settings.default_features`, to a holder of `project.read_entities` (not an entity editor).
     Each executable by `authenticated` alone. `93-project-features.test.sql`.
   - `set_project_locales(project_id, locales, default_locale)` (`512-project-settings-rpcs.sql`): the
     only writer of `projects.locales` after a project's creation, since the column is outside every
     column grant; it writes `locales` and `default_locale` together and nothing else, so a
     localized value in a removed locale is kept, hidden. `42501` unless the caller holds
     `project.edit_project_settings` on the project (its admins, its account's admins, a global admin;
     not a project editor); `P0002` only to a global holder; `22023` for a NULL project or default;
     `23514` for a list `projects_locales_check` refuses; a NULL list offers every supported locale.
     Executable by `authenticated` alone. `project_locale_settings(project_id)` answers
     `{defaultLocale, locales}` (a JSON null `locales` for no subset; SQL NULL for a missing project) to
     anon, authenticated and the service role. Each change of either column, a direct `default_locale`
     UPDATE included, is a `project.locales` audit row. `96-project-locales.test.sql`.
   - The admin contact and the opt-in (`512-project-settings-rpcs.sql`, `112-admin-contact-opt-ins.sql`):
     the project's public contact is its explicit `settings.admin.email`, answered by
     `project_admin_contact(project_id)` (anon, authenticated, service role; NULL when absent or
     malformed, so the caller falls back to the static `admin.email`). A project admin's opt-in
     (`set_admin_contact_opt_in(project_id, opt_in)`, direct `(project, admin)` grant only, audited as
     `contact.opt_in`) makes them a recipient of the project's support notifications and never
     publishes their address: `private.project_contact_recipients(project_id)` is the only reader of an
     admin's address, callable by the owner's definer code alone, and no public answer returns it. The
     opt-in ends with the admin's last direct admin grant on the project, deleted or updated away
     (trigger `end_admin_contact_opt_in` on `public.grants`). The opt-in has no UI; the admin writer's adapter
     method is its only caller. `94-admin-contact.test.sql`.
   - `create_project(account_id, name, default_locale, locales, subdomain)` (`510-tenancy-rpcs.sql`):
     how an account admin or a global admin creates a project. `42501` unless the caller holds
     `account.manage_projects` on the account, asked before existence, so an account that does not
     exist is `P0002` only for a global holder. It writes nothing itself: one call of
     `private.project_create` with a new id seeds the `projects` row (closed to voters, `active`),
     its `app_settings` row holding only the deployment's `default_served_entity_types`, and, with a
     subdomain, the primary host `<label>.<tenant zone>`. That function's refusals pass through:
     `22023` blank name, `23514` locale list (the database checks only the shape of a locale code),
     `23505` taken host, `OV101`/`OV102` label, `OV103` subdomain with no tenant zone. A NULL
     subdomain writes no host. `private.project_create` checks no authority and is executable by no
     API role; its other caller is the first-project step of the deployment bootstrap. `seed.sql`
     and dev-seed's `ensureProject` create their projects with table writes, without the RPC.
     `86-create-project.test.sql`.
   - `get_user_projects()` (`511-access-rpcs.sql`): the projects the caller's grants reach by
     `private.grant_reaches_project`, ordered by name, each with `project_id`, `account_id`, `name`,
     `status` (archived and suspended included), `default_locale`, `role` (the widest reaching grant,
     global > account > project > entity, admin > editor) and `permissions`, the verbs
     `user_can('project', <id>, <verb>)` answers true for, computed set-based (a global, account or
     project grant's whole row; an entity grant's `project.read_structure` only when its own row holds
     it) and pinned equal to `user_can` per identity in `89-user-projects.test.sql`. `[]` for a caller
     who reaches nothing. Executable by `authenticated` alone (anon and the service role have no caller).
   - `admin_project_people(project_id, scope, offset, limit)` (`511-access-rpcs.sql`): a project's
     own grants (its project-scope grants, admins included, and its entities' editor grants; never an
     entity admin's grant, which the matrix makes inert and no one revokes, nor an account
     or global grant that reaches it) with each holder's address, NULL on the placeholder domain, and
     its unclaimed invitations under the invitation read map (a project admin's promise only to a holder
     of `account.manage_admins` on the account), an expired one listed with `expired: true` because it
     still holds `invitations_email_target_key` until deleted; never a code hash, a pending address or a
     claimant.
     Gate: `project.manage_editors` on the project, so a project editor and an entity editor are
     `42501`; a project that does not exist is `P0002` only for a global holder; `22023` for a NULL
     project or a scope other than `project`/`entity`. `scope` filters both lists, `limit` is clamped
     to 1..200 (NULL 50), `offset` to 0 and up, and each list's `total` counts it before paging.
     Executable by `authenticated` alone. `90-project-people.test.sql`.
   - `admin_revoke_grant(project_id, grant_id)` (`511-access-rpcs.sql`): deletes one grant of the
     project (project-scope on it, or entity-scope on one of its entities) under the invitation insert
     map: an entity editor's grant with `project.edit_entities`, a project editor's with
     `project.manage_editors`, a project admin's with `account.manage_admins` on the account; any other
     shape is `42501` whoever asks. An account or global grant, or a grant of another project, is
     `P0002` for a holder of any arm's permission (`project.edit_entities`, `project.manage_editors`,
     `account.manage_admins` on the account) and `42501` for everyone else;
     `22023` for a NULL argument. `OV106` when the caller's own revoked grant was what authorised the
     call. Writes one `grant.revoke` audit row (actor, project, holder as subject, the grant's four
     columns as details), and for an entity grant also the `editor.detach` row on the entity that
     `admin_detach_entity_editor` writes. Executable by `authenticated` alone. `91-revoke-grant.test.sql`.
   - `admin_pending_tasks_across(project_ids, kind, search, offset, limit)` (`511-access-rpcs.sql`):
     one page of pending tasks over every project (`project_ids` NULL) or a list, computed by one
     query; the working set is the projects asked for where the caller holds `project.edit_entities`,
     and any other project, listed or not, contributes nothing and raises nothing. Reply
     `{ rows: [{ project_id, task }], total, projects: [{ id, name, default_locale, may_resolve_nominations, may_resolve_names }] }`,
     `task` being exactly an `admin_pending_tasks` row, ordered `sort_at, kind, id` across projects,
     `limit` clamped to 1..50. `22023` for an unknown kind, asked first. No election filter. Its page
     and `admin_pending_tasks`' (§ 12) come from one query, `private.pending_tasks_page`, and
     `92-pending-tasks-across.test.sql` pins the two equal per project (rows, order, total, every kind,
     a search, two offsets).
     Executable by `authenticated` alone.
   - `storage_path_can(scope, project, type, id, verb)` and `storage_path_is_public(project, type, id)`:
     the storage authority and visibility questions, asked of a PATH.
   - Source: `apps/supabase/supabase/schema/301-auth-functions.sql`, `302-rls.sql`, `400-storage.sql`.
   - **Policy-only hops live in the `private` schema** (162-REVIEW WR-01): `entity_project_id`,
     `is_child_nominee`, `entity_has_confirmed_nomination`, `nomination_entities_confirmed`,
     `election_project_id`, `constituency_group_project_id`, `project_contestant_editing`,
     `nomination_exists_in_contest`, `caller_nominated_in_contest`,
     `caller_unconfirmed_originated_count`, `question_category_is_draft` -- eleven, the census at the
     end of `07-rpc-security.test.sql` § 8d (`'11/0/11'`). `private.question_is_draft` sits beside
     them for the answer trigger (SECURITY DEFINER, empty search_path, the API roles keep EXECUTE,
     pinned in `07` too).
     `private.nomination_id_in_contest` lives beside them and is not policy-only:
     `private.parent_nomination_resolved` asks it, for both nomination writers, for the id of a parent's
     nomination the caller cannot read (no parent first, then the oldest, then the lowest id).
     Three more definer functions in `private` answer a fact about the caller rather than a policy
     question, and are executable by `authenticated` alone: `private.caller_password_set` and
     `private.caller_pending_email_taken`, both read by `get_caller_account_state`, and
     `private.caller_registered_organization`, read by `get_user_entities` (§ 9).
     A SECURITY DEFINER function in `public` is a PostgREST RPC endpoint, and these answer questions RLS
     refuses the caller. `private` is not an exposed schema; `anon`/`authenticated` keep USAGE + EXECUTE so
     policies (which run as the caller) can still call them. Always call them qualified (`private.x(...)`).
     `07-rpc-security.test.sql` § 8c holds three censuses of the definer functions left in `public`:
     twelve that `anon` can execute (`effective_contestant_editing`, `file_support_ticket`,
     `get_public_app_settings`, `project_admin_contact`, `project_default_locale`,
     `project_for_host`, `project_locale_settings`, `project_open_for_voters`, `storage_path_can`, `storage_path_is_public`, `user_can`,
     `user_has_account_grant`); for `authenticated`, the same twelve plus `admin_delete_support_tickets`, `admin_detach_entity_editor`,
     `admin_get_nomination_panel`, `admin_pending_tasks`, `admin_pending_tasks_across`, `admin_project_host`,
     `admin_project_people`, `admin_remove_editor_second_factor`, `admin_resolve_support_tickets`, `admin_revoke_grant`, `admin_support_tickets`,
     `admin_support_tickets_across`, `allow_program`, `claim_admin_invitations`, `claim_invitations`, `count_program_call`, `create_project`, `dismiss_contestant_notice`,
     `get_entity_basic_data`, `get_entity_nominations`, `get_nomination_parent_options`,
     `get_user_project_grants`, `get_user_projects`, `list_allowed_programs`, `list_program_projects`, `project_features`, `remove_allowed_program`, `request_entity_name_change`,
     `set_admin_contact_opt_in`, `set_project_features`, `set_project_locales` and `set_project_status`; and thirty-eight that `service_role` can
     execute and neither API role can (`access_caller_take`, `access_caller_take_central`,
     `admin_address_change_check`, `admin_announcement_start`, `admin_audit_record`,
     `admin_contestant_account`, `admin_contestant_ids`, `admin_contestant_page`, `admin_identifier_reveal`,
     `admin_link_request`, `admin_mailing_audience`, `admin_mailing_start`, `admin_recovery_link_release`, `admin_recovery_link_request`,
     `admin_request_notice_claim`, `delete_storage_object`, `email_confirmation_release`,
     `email_confirmation_request`, `email_invitation_hold`, `identity_account_find`,
     `identity_entity_find_or_create`, `identity_identifiers_store`, `identity_provider_entity_types`, the six `invitation_*` helpers, `mail_allowance`, `mail_allowance_left`,
     `mail_allowance_take`, `mailing_claim`, `mailing_record`,
     `purge_support_tickets`, `recovery_link_request` and the three
     `support_ticket_*` notification functions). Two of the six `invitation_*` helpers,
     `invitation_link_witness_open` and `invitation_link_witness`, are not in `schema/` or the migration:
     `apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql` installs them, with their table
     `private.invitation_link_witness`, into a test database only (`00z-invitation-link-witness.test.sql`
     for pgTAP, the E2E setup for an E2E run), so the census counts them there and a deployment holds
     neither.
     `identity_entity_find_or_create(p_user_id, p_project_id, p_entity_type, p_first_name, p_last_name, p_identity_metadata)`
     (every argument required, none defaulted) serialises an identity provider's first sign-ins of one
     user with `SELECT ... FOR UPDATE` on the user's row of `auth.users`, reads the user's row of
     `private.identity_registrations` for the project and the type under that lock, and answers `found`,
     `gone` or `created`, writing the registration, the entity and its editor grant in the same
     transaction for `created` only. Before anything is written it compares the account's stored
     `identity_match_value` with the one `p_identity_metadata` carries and refuses another value
     (`42501`, `the account is bound to another identity`). On every answer it merges
     `p_identity_metadata` (strings set, nulls removed; `{}` writes
     nothing) into the user's `raw_app_meta_data` under the same lock
     (`56-identity-entity-find-or-create.test.sql`). `private.identity_registrations` (primary key
     `user_id, project_id, entity_type`) is readable by no API role, the service role included.
     The censuses leave out trigger functions and
     `test_`-prefixed helpers. A new definer function in `public` reddens the first two when an API role
     can execute it, and the third when it is left to the service role, so it is added to one of them on
     purpose.
   - **The nomination writers' shared rules are SECURITY INVOKER functions in `private`**, not definer
     helpers, so the censuses above do not count them: `private.nomination_list_checked(jsonb, text,
     text)` (a JSON array of at most 1000 nominations, asked before any member is read),
     `private.nomination_object_checked(jsonb, entity_type, text, text)` (the shape of one object, with the
     white-space class, the trim and the 50- and 100-character caps; it answers the normalised object)
     and `private.parent_nomination_resolved(...)` (it refuses a parent that is no entity of the
     nomination's project, then answers the parent's nomination at the contest, inserting the bare,
     unconfirmed row as the caller where there is none). All three are in `503-entity-rpcs.sql` and take a
     message prefix and an item label, so each writer's messages keep its own words.
     `set_entity_nominations` and `create_invitations` ask all three, and no copy of their rules exists
     in SQL. Each carries its own `REVOKE ... FROM PUBLIC, anon` and `GRANT ... TO authenticated,
     service_role`: the blanket grant of `301-auth-functions.sql` reaches only the functions defined
     before it. A fourth, `private.nomination_parent_target(p_kind, p_stored_parent, p_stored_custom,
     p_requested_name)` (IMMUTABLE), answers the `parent_nomination_id` and `custom_data` a nomination
     is to hold for a parent of kind `keep`, `other`, `entity` or `none`, so both writers turn a parent
     into a row alike; each still resolves an `entity` parent through `parent_nomination_resolved`.
     `46-nomination-write-helpers.test.sql` pins all four.
   - `get_public_app_settings(project_id)` (`106-app-settings.sql`) is the one of them **no policy
     reaches**. The frontend adapter calls it when the caller can read no `app_settings` row of a
     project that is closed for voters, which is the normal state while contestants register, and the
     analytics relay reads the analytics values through it for every project, open or closed. It
     answers one `jsonb` object holding exactly eight settings values, `access.contestantApp`,
     `access.contestantEditing`, `contestantApp.servedEntityTypes`, `analytics.trackEvents`,
     `analytics.enabled`, `analytics.consentMode`, `analytics.visitIdMode` and `footer.showCredit`, each as stored when its
     shape is one the frontend's parse accepts and otherwise the string `"invalid"`; and a
     `customization` object holding exactly the ten branding members of the `customization` column,
     `theme`, `font`, `favicon`, `publisherLogo`, `publisherName`, `poster`, `contestantPoster`,
     `adminPoster`, `shareImage` and `partnerLogos`, each as stored when it is an object (the partner
     logos when they are an array; those and the six images also when it is a JSON null) and otherwise
     `"invalid"`, so the entry screens of a closed project can be branded and show its partner logos, and
     a link to it previews with its share image. The translation overrides and the FAQ stay out: they may
     hold unpublished content. It answers the same all-null object
     for a project with no row, a project that declares nothing and an id that names no project.
     `anon_select_app_settings` is not widened by it. A later anon-readable value is added as a member
     of that object, at its storage path, never as a second function.
     `effective_contestant_editing(project_id)` (301) beside it answers
     `private.project_contestant_editing`, the word the database applies whatever is stored.
     `38-get-public-app-settings.test.sql` pins the first, the key set at every level included, and
     `87-project-status.test.sql` the second.

5. **Standard 5-policy pattern** for project-scoped content tables:
   - `anon_select_{table}` -- USING (`project_open_for_voters(project_id)`) TO anon
   - `authenticated_select_{table}` -- USING (`user_can('project', project_id, 'project.read_structure')`
     OR `project_open_for_voters(project_id)`) TO authenticated
   - `admin_insert_{table}` -- WITH CHECK (`user_can('project', project_id, '<write member>')`) TO authenticated
   - `admin_update_{table}` -- USING + WITH CHECK (the same write member) TO authenticated
   - `admin_delete_{table}` -- USING (the same write member) TO authenticated
   - The write member is the one section 3.3 names for that table: `project.edit_structure` for elections,
     constituencies and constituency groups; `project.edit_questions` for questions and categories;
     `project.edit_entities` for the four entity tables; `project.edit_nominations` for nominations.
   - **The read member and the write member must differ.** Check 9001 in
     `apps/supabase/scripts/lint-schema.mjs` is an ERROR-level build gate over the whole estate that
     reddens when a table's read-permission set intersects its write-permission set, when a read policy
     and a write policy share a predicate, or when a policy reaches neither a permission literal nor a
     named mechanism helper. Its `SAME_PERMISSION_ALLOW` admits five intersections, each with its reason:
     `admin_jobs`, `invitations` (two members), and `questions` and `question_categories` on
     `project.edit_questions`, the editor arm through which a draft is read.
     Source: `apps/supabase/supabase/schema/302-rls.sql`.

6. **Special table policies**: not every table follows the standard pattern:
   - `accounts`: the SELECT asks `user_has_account_grant(id)` -- grant existence -- while the writes ask
     `account.edit_settings` at account scope. No `project_id` column.
   - `projects`: SELECT asks `project.read_structure` at project scope; UPDATE asks
     `project.edit_project_settings`; INSERT/DELETE ask `account.manage_projects` at account scope.
   - The four entity tables add an `entity_update_own_{table}` policy asking
     `user_can('entity', id, 'entity.edit_answers', '<the table's entity type>'::public.entity_type)`
     and, in USING and WITH CHECK, `private.project_contestant_editing(project_id) <> 'locked'` (contestant
     editing, below).
   - `nominations` carries three INSERT policies: `admin_insert_nominations`, `entity_insert_nominations`
     and `entity_insert_parent_nominations` (the provisional-parent path, with its guards), and two
     DELETE policies: `admin_delete_nominations` and `entity_delete_nominations`, the entity's own
     nomination, confirmed or not, under the member 'nomination.edit' on the entity. A provisional parent the caller created for another
     entity is not the caller's own; the foreign key on `parent_nomination_id` (NO ACTION) refuses the
     delete while a nomination is listed under the row.
   - **The parent policy pairs the row with the caller.** `entity_insert_parent_nominations` admits an
     organization's or an alliance's unconfirmed row to a caller that already holds, at that contest, a
     nomination of a type that stands under it: `private.caller_nominated_in_contest` takes the caller
     types as its fifth argument, `{candidate, faction}` for an organization's row and `{organization}`
     for an alliance's. All four entity editor roles hold `nomination.create_parent`. The cap of 10
     unconfirmed originated parent nominations is by user (`created_by`) and counts rows the caller
     inserted for an organization or an alliance it edits itself.
   - **Contestant editing is one app setting.** `access.contestantEditing` in the project's
     `app_settings` row is `'open'` (the default), `'nominationsLocked'` or `'locked'`, read by
     `private.project_contestant_editing(project_id)`: the stored word, `'open'` for no row, no key and
     any value that is not one of the three words as a JSON string, and `'locked'` for an id that names no
     project. **The lifecycle status overrides the settings**: for a project whose `projects.status`
     is not `active` (`suspended` or `archived`), `project_open_for_voters` answers false whatever
     `open_for_voters` says, `private.project_contestant_editing` answers `'locked'`,
     `private.project_contestant_app_closed` answers true, and `storage_path_can` refuses an
     entity-scope write (it reads the status inline, as it reads the setting). So anon reads nothing
     of the project, the entity's own editor writes nothing (`OV002`), no invitation is honoured and
     the identity provider registers no one, while project-scope writers still write. A status change
     never writes `open_for_voters`. `87-project-status.test.sql`. The key is parsed in one place, the IMMUTABLE invoker helper
     `private.contestant_editing_in(settings)` (`106-app-settings.sql`), which every reader of it asks. The row is written under `project.edit_app_settings`, which ProjectEditor holds, so a
     project editor can lock and unlock. `@openvaa/app-shared` reads the same key
     (`getContestantEditing`, `CONTESTANT_EDITING`).
     - **`'nominationsLocked'` and `'locked'` stop an entity's nominations.** `entity_insert_nominations`,
       `entity_insert_parent_nominations`, `entity_update_nominations` and `entity_delete_nominations`
       each ask `= 'open'`; `set_entity_nominations` refuses a caller without
       `project.edit_nominations` on the project before it reads the set: with `OV006` and
       `set_entity_nominations: nominations are locked in this project` under `'nominationsLocked'`,
       with `OV002` and `set_entity_nominations: editing is locked in this project` under `'locked'`.
     - **`'locked'` stops every entity-scope write.** The four `entity_update_own_*` policies ask
       `<> 'locked'`; `storage_path_can` refuses an entity-scope write, reading the key through the invoker
       helper `private.contestant_editing_in`, so no second definer call is nested in it; `upsert_answers` refuses a caller without
       `project.edit_entities` on the project with `OV002` and `upsert_answers: answers are locked in
       this project`, so the data writer can tell the lock from a row it may not write by the code; and
       `private.registration_mode_allowed_in` allows no registration, so no open candidate or
       organization invitation is valid, earns a link or is claimed while it holds (§ 10).
     - **Project grant holders pass it**: no admin, project-scope or storage project-scope policy reads
       it, so a project editor and a project admin keep editing answers, profiles, nominations and files
       whatever it says. `55-answers-lock.test.sql` asserts both sides on every site, and
       `23-nominations-write.test.sql` § 10 holds the helper's truth table.
   - `feedback`: anon and authenticated INSERT WITH CHECK (true) -- submission is open by design; the
     read and delete sides ask `feedback.read` / `feedback.manage`.
   - Join tables (`constituency_group_constituencies`, `election_constituency_groups`): SELECT delegates
     to the parent `constituency_groups` row through an EXISTS; INSERT/DELETE ask
     `project.edit_structure` through `constituency_group_project_id` / `election_project_id`.

6b. **Never nest a `SECURITY DEFINER` call inside another.** Such a function can never be inlined by the
   planner, so a composition calling two of them pays the per-row cost at depth 2. Measured on the entity
   SELECT path: 271.9 ms anon / 351.9 ms authenticated nested, against 39.4 / 30.0 for the two helpers
   called directly from each policy qual. The eight entity SELECT policies therefore ASSEMBLE the
   visibility rule rather than composing it, and that duplication is guarded -- relatively and absolutely
   -- by `25-matrix-conformance.test.sql` section 5.

7. **Scalar subquery optimization**: ALWAYS use `(SELECT auth.uid())` and `(SELECT auth.jwt())`
   in RLS policies -- wrapping in a subselect makes the planner evaluate them once per query
   instead of once per row. ALWAYS specify `TO anon` or `TO authenticated` on every policy --
   never omit the role target.

8. **Column-level restrictions**: REVOKE table-level UPDATE from authenticated, then GRANT
   UPDATE only on allowed columns. Applies to:
   - `candidates`: protected columns are project_id, external_id, id, sort_order, created_at.
   - `organizations`: protected columns are project_id, external_id, id, sort_order, created_at.
   - `updated_at` is granted on the four entity tables, so that an update can name the version it
     replaces; `enforce_row_version` refuses any other value.
   - Admin operations needing protected columns use `service_role` via Edge Functions, which
     bypasses column-level grants.
   - A column grant is one global pair per role and cannot depend on the row. The name columns,
     `short_name` and `confirmed` are therefore in the entity tables' grants and guarded by the trigger
     `enforce_entity_immutability` (Schema Conventions § 8): a confirmed entity's name columns and
     `short_name` are frozen for its own editor.
   - Source: `apps/supabase/supabase/schema/303-column-grants.sql`.

9. **Which entities are mine: the grant is the only link from an auth user to an entity.** No entity
   table carries an auth user id column; an identity is linked to a candidate or an organization by an
   `(entity, <type>, <id>, editor)` row in `public.grants` and by nothing else. One user may hold
   several such rows in one project.
   - `get_user_entities(p_project_id)` lists them. It returns ONE `jsonb` object whose `entities`
     array holds one entry per candidate and per organization the caller edits in that project, each
     with the card fields (`entity_type`, `id`, `first_name` and `last_name` or `name`, `short_name`,
     `image`, `color`, `confirmed`), candidates first and each type by id. A caller with no entity
     still gets one row, with an empty array. Factions and alliances have no arm. Beside `entities`
     the object holds `organization` only when the caller's identity registered an organization in the
     project through an identity provider: its id, as `private.caller_registered_organization(p_project_id)`
     reads it from `private.identity_registrations` for `auth.uid()`, whether or not the caller still
     edits it (`503-entity-rpcs.sql`, SECURITY DEFINER, `authenticated` alone).
   - `get_caller_account_state()` answers the facts about the caller's own account, one `jsonb` object
     of exactly two keys: `password_set`, whether the caller's own account holds a password, answered by
     `private.caller_password_set()`, and `pending_email_taken`, whether the address the caller's own
     account is changing to (`auth.users.email_change`, non-empty) is already another account's address,
     the pending address trimmed and lower-cased, the other account's address as `lower(email)` under
     the nil instance id (the auth service's indexed form), answered by `private.caller_pending_email_taken()` (false with no
     pending address and with no caller). It is SECURITY INVOKER and `authenticated` alone may execute
     it; the two helpers are in `301-auth-functions.sql`, SECURITY DEFINER with an empty search_path,
     executable by `authenticated` alone, and take no argument, so neither says anything about an
     address or an account the caller merely names. The set-password gates of the Contestant App and
     the Admin App read `password_set`; `36-entity-identity.test.sql` pins both functions.
   - `get_entity_user_data(p_project_id, p_entity_type, p_entity_id)` returns the editable row of one
     such entity, `confirmed` and `updated_at` included, at most one row. It also answers a holder of
     `project.edit_entities` on `p_project_id` (a global, account or project admin or a project editor,
     acting as the contestant, § 11) for an entity that lies in that project. For an entity that is
     neither the caller's nor of a project it holds that permission on, a type that does not match the
     id, another project's entity and an id that does not exist it returns NO ROW. Neither function
     raises, so neither tells "not yours" from "does not exist".
   - `get_entity_nominations(p_project_id, p_entity_type, p_entity_id)` returns the nominations of
     one such candidate or organization, confirmed or not, as ONE `jsonb` array ordered by
     `sort_order` (nulls last) and then `id`. Each element is an allow-list built key by key: `id`,
     `election_id`, `election_name`, `constituency_id`, `constituency_name`, `election_round`,
     `election_symbol`, `confirmed`, `custom_data`, `updated_at`, `writable` and `parent` -- `writable`
     is `private.nomination_writable(n, e, entity_type)`, whether `set_entity_nominations` may write the
     nomination (the election's current round, null read as 1, and a nomination shape that answers
     `admitted` or `parent_required` for the entity's type), stated once so a client never re-derives it;
     `parent` is a JSON null, or exactly
     `entity_type`, `entity_id`, `name` and `short_name` of the entity the parent nomination nominates. The two
     names and the parent's are the localized columns as stored. **An empty array means "your entity
     has no nomination"; `NULL` means "no such entity for you"** -- a NULL parameter, a faction or an
     alliance (refused even to its own editor), another user's entity that lies in no project where the
     caller holds `project.edit_nominations`, another project's, an id that does not exist. It never raises. It is a SECURITY DEFINER function, as the parent-options read below is and the
     first two reads are not
     (`LANGUAGE plpgsql`, `STABLE`, `search_path = ''`, EXECUTE for `authenticated` only), because a
     parent may be a row the caller's own SELECT policies refuse. Its gate, asked before any read,
     admits two callers: the entity's editor, through the same `private.caller_entity_ids` lookup, and
     a holder of `project.edit_nominations` on `p_project_id` when
     `private.entity_project_id(type, id) = p_project_id` (an administrator acting as the contestant,
     § 11; another project's admin and an entity-scope `admin` grant are refused). The entity-scope
     `user_can` is not asked and the project-scope one takes no child-nominee hop, so the editor of a
     parent organization does not learn which other parties its candidate stands for.
     `42-entity-nominations.test.sql` pins it; the frontend's one caller is the data writer's
     `getEntityUserData({ loadNominations: true })`.
   - `get_nomination_parent_options(p_project_id, p_entity_type, p_entity_id, p_contests)` returns the
     entities one such candidate or organization may stand under: for a candidate every confirmed
     organization of the project, for an organization every alliance, confirmed or not. One `jsonb`
     array ordered by `sort_order` (nulls last) and then `id`; each element is an allow-list of `id`,
     `entity_type`, `name`, `short_name`, `color`, `image` and `nominated`, the last being those of the
     asked contests at which the option holds a nomination at the election's current round.
     `p_contests` is a JSON array of `{election_id, constituency_id}` objects, and its length is not
     bounded. `NULL`, never a raise, for a refused caller and for a malformed argument; an empty array
     says the project lists nothing the entity may name. SECURITY DEFINER with the same two-caller gate
     on the named entity as `get_entity_nominations`, so a holder of `project.edit_nominations` on the
     entity's own project is offered exactly the contestant's options and an admin of another project
     is refused.
     `44-nomination-parent-options.test.sql` pins it; the frontend's one caller is the data writer's
     `getNominationParentOptions`.
   - **The write: `set_entity_nominations(p_entity_type, p_entity_id, p_nominations, p_expected_versions)`.** The whole set
     of one candidate's or organization's nominations in one call, SECURITY INVOKER with
     `search_path = ''`, EXECUTE granted to `authenticated` by name (the catalogue also lists
     `service_role`, through Supabase's default privileges; `anon` is refused). It inserts what the
     set adds, updates what differs, deletes what the set leaves out and creates the nomination of a
     named parent that has none at the contest; all of it is stored or none. Keys of one object: `id`
     (absent for a new nomination; a JSON null is refused), `election_id`, `constituency_id` (with `id`, another value
     than the stored one is a move: a delete and an insert), `election_symbol` (trimmed, at most 50
     characters) and `parent`, one of `{"kind":"none"}`, `{"kind":"entity","entity_type","entity_id"}`,
     `{"kind":"other","name"}` (trimmed, at most 100 characters) and `{"kind":"keep"}` (only with an
     `id`, not on a move). It answers `{"inserted","updated","deleted","unchanged","parents_created"}`.
     It asks `private.nomination_list_checked` for the array, `private.nomination_object_checked` for
     each object's shape before its own row checks, and `private.parent_nomination_resolved` for an
     `entity` parent (RLS and Auth Patterns § 4).
     - It writes the writable nominations: those of the entity the caller can read for which
       `private.nomination_writable` holds. A writable nomination that the set does not name is deleted;
       every other one is left alone, and an `id` that names one is refused.
     - `p_expected_versions` is required: a JSON object mapping the id of every writable nomination to
       its `updated_at`, as `get_entity_nominations` states both on the elements whose `writable` is
       true (`{}` for none); anything else is refused with `22023`. A writable nomination it does not
       name, an id it names that is no writable nomination, and a differing `updated_at` refuse the call
       with `OV003` and `set_entity_nominations: the nominations have changed since they were read`, so
       a set computed from an older read deletes nothing created since and writes back nothing changed
       since. More than 1000 keys are refused with `22023` before any key is read
       (`private.nomination_versions_checked`). The comparison reads without a lock, so every DELETE and
       UPDATE the call makes is also conditional on the `updated_at` it read: a shortfall on a row the
       caller still reads with another `updated_at` is the same `OV003`
       (`private.nomination_change_raised`), any other shortfall `42501`
       (`61-nomination-write-integrity.test.sql`, WINDOW, with planted interleaving triggers).
     - An entity may hold several nominations of one election, at different constituencies or under
       different parents, whatever its type. What bounds them is the uniqueness key
       `nominations_entity_parent_contest_key` (a second nomination of the entity under the same parent
       at the same contest, `23505`) and the contest rules of `validate_nomination`.
     - Its own refusals are `22023` (a malformed argument or object, the message beginning
       `set_entity_nominations: ` and naming `p_nominations[<index>]`), `42501` (no
       'nomination.edit' on the entity; a row that could not be written), `OV002`
       (`set_entity_nominations: editing is locked in this project` for a caller without
       `project.edit_nominations` on the project while contestant editing is `'locked'`) and `OV006`
       (`set_entity_nominations: nominations are locked in this project` for the same caller while it is
       `'nominationsLocked'`), both asked right after the first and before the set is read, `OV003` (the
       writable nominations as stored are not the ones read) and `OV005` (a removed or moved nomination
       has nominations listed under it, asked of the SECURITY DEFINER
       `private.nominations_listed_under(uuid[])` before the delete, so the parent foreign key never
       fires). An election of another project, a new or moved object at a constituency that is not its
       election's in the entity's project, and an `entity` parent of another project are refused with
       `22023` while the set is validated, before any write (file 61, EARLY). The guards' refusals pass
       through: `OV004` beginning `A caller may originate at most ` for the cap, `23514` for the two
       nomination-shape rules (and the constituency rule for every other writer).
     - **The refusal codes.** The refusals the frontend tells apart carry SQLSTATEs of class `OV`,
       which no PostgreSQL error uses: `OV001` the frozen name (`enforce_entity_immutability`), `OV002`
       contestant editing `'locked'` (`upsert_answers`, `update_entity_properties`,
       `set_entity_nominations`), `OV003` the changed writable nominations, `OV004` the pending-parent
       cap (`enforce_nomination_confirmation`), `OV005` listed-under, `OV006` contestant editing
       `'nominationsLocked'` (`set_entity_nominations`) and `OV007` the row changed since it was
       read (`upsert_answers`, `update_entity_properties`: raised only when the
       row the caller sees has another `updated_at`; the lock `OV002` is asked first, and any other
       refused write is `42501`; and the trigger `enforce_row_version` on the nine content
       tables an admin edits, BEFORE UPDATE OF updated_at, sorting before `set_updated_at`: a write
       that names `updated_at` must name the stored one, NULL is `22023`, and a writer that does not
       name it, `bulk_import` included, is not checked. A writer sends
       the exact `updated_at` string its read returned; a version passed through a JavaScript `Date` is a false `OV007` on
       every save, measured (`timestamptz` holds microseconds, `Date` milliseconds). PostgREST reports the trigger's SQLSTATE
       as `error.code` on a direct table `.update()` as it does for an RPC (probed in phase 245), so
       the admin writer maps it to `changed` with `isRefusal(error, 'rowChanged')`) <!-- skill-link-allow: error.code -->, and from the nomination review functions (item 12) `OV008` a request
       rejected or a provisional parent deleted where the election requires a parent, `OV009` a name-change
       request from an unconfirmed entity (`request_entity_name_change`) and `OV010` an `accept` that
       several parties match (`admin_nomination_actions`, answered per action as `ambiguous`), and
       `OV011` an answer to a draft question or to a question of a draft category
       (`validate_answers_jsonb`, for every writer; `REFUSAL_CODES.questionDraft`, which the data
       writer answers as `changed`, for an unsaved answer to a question made a draft since it was read), and `OV012` a question edit — of type,
       choices, ranking bounds or multiple-choice bounds — that would make a stored candidate or
       organization answer invalid (`validate_question_type_change`, for every writer; for
       multiple-choice bounds only an answer that fitted the old effective bounds counts), and `OV013`
       an order of the categories and questions built from a stale view: the set `admin_reorder_questions`
       is given differs from the stored one with the moves of `p_moved` applied, or the order its keys give is not the arrangement sent (enters `REFUSAL_CODES` as `questionSetChanged` with its
       first frontend caller). `admin_import_questions` raises `OV007` itself
       (`<kind> <external_id> changed since the preview`) when a version entry differs from the stored
       row, names a row the project lacks, or is null for a row that exists, and passes `OV012` through
       from the trigger. `OV014` is a constituency that would become its own ancestor (`validate_constituency_parent`,
       every writer) and `OV015` a change of the electoral structure that stored nominations contradict
       (`validate_nominations_held`, `validate_election_shape_change`; a signed-in user's statement only),
       with DETAIL `{"total", "ids"}` of at most 50 nomination ids. `OV016` is a nomination, or a parent, of a type
       the election's nomination shape does not admit (`admin_save_nomination`) and `OV017` an invitation in a
       registration mode the project does not allow for the type (`523-admin-invitation-rpcs.sql`). The
       frontend names them in `REFUSAL_CODES`, exported from
       `apps/frontend/src/lib/api/adapters/supabase/utils/refusalCodes.ts` (`OV007` as
       `REFUSAL_CODES.rowChanged`), and the data and admin writers match on the code alone, never on the message;
       each is asserted with `throws_ok(..., 'OV00n')`. A new refusal the app must recognise takes the
       next code.
     - **`OV020` to `OV023` are the content rules** (`532-content-rules.sql`), rules on what may be written
       beside who may write it, each asked by an AFTER trigger so that the permission, the row version and the
       value checks answer first. `OV020` changes what stored answers mean, or rewords an answered question,
       without the request header `x-openvaa-confirm: answers` (a connected program is refused the first with or
       without it, and may do the second, which its preview warned of); a scope that gains an election or a
       constituency the project does not have is `23503`; `OV021` publishes, or takes something
       from a published, question or category, with the JSON of the reasons as DETAIL, in the shape of
       `ReadinessReasonsSchema` of the frontend; `OV022` starts a job without the feature `llm`; `OV023` gives a
       project a locale outside `deployment_settings.supported_locales`, unchecked while that is NULL. The first
       three bind the role `authenticated` alone, so a seed or a service-role write is not refused; `OV023` binds
       everyone. `99y-content-rules.test.sql`. `OV024` binds a connected program alone: a change of a stored answer to an
       opinion question (`enforce_program_answers`, `533-program-changes.sql`). `OV025` binds everyone: an answer outside a
       limit of its question (`validate_answers_jsonb`), with the question's id and the limit's name as JSON in the DETAIL.
       `OV026` binds an entity's editor who has not accepted the
       project's terms of use (`private.enforce_terms_of_use_accepted`, `304-terms-of-use-acceptances.sql`), on the four entity
       tables, on nominations and in `request_entity_name_change`; `storage_path_can` answers false for the same caller.
       An organization with no name in the default locale still takes its names. `99zb-terms-before-saves.test.sql`.
       `OV027` binds everyone: the values of a `singleChoiceOrdinal` question's choices that do not all rise or all fall
       (`validate_question_choices`, `103-questions.sql`), checked on insert and when the type or the choices change, so a
       question stored with another order stays editable. A choice without a value is passed over.
       `99ze-question-moves-and-scales.test.sql`.
       `OV028` binds every writer, imports included: a question whose list of elections, election rounds, constituencies
       or entity types names something its category's list does not (`enforce_question_within_category` and
       `enforce_category_holds_questions`, `103-questions.sql`), judged on insert and when the category or a list
       changes, so a question stored outside its category stays editable until then.
       `99zf-question-within-category.test.sql`.
     - **The project-domain refusals take a block of their own, `OV101` to `OV104`**, all raised by the
       triggers of `public.project_domains` (`306-project-domains.sql`) for every writer: `OV101` a
       subdomain host that is not one lower-case DNS label under the tenant zone, `OV102` a reserved
       label (`www`, `admin`, `auth`, `api`, `origin`, `mail`, or an entry of
       `deployment_settings.reserved_subdomains`), `OV103` a subdomain host while the deployment has
       no tenant zone (`validate_project_domain`), and `OV104` the primary host demoted directly,
       moved away or deleted while its project has other hosts (`validate_project_domain`,
       `enforce_project_domain_primary`). No adapter maps them yet. `85-project-domains.test.sql`.
     - **`OV105` is a feedback row for an archived project**, raised by the `enforce_feedback_project`
       trigger of `public.feedback` (`107-feedback.sql`, SECURITY DEFINER) for every writer. A
       suspended project still takes feedback. No adapter maps it.
       `34-feedback-project-guard.test.sql`.
     - **`OV106` is a revocation of the grant that authorises it**, raised by `admin_revoke_grant`
       (`511-access-rpcs.sql`) when the revoked grant is the caller's own and the arm's authority
       question, asked again after the delete, is now false; the raise undoes the delete. A caller who
       also holds a wider grant covering the call keeps the authority and may drop the narrower one.
       Unreachable under today's matrix (no role revokes its own level), so
       `91-revoke-grant.test.sql` proves it with `grant_role_permissions` replaced inside its
       transaction. No adapter maps it yet.
     - **`OV108` to `OV111` and `OV114` belong to accounts**: a project over its account's `max_projects`
       (`OV108`), an archived one over its `max_archived_projects` (`OV111`) and a feature outside its
       `allowed_features` (`OV109`), all raised by `enforce_project_account_rules` on
       `public.projects` (`308-account-limits.sql`) for every writer, and a `set_up_account` key
       reused with other arguments (`OV110`, `524-account-rpcs.sql`), and a suspension that spares an account
       with a protected election (`OV114`, `suspend_account` with `p_spare_protected`). `99p-account-operations.test.sql`.
     - **`OV112` and `OV113` belong to plans**: more contestants than the project's limit, by an entity
       write or by a write of `app_settings.settings` that serves an entity type anew (`114-entitlements.sql`),
       and extras for a project without a plan (`set_project_extras`, `528-plan-rpcs.sql`).
       `99u-plans-and-limits.test.sql`.
     - **RLS refuses an UPDATE and a DELETE silently**, so the function reads the row count of each and
       raises `42501` on a shortfall. A function that writes under invoker rights and reports success
       must do the same.
       `admin_reorder_questions` does: before each of its two UPDATEs it counts the rows whose order key changes,
       and a smaller `ROW_COUNT` refuses the whole call (`83-admin-reorder-questions.test.sql` hides
       one question with a restrictive UPDATE policy to prove it). The comparison of the set reads plain
       SELECTs, not the locked rows: `SELECT … FOR UPDATE` applies the UPDATE policies, so a set read from
       the lock would turn an RLS-hidden row into a false `OV013` instead.
     - A row whose values did not change is not written and keeps its confirmation. Every UPDATE that
       writes the custom data states `confirmed` too: off where the custom data carries a requested
       name, as stored otherwise. It can never turn the confirmation on.
     - `entity` compares by the id `private.parent_nomination_resolved` answers through
       `private.nomination_id_in_contest`, so a caller that has not
       changed a stored parent sends `keep`; `entity` over a link to another nomination of the same
       party repoints the row and unconfirms it.
     - Bounded and held to the project: `p_nominations` holds at most 1000 objects, refused before any
       object is read (`set_entity_nominations: p_nominations holds more than 1000 nominations`), and a
       parent that is no entity of the entity's project, an id that names no entity included, is
       refused with `22023` (`set_entity_nominations: p_nominations[<i>] names a parent that is no
       entity of the nomination's project`) for every caller, a project admin included, while the set is
       validated and before any write.
     - Not enforced: the named parent is not held to the options of `get_nomination_parent_options` (an
       unconfirmed organization of the project is a valid parent, by the operator's ruling of 2026-12-01),
       two calls that create the same parent's nomination at once are not reconciled (the second is
       refused whole on `nominations_entity_parent_contest_key` and succeeds when made again; no test
       runs two calls in parallel), and a move leaves behind the parent's nomination an earlier call
       created at the old contest.
     - `43-set-entity-nominations.test.sql` pins it; the frontend's one caller is the data writer's
       `setEntityNominations`, which maps `OV003`, `OV005`, `OV004`, `OV002` and `OV006` to the named
       refusals `changed`, `hasCandidates`, `tooManyPending`, `answersLocked` and `nominationsLocked`. Its answer and property writes (`setAnswers` over `upsert_answers`, the property write over `update_entity_properties`), and the admin writer's `updateEntity` over the same `update_entity_properties`, map `OV007` to `changed`. The call is listed as scoped by identity in
       `scripts/assert-project-scoped-queries.mjs`: the function takes no project.
   - The first two are SECURITY INVOKER, `LANGUAGE sql`, with no parameter default, refused to `anon` by
     privilege. Both resolve the caller's own entities through
     `private.caller_entity_ids(p_project_id, p_entity_type)`, a SECURITY DEFINER helper in
     `301-auth-functions.sql` that reads `public.grants` for `user_id = auth.uid()`,
     `scope = 'entity'`, `role = 'editor'` and the requested type, keeping only entities in the
     requested project; `get_entity_user_data` asks the project-scope `user_can` for
     `project.edit_entities` beside it.
   - Only the `editor` role names an entity as the caller's: `get_user_entities` never asks `user_can`,
     which answers yes for project, account and global admins, and an entity-scope `admin` grant
     confers nothing. An admin with no editor grant is listed with nothing, though the one-entity
     reads answer it for an entity of a project it administers.
   - **For the entity's editor, an entity is listed exactly when the one-entity read returns it.** Both are "the table says the
     caller edits it" AND "the caller's row-level security admits the row", and row-level security
     reads the table too. So a grant written after the token was issued is listed, read and written at
     once, and a grant removed from the table stops being served at once: the token that still carries
     it reads no row of the entity and its next write is refused. `36-entity-identity.test.sql` pins
     both directions (its `RVK: ` rows).
   - Nothing at write time stops one user editing two candidates in one project.
   - `idx_grants_one_candidate_editor` (a UNIQUE partial index on `grants (target_id)` for
     candidate-editor rows, in `300-auth-tables.sql`) allows one editor per candidate. Organizations
     admit several editors.
   - The editor grant of an identity provider's entity is written by
     `identity_entity_find_or_create` (§ 4), in the transaction that creates the entity; no Edge
     Function writes a grant row.
   - The anon-exposure census in `36-entity-identity.test.sql` permits exactly one column holding an
     auth user id on a table anon can select: `nominations.created_by`. A new exposure turns it red;
     never widen the exemption list to make it pass.
   - `identity-callback` never asks which entities a user edits: one user may edit several, given
     by an administrator or claimed from invitations. It asks whether the one entity the identity
     registered is still its own, and creates it when there is none, in ONE call of
     `identity_entity_find_or_create` (§ 4): one transaction under the row lock of the user's
     `auth.users` row. The function reads the entity id the user's row of
     `private.identity_registrations` names for the project and the type, under that lock, and
     confirms it by the user's `(entity, <type>, <that id>, editor)` grant and the row in the entity
     table of that type, in the project. No registration: it writes the registration, the entity and
     its editor grant in the same transaction, so first sign-ins of one identity that arrive together
     make one entity, and no entity is ever left without its grant. A registration whose grant or row
     is gone: `gone`, which the Edge Function answers as `no_entity`,
     and nothing is created, so identifying again does not undo an administrator's removal.
     The answer is `{result, entity_id}` and nothing else. `findOrCreateOutcome`
     (`functions/identity-callback/ownEntity.ts`) reads it and throws
     (`ERR_ENTITY_RESOLVE_FAILED`) on any other shape, as the Edge Function does on a reported error.

10. **Invitations: a promise mirrors a grant, and the claim is the one function that fulfils it.**
    `public.invitations` (`apps/supabase/supabase/schema/305-invitations.sql`) holds one row per
    promised grant, in the four columns of `public.grants` and with their types, bound to exactly one
    of an email address and the hash of a code. Columns, constraints, indexes, privileges and every
    function's grantees are in `schema-reference.md`; the three policies are in `rls-policy-map.md`
    § _Invitations: the authority map_.
    - **The promise mirrors `grants`.** Same four columns, same two shape CHECKs, no foreign key on
      `target_id`; three more CHECKs admit only project and entity scope, a project-scope target that
      is the row's own project, and a shape whose `grant_role_permissions` is not empty. Account- and
      global-scope promises are refused for every role, the service role included.
    - **The authority map is the policy, written inline.** One policy per command; each arm asks
      `user_can` with a permission literal (`project.edit_entities`, `project.manage_editors`,
      `account.manage_admins`), because check 9001 and the enforcement census read the literals out of
      the policy text. Never move the map into a helper. `create_invitations` is SECURITY INVOKER and
      holds no rule of its own, so a direct insert and the function meet the same refusals.
    - **Server-only columns are filled by a trigger and a transaction-local setting.** `authenticated`
      holds INSERT on the promise, the address and the expiry only. `prepare_invitation` normalises
      the address and generates the code and its hash; the code itself travels to `create_invitations`
      through `openvaa.generated_invitation_code`, is returned once, and is stored nowhere. No API role
      can select `code_hash`, `pending_email` or `pending_email_at`, and nobody holds UPDATE: a row is
      immutable, and "claimed" is `claimed_at IS NOT NULL`.
    - **The duplicate rule is two unique indexes**: one OPEN promise per address per target per
      project whatever the role (`invitations_email_target_key`, NULLS NOT DISTINCT, `WHERE email IS
      NOT NULL AND claimed_at IS NULL`: a claimed row admits a new invitation), and one row per code
      hash per project, claimed or not (`invitations_code_hash_key`).
    - **`claim_invitations(p_project_id)` and `claim_admin_invitations()` are the two definer functions
      that write `grants` for a user.** `authenticated` alone may execute them, and both call the one body
      `private.claim_open_invitations(p_project_id, p_project_scope_only)`, which no API role may. The
      second names no project, for a sign-in on the central host: it claims the caller's project-scope
      invitations in every project not `archived` and leaves an entity invitation open
      (`99b-admin-flows-across-hosts.test.sql`). The body trusts the caller's own CONFIRMED address in
      the auth schema's users table (`auth.uid()`'s row), never the token's `email` claim, and takes no address, user
      id or invitation id. An account whose `raw_app_meta_data` names an `identity_provider` claims
      nothing, whatever its confirmed address: the identity provider created it, and its address does
      not decide who the person is (`39e-invitations-recovery-identity-provider.test.sql` § 24). It claims the open rows addressed to that address and the code rows bound
      to it, each row by itself: a candidate that already has an editor is skipped
      (`candidate_has_editor`) and stays open; an entity no longer in the row's project is skipped
      (`target_not_in_project`); a grant the caller already holds marks the row claimed without a
      second grant. It returns `{claimed, skipped}`; whether the account holds a password is
      `get_caller_account_state`'s answer (§ 9).
    - **The claim cannot know HOW an address was confirmed.** It is sound only while the auth service
      refuses public sign-up and confirms by mail: `config.toml` `[auth] enable_signup = false` and
      `[auth.email] enable_confirmations = true`, held locally by `yarn assert:auth-signup-closed`
      and the E2E project `auth-service-contract`. There is NO in-database guard; on a hosted project
      the dashboard is the control.
    - **A grant reaches a token only when one is issued.** Every entry point runs session, claim,
      refresh, then gates (`apps/frontend/src/lib/auth/sessionAdmission.ts` and the auth callback).
    - **The helpers behind `account-access` are in `public` and executable by `service_role` only**:
      `invitation_code_status`, `invitation_link_request`, `invitation_link_release`,
      `invitation_code_claimant_email`, `recovery_link_request`, `email_confirmation_request`,
      `email_confirmation_release` and `email_invitation_hold`, with the two witness functions
      `invitation_link_witness_open` and `invitation_link_witness` where the test-only
      `tests/fixtures/invitation-link-witness.psql` is installed (§ 4); `account-access` reads a
      missing witness function (PostgREST `PGRST202`, Postgres `42883`) as no witness. Each is SECURITY DEFINER and checks nothing about its caller, so EXECUTE
      is revoked from `PUBLIC`, `anon` and `authenticated` by name: published to an API role, the code
      check is a code oracle and the link request an account oracle that also writes.
    - **The registration-mode condition.** An open invitation for a candidate or an organization is
      honoured only under the mode its binding names (`code` for a row with a code hash, `email` for a
      row bound to an address), for its target type, as the project's stored
      `contestantApp.servedEntityTypes` allows. `private.invitation_mode_allowed(invitations)`
      (`506-invitation-rpcs.sql`) states it once and asks `private.registration_mode_allowed(project,
      type, mode)`, which reads the settings row and asks the IMMUTABLE rule
      `private.registration_mode_allowed_in(settings, type, mode)` (both in `301-auth-functions.sql`;
      false for a project with no row, and false for every type and mode while `access.contestantEditing`
      is `'locked'`). While the project's `access.contestantApp` is the JSON boolean `false`
      (`private.project_contestant_app_closed`), `invitation_mode_allowed` refuses every entity-scope
      row, of any type; a project-scope row, which leads to the Admin App, is allowed. Open is stated once by `private.invitation_is_open(invitations)`, and an open,
      allowed invitation addressed to an address by `private.email_holds_allowed_invitation(project,
      email)`, which the link and recovery requests ask. `invitation_code_status`, `invitation_link_request`,
      `recovery_link_request` and `claim_invitations` treat a refused row as absent (`unknown`; no
      address; neither claimed nor skipped). Project-scope, faction and alliance rows are not judged,
      claimed rows are never judged, and `create_invitations` does not ask. A project that stores no
      `servedEntityTypes` honours no candidate or organization invitation (the shipped default allows
      nothing; `seed.sql`'s default project serves candidates alone and allows them `email` and `code`):
      a pgTAP file with projects of its own writes the setting in its setup.
      `45-registration-mode-matrix.test.sql` is the rule's truth table, and
      `packages/app-shared/src/settings/contestantAppSettings.matrix.test.ts` holds the client's
      `isRegistrationModeAllowed` (`@openvaa/app-shared`) to the same table. The identity provider's
      entry asks the same rule through `public.identity_provider_entity_types(p_project_id)` (service
      role only): `candidate` and `organization`, in that order, where the project allows the mode
      `identity_provider` for the type, and an empty array while the Contestant App is off;
      `59-identity-provider-entry.test.sql` pins it and the closed app.
    - **`recovery_link_request(p_project_id, p_email)`** answers `{email, mail}` with `mail`
      `recovery` for a user with that confirmed address holding a grant that reaches the project
      (`private.email_holds_grant_in_project`, shared with `invitation_link_request`: a project-scope
      grant on the project, an entity-scope grant on one of its entities, any global-scope grant, or an
      account-scope grant on the project's account, whatever the role), `sign-in` for an
      address with no such user and an open, allowed invitation, and null otherwise. A non-null answer
      takes the address's `link:` and `link-address:` slots through `private.email_link_slots_take`, the
      same slots a link request takes, so
      the two requests are limited together and a later link of either kind stops an earlier unopened one; the caller sends
      exactly one mail of that kind or gives the slot back with `invitation_link_release`. It creates
      no account and binds no address.
    - **`admin_recovery_link_request(p_email)`** is the deployment-scope Admin App recovery, asked on
      the central host with no project: `{email, mail: 'recovery'}` for a confirmed address holding an
      Admin App grant shape (a `global` or `account` admin grant, or a `project` admin or editor grant
      on a project not `archived`), `{email, mail: 'sign-in'}` for an address with none and an open
      project-scope invitation in a project not `archived`, null otherwise. A non-null answer takes
      `link-central:<email_hash>` (one per 60 s) and the shared `link-address:` day slot;
      `admin_recovery_link_release(p_email)` deletes the `link-central:` slot of an address no mail went
      to. `access_caller_take_central(p_address)` is `access_caller_take` for a project-less request,
      keyed `caller:central:<bucket>`. Service role only; `99a-central-admin-recovery.test.sql` pins
      all three.
    - **Limits live in `private.access_throttle`**, taken through `private.access_throttle_take` (an
      advisory lock per key serialises concurrent takes), and are keyed on what a request is about: one
      mail per address per project per 60 s (`link:`), twenty mails per address per day in every
      project together (`link-address:`), one binding per code row per 60 s and five bindings to
      another address per code row per day (`code-bind:<invitation id>`), ten claimant look-ups per
      used code per 15 minutes, which only the code sign-in takes. With an open code the row is bound
      and its cooldown spent before the address's slots are asked, so what the code holder can observe
      does not depend on whether the typed address is invited or holds a grant. An unknown code is defended by its 60 bits alone; nothing counts
      those look-ups. The keys on a caller are `confirm:<user id>`, below, and
      `caller:<project id>:<address, the IPv4 address of an IPv4-mapped one, or the /64 of another IPv6
      address>`, which `access_caller_take`
      takes for the address the Edge Function read from `cf-connecting-ip`: `deployment_settings.access_caller_max`
      (30 by default) anonymous account-access operations per caller per project per ten minutes, trusted only when `deployment_settings.behind_cloudflare`
      is true, no row for an untrusted, absent or unparseable address or an unknown project, and each
      take, after its own slot, deletes the other `caller:` rows whose window has ended through
      `private.access_throttle_sweep`, which skips rows another transaction has locked (`FOR UPDATE SKIP
      LOCKED`), so two takes never wait on each other. Service role only; `59-access-caller-limit.test.sql`
      pins it. The feedback trigger `check_feedback_rate_limit` (107-feedback.sql) keeps its limit in
      the same table: five takes of `feedback:<client address>` per five minutes, then a sweep of the
      ended `feedback:` keys; `35-feedback-rate-limit-key.test.sql` pins it. No key holds an email address in
      clear: every email address enters a key through `private.email_hash` (sha256 hex of the address trimmed
      and lower-cased), and the `link:` key is stated once by `private.email_link_slot_key`. Deleting an
      invitation deletes its `link:`, `code-bind:` and `code:` keys (trigger `cleanup_access_throttle`,
      function `public.cleanup_access_throttle_on_delete`); deleting an entity deletes its entity-scope
      invitations (`cleanup_grants_on_delete`, which also deletes its grants).
    - **`email_confirmation_request(p_project_id, p_user_id, p_email)`** decides whether one
      address-confirmation mail may go to an address for a signed-in account. Neither slot is per
      project: a project the request names freely would hand a caller a fresh budget per project id. It
      answers false, writing nothing, unless `private.identity_registrations` holds a row of the user in
      `p_project_id` (written by `identity_entity_find_or_create` alone); then it takes the
      account's slot (`confirm:<user id>`, ten per 15 minutes, counted even when refused) and the
      address's slot (`confirm-address:<sha256 hex>`, one per 60 s), and answers true only when both
      were taken. The address's slot is not the link mails' `link:` slot: a change-of-address link
      neither stops nor is stopped by a sign-in or recovery link, so the two kinds are limited each on
      its own. The operation that sends that mail tells its caller whether the address is another
      account's, so the account's own slot keeps it from being a bulk address oracle. A null or blank
      argument answers false and writes nothing; it writes nothing but the two throttle rows, and
      `email_confirmation_release(p_email)` gives the address's slot back. Service role only;
      `48-email-confirmation-request.test.sql` pins both.
    - **`email_invitation_hold(p_project_id, p_email) -> text`** answers which hold an OPEN invitation
      of the project (`private.invitation_is_open`: `claimed_at IS NULL` and no `expires_at` or one in
      the future) has on the address, trimmed and lower-cased, as its `email` or its `pending_email`:
      `allowed` when at least one such row is one `private.invitation_mode_allowed` honours, `held` when
      such rows exist and none is honoured (its mode is off, or the Contestant App is closed for an
      entity row), `none` otherwise, a null argument and a blank address included; it writes nothing.
      It differs from `private.email_holds_allowed_invitation`, which reads `email` alone and answers
      only the first case. `confirm-address` asks it after `email_confirmation_request` has taken both
      slots and answers `invited` on `allowed` and `in-use` on `held`, so an identity provider's account,
      which claims no invitation, cannot take an invited address, and is pointed to the invitation only
      when the project would honour it. Service role only; `57-email-invitation-hold.test.sql` (`AOI: `)
      pins it.
    - **`create_invitations(p_project_id, p_invitations, p_confirm_entity)`: the call states the
      confirmation.** `p_confirm_entity` is required and has no DEFAULT, there is no two-argument form,
      and `NULL` is refused (`create_invitations: p_confirm_entity must be true or false`). `true`
      confirms each named entity of the batch (`confirmed = true`, as the caller, so
      `enforce_entity_immutability` asks `entity.confirm`; a candidate is named when both its names are
      non-blank, another type when its `name` has text); `false` confirms none; no call unconfirms an
      entity, and no item key overrides the call's value. `SupabaseAdminClient.createInvitations`
      (`@openvaa/dev-seed`) sends `true` unless told otherwise; the E2E admin client's `inviteByEmail`
      and every `invitationFlow` seeding step require the value. A confirmed entity with a confirmed
      nomination is public once its project opens and everything that nomination is under is confirmed too, whether or not anyone signed in, so an invitation
      changes what voters see only by what its call states. A direct insert into the table confirms
      nothing.
    - **The `nominations` key.** An entity-scope item for a candidate or an organization may carry
      `nominations`, a JSON array of at most 1000 objects: `set_entity_nominations`' keys
      (`election_id`, `constituency_id`, `election_symbol`, `parent`) plus `confirmed` (required), an
      optional `id` of the invited entity's nomination to update, an optional `election_round` (the
      election's current round when absent), `custom_data` (never carrying
      `requestedParentOrganization`) and the presentation columns. Every id is a uuid. The objects are
      checked by the three private functions `set_entity_nominations` asks, under the label
      `p_invitations[<i>].nominations[<j>]`, and written as the caller, created or updated and never
      deleted; an `id` object moves nothing (its election, constituency and a stated round must be the
      stored row's). A parent's nomination the call creates is unconfirmed, so a confirmed nomination
      stated under it is refused with `OV018`, as under any parent that is not confirmed. Every UPDATE reads back the confirmation it wrote and raises `42501`
      `... could not be written as stated` on a difference. Refused with `22023`: the key on a
      project-scope item or for a faction or an alliance, one entity's nominations on two items, and an
      invited entity that is no entity of the project the caller can read (so an unreadable entity and an absent id get the same refusal), or a parent that is no entity of the project. A call that wrote a nomination
      forces `validate_nomination_parent_required` after its last item. Each item answers `entity_confirmed`
      (null on a project-scope item) and, when it stated the key, `nominations` =
      `{"inserted","updated","unchanged","parents_created"}`.
    - **The map is asked when the row is written and not again**: a claim honours a promise whose
      seeder has since lost authority, and a promise is withdrawn by deleting the unclaimed row.
    - The `39a-` to `39e-invitations-*.test.sql` files hold all of the above but the `nominations` key
      (`39a-invitations-seeding`: the authority map, seeding and the code; `39b-invitations-claim`: the
      claim; `39c-invitations-service-helpers`: the service-role helpers, the limits, the witness and
      exposure; `39d-invitations-registration-mode`: the registration-mode condition;
      `39e-invitations-recovery-identity-provider`: recovery and the identity provider's account), which
      `47-invitation-nominations.test.sql` holds with the confirmation's states and the answer;
      `07-rpc-security.test.sql` § 8c and
      `25-matrix-conformance.test.sql` hold the censuses the model moved.

11. **An administrator acting as a contestant: admin reads beside the editor reads, and the writers
    audit themselves.** The Contestant App serves an entity's pages to an admin who holds an admin
    grant reaching the project and no editor grant on that entity (`isActAs` in
    `apps/frontend/src/lib/auth/actAs.ts`; decided per request, nothing stored). The database side is
    migrations `00020_admin_act_as.sql` and `00027_contestant_production_review.sql`, in `503-entity-rpcs.sql` and `110-admin-audit-log.sql`:
    - **One reader per question.** There is no admin twin of an editor read: the editor reads widen
      their own gate. `get_entity_user_data(p_project_id, p_entity_type, p_entity_id)` (`LANGUAGE sql`,
      SECURITY INVOKER) returns the row, `confirmed` and `updated_at` included, to the entity's editor
      (`private.caller_entity_ids`) or to a holder of `project.edit_entities` on `p_project_id` when the
      row lies there; no row, never a raise, otherwise. `get_entity_nominations` and
      `get_nomination_parent_options` (plpgsql SECURITY DEFINER) admit the editor or a holder of
      `project.edit_nominations` on `p_project_id` with `private.entity_project_id(type, id) =
      p_project_id`, and answer `NULL` otherwise; the project-scope `user_can` takes no child-nominee
      hop, so a parent organization's editor stays refused. The options are the contestant's, not
      every entity an admin could name. EXECUTE: `authenticated` only.
    - **The audit inside the writers.** `upsert_answers`, `update_entity_properties` and
      `set_entity_nominations` call `private.audit_acting_write(project, type, id, action, fields)`
      (DEFINER, EXECUTE `authenticated` only) after the landed write. It is the one statement of when a
      write is an administrator acting as the contestant: it records nothing for an empty field list,
      for the entity's own editor (`private.caller_entity_ids`) or for a caller without
      `project.edit_entities`; `set_entity_nominations` also asks `project.edit_nominations` before it
      calls. Actions: `answers.write` (the question ids whose value changed, read under the version
      guard), `nominations.write` (the deleted, inserted and updated ids, both ids of a move, never a
      parent nomination the call created), and for `update_entity_properties` one call per kind of
      column: `entity.update` (names), `entity.image`, `entity.confirm` / `entity.unconfirm` and
      `profile.write` (the colour). No client flag: a direct API call is recorded as the app's call
      is. An unchanged write adds no row, one changing save adds one.
    - **`update_entity_properties` is the one writer of an entity's properties** (candidate
      `first_name`, `last_name`, `short_name`, `image`, `color`, `confirmed`; organization `name`,
      `short_name`, `image`, `color`, `confirmed`), for the contestant, the admin support page and the
      name approval of `admin_nomination_actions` alike. A first or last name that is blank by
      `private.blank_trimmed` is refused `22023`. Which caller may change which column is still decided
      below it: the column grants and `enforce_entity_immutability` (`entity.confirm`,
      `entity.edit_immutable`). It answers the columns given, as stored, and `updated_at`.
    - **The locks.** The writers already let a holder of the project's admin permission through
      `'locked'`, `'nominationsLocked'` and a closed Contestant App, for all four admin roles.
    - **Confirmation.** No SQL of its own: `enforce_nomination_confirmation` keys on
      `nomination.confirm`, so a global, account or project admin's edit keeps a nomination confirmed
      and a project editor's unconfirms it, as the contestant's own does.
    - **`70-act-as.test.sql`** pins the widened reads and their refusals (`42-entity-nominations` and
      `44-nomination-parent-options` pin them per admin scope too), the lock bypass for the four admin
      roles, one audit row per changing save and none for the editor or an unchanged save, the editor
      of an organization refused on a member candidate (`P0001` from `upsert_answers`, `42501` from
      `set_entity_nominations`), an admin with its own editor grant writing unaudited, and the
      confirmation rule. `07-rpc-security.test.sql` lists the two DEFINER readers in its census and pins
      `private.audit_acting_write`'s hardening.

12. **Admin nomination review: requests and notices in one table, one admin write RPC, one queue
    read.** Migrations `00021_contestant_requests.sql`, `00022_admin_nomination_actions.sql`,
    `00023_admin_pending_tasks.sql`, `00024_own_nomination_not_placeholder.sql` and
    `00025_name_request_clear_short_name.sql`; the schema in `111-contestant-requests.sql`, the policies in
    `302-rls.sql`, the functions in `509-admin-nomination-review-rpcs.sql` and the claim in `508`:
    - **`public.contestant_requests`** holds a contestant's pending name-change request (`kind 'name'`,
      `status 'pending'`) and the decided notices (`approved`, `rejected`, and for a parent `removed`),
      one entity FK set (`entity_type` and `entity_id` generated from it), `nomination_id` on a parent row only,
      `details` jsonb, the admin's `reason` (at most 1000 characters, never audited), `batch_id`,
      `decided_by`/`decided_at`, `dismissed_at`, `mailed_at`. One pending name request per entity
      (unique partial index `contestant_requests_one_pending_name` on `(entity_type, entity_id)`). A
      decided row's outcome is its `status` alone; a parent approval that created its party carries
      `details.created`. No API role writes it: no
      INSERT/UPDATE/DELETE policy or grant; SELECT for the project's `project.edit_entities` holders
      and for the entity's own editors (`private.caller_entity_ids`), no `anon` policy. Three
      AFTER UPDATE triggers over `private.contestant_notice_field_changed` (DEFINER) end a notice when
      its field changes: `cleanup_contestant_parent_notice` on `nominations` (parent or requested
      parent), `cleanup_contestant_name_notice` on `candidates` (first or last name) and on
      `organizations` (name or short name). A decider writes the field first and the notice after, so
      its own notice survives. The same trigger deletes the entity's pending name request when the new
      names are not the ones it asks for, so an administrator's edit or the editor's own withdraws the
      request it has overtaken, while an approval, which writes exactly the requested names, keeps it.
    - **`private.requested_name_key(text)`** is the one comparison of requested names: NFKC, trimmed,
      inner white space collapsed, lower-cased, blank → NULL. The queue's grouping, its accept effect
      and `accept` all use it, so they agree. Which characters are blank is stated once, in
      `private.blank_trimmed` and `private.blank_collapsed` (011); the symbol cap of 50 once, in
      `private.nomination_symbol_checked` (503).
    - **The contestant's side.** `request_entity_name_change(p_project_id, p_entity_type,
      p_entity_id, p_names)` (DEFINER; 42501 without an editor grant on the entity, `OV002` under
      `'locked'`, `OV009` for an unconfirmed entity, 22023 on the shape, an organization's
      `short_name` null asking for it to be cleared; replaces the pending request
      and dismisses decided name notices; writes no entity row). `dismiss_contestant_notice(p_project_id,
      p_request_id)` (DEFINER; 42501 outside the entity's editors, 22023 for a pending row; no lock).
      `get_entity_notices` (`LANGUAGE sql`, SECURITY INVOKER) returns `{ pending, notices }` of the rows
      the two SELECT policies of the table let the caller read: the entity's own editor (editor grant,
      not `user_can`, so a parent organization's editor does not read its candidates' reasons) and a
      holder of `project.edit_entities`. Anyone else gets `{ pending: null, notices: [] }`, never a
      raise.
    - **`admin_get_nomination_panel(p_project_id, p_entity_type, p_entity_id)`** (DEFINER,
      `project.edit_nominations`, the entity in the project by `private.admin_entity_in_project`, NULL
      otherwise): `get_entity_nominations` plus `parent_status` (`requested` / `provisional` /
      `linked` / `none`), `parent_nomination_id`, `parent_confirmed` and `parent_required`. A
      provisional parent is `private.nomination_is_provisional`:
      an unconfirmed organization or alliance nomination whose `created_by` holds no privileged grant
      on the project and no editor grant on the nominated entity itself (an organization's own
      nomination its editor made is not one, `00024`); it reads `grants`, so no API role executes it
      directly.
    - **`admin_nomination_actions(p_project_id, p_actions)`** is the one admin write: SECURITY
      INVOKER, gate `project.edit_entities` first (42501 for the whole call), whole-argument shape check
      next (22023: 1 to 1000 actions, members, a reason over 1000, a symbol over 50). Every action but
      `approve-name` and `reject-name` needs `nomination.confirm` too and answers `forbidden` without it,
      so a project editor decides name requests and nothing else.
      Actions `link`, `create`, `accept`, `reject`, `confirm`, `unconfirm`, `symbol`, `merge`,
      `delete`, `approve-name` and `reject-name`, each in its own `BEGIN … EXCEPTION` block, guarded by
      the versions it carries, and ended with `SET CONSTRAINTS validate_nomination_parent_required
      IMMEDIATE` then `DEFERRED` so the parent rule fires inside its own action. Per-action outcomes:
      `done`, `changed` (OV007), `parent-required` (OV008 or the parent rule), `forbidden`,
      `duplicate` (23505), `ambiguous` (OV010), `not-found` (P0002), `failed`. Only `confirm`
      confirms; a created party is confirmed. The notices and the provisional test go through three
      private DEFINER helpers that ask the action's permission themselves: `contestant_notice_record`
      and `nomination_provisional_checked` (`nomination.confirm`) and `name_request_decided`
      (`project.edit_entities`; OV007 on a stale request). A nomination write that wrote no row is
      refused by `private.nomination_write_refused` (OV007 for a row with another version, 42501
      otherwise). `approve-name` writes through `update_entity_properties`. Answers `{ batch_id,
      results }`; the notices of one call share `batch_id`.
    - **The audit actions** the CHECK gained: `nomination.confirm`, `nomination.unconfirm`,
      `nomination.symbol`, `nomination.parent`, `nomination.merge`, `nomination.delete`, <!-- skill-link-allow: nomination.merge -->
      `entity.create`, `name.approve` and `name.reject` (an approval also records `entity.update`
      through `update_entity_properties`). Ids and column names only.
    - **`admin_pending_tasks(p_project_id, p_kind, p_election_id, p_query, p_offset, p_limit)`**
      (DEFINER, STABLE, `project.edit_entities`, NULL otherwise, asked before the kind's 22023): one
      page of at most 50 rows, oldest first, of `requested-party` / `requested-alliance` groups (by
      election and name key, with members, `parent_required` and `accept_effect`), `provisional`
      (with the party's own `entity_confirmed`), `unconfirmed` and `name-change`; plus `total`,
      `may_resolve_nominations` (`nomination.confirm`), `may_resolve_names`
      (`project.edit_entities`), `default_locale` and `elections`. Kinds 1 to 4 only over `private.nomination_writable`.
      `admin_pending_tasks_across` (`511-access-rpcs.sql`, § 4) answers the same over many projects.
      The queue's rules are stated once, in `private.pending_tasks_page` (509, no API role), which both
      call after their own authority and kind checks; `92-pending-tasks-across.test.sql` pins the two
      equal per project.
    - **`admin_request_notice_claim(p_actor, p_project_id, p_batch_id, p_limit)`** (508, service role
      only): sets `mailed_at` on the unmailed notices `p_actor` decided in the batch for the oldest
      `p_limit` contestants (clamped to 1..100) and answers `{ contestants, remaining }`, each
      contestant with the editors' addresses (placeholder and blank addresses left out) and the stored
      `preferred_locale` as it is, the outcome derived from `status` and `details.created`. The
      `contestant-admin` Edge Function's `notify` operation claims `NOTICE_CLAIM_LIMIT` contestants per
      call and answers `more`, and the admin writer calls it again while `more` holds; the claim is not
      undone when a send fails.
    - **pgTAP** `71-contestant-requests`, `72-admin-nomination-actions` and `73-admin-pending-tasks`;
      `07-rpc-security.test.sql` lists the new DEFINER functions in its census.

13. **The audit log: two kinds of row, one writer for each** (`110-admin-audit-log.sql`, the policy in
    `302-rls.sql`, the writer and its triggers in `307-audit-triggers.sql`).
    - **An entity row** (`entity_type` and `entity_id` set, a project always) records an administrator's
      action on a contestant, one of the actions of `admin_audit_log_action_check`. Its writers are
      `private.audit_record` (the caller as actor) and `private.audit_record_as` (a named actor), in
      `507`. `fields` holds column names.
    - **A row without an entity** records an action on a project's people, the project, its hosts or its
      settings, an account, or a support ticket, one of the actions of `admin_audit_log_scope_action_check`
      (`grant.*`, `invitation.insert` / `.delete`, `project.create` / `.status` / `.open` / `.features` /
      `.locales` / `.delete`, `domain.*`, `settings.write`, `customization.write`, `contact.opt_in`,
      `support.*`, `nominations.compare`, `account.create` / `.rename` / `.limits`, `suspension.add` /
      `.lift`, `template.publish` / `.withdraw`, `project.plan`, `project.extras`). Its one writer is `private.audit_append(p_actor, p_project_id,
      p_account_id, p_action, p_fields, p_details, p_subject_user_id)`, SECURITY DEFINER with no
      authority check, so EXECUTE is revoked from `PUBLIC`, `anon`, `authenticated` and `service_role`
      by name. A row with no project is an account's (`account_id`) or the deployment's (neither).
      `details` is a JSON object built from named columns and never holds an address.
    - **`actor_scope`** says for whom the actor of either kind of row acted, `deployment`, `account` or
      `project`, as the trigger `record_actor_scope` (`524`) found it at the write. Show an actor's address
      through `private.shown_actor_email(user, scope, account, viewer)`, never by the grants held now.
    - **Who reads** (one SELECT policy, four arms): an entity row with `project.edit_entities`; a project
      row without an entity with `project.manage_editors` (so a project editor reads none: those rows
      name who was given or lost access); an account's row with `account.manage_admins` on it; a row with
      neither only a global admin. `anon` holds no privilege; `service_role` holds SELECT only.
    - **What writes the rows without an entity.** Six AFTER triggers, each named `record_audit`, record
      every write whichever path it takes (RPC, a direct write under RLS, the service role, the owner):
      `projects` (`project.create`, `project.status`, `project.open`, `project.features`, `project.locales`,
      `project.delete`: an account's row, none when the account is deleted), `project_domains` (`domain.insert`,
      `domain.primary`, `domain.verify`, `domain.unverify`, `domain.delete`; a move to another project, a
      new host or a new kind is a `domain.delete` on the old project and a `domain.insert` on the new),
      `invitations` (`invitation.insert`, `invitation.delete`) and
      `app_settings` (`settings.write`, `customization.write`, fields = the changed top-level keys), and in
      `308-account-limits.sql` `accounts` (`account.create`, `account.rename`) and `private.suspensions`
      (`suspension.add`, `suspension.lift`). The other actions are written by the functions that make the
      change: `set_account_limits`, `set_project_plan`, `set_project_extras`, the two template functions,
      the support, access and invitation functions and `nominations.compare`'s. So a
      project created through `create_project` leaves two `project.create` rows (the project's, and an
      account's row with the project's id in `details` that outlives the project) and a `settings.write` row, and
      so does `create_test_data()` in every pgTAP file: a test that counts a project's audit rows must
      filter by `entity_id` or `action`. `claim_invitations` writes one `grant.claim` row per grant it
      writes (none for an invitation whose grant the claimer already held), the claimer as actor and
      subject, the invitation's and the grant's ids in `details`; `admin_revoke_grant` one `grant.revoke` row per
      revocation, the caller as actor and the grant's holder as subject.
    - **The actor** is `(SELECT auth.uid())`, never an argument or a row column: NULL for the service
      role and the owner (dev-seed, the E2E helpers, the bootstrap), and NULL when the session names a
      user that does not exist, so the log's foreign key never refuses a write.
    - **No address.** `details` is built with `jsonb_build_object` from named columns, never
      `to_jsonb(NEW)` or `row_to_json`; an invitation's row gives its id and promised grant only.
    - **Cascades.** Every trigger whose row a project's cascade deletes returns without writing when the
      project row is gone, so deleting a project or an account is never refused by the log.
    - **pgTAP** `64-admin-audit-log` (entity rows) and `88-audit-scope` (the shape, the privileges, the
      writer, each reader arm, one row per action through its real write path, the address rule and the
      cascade).

14. **Project administration, end to end (phase 266).** The authority to administer projects and their
    people lives in three places, and nowhere in TypeScript. The access RPCs are in `511-access-rpcs.sql`
    (`get_user_projects`, `admin_project_people`, `admin_revoke_grant`, `admin_pending_tasks_across`;
    item 4 above), `create_project` and `set_project_status` in `510-tenancy-rpcs.sql`, and the
    invitation insert/select/delete map in the policies of `305-invitations.sql`, which
    `admin_revoke_grant` reuses for revocation. Every audit row without an entity is written by
    `private.audit_append` or one of the four `record_audit` triggers in `307-audit-triggers.sql` (item 13); the read
    policy's four arms are entity rows with `project.edit_entities`, project rows with
    `project.manage_editors`, account rows with `account.manage_admins` on the account and rows with
    neither for a global admin. `OV106` is the only new refusal code: the revoked grant was what
    authorised the caller, and the delete is undone; under today's matrix no API caller can reach it, so
    `91-revoke-grant.test.sql` proves it under a matrix replaced inside the test transaction.
    `admin_pending_tasks_across` and `admin_pending_tasks` read one query, `private.pending_tasks_page`, and
    `92-pending-tasks-across.test.sql` pins the two equal per project. The operator scripts
    `infra/scripts/grant-global-admin.sql` and `grant-project-admin.sql` write one `grant.assign` row per
    new grant through `private.audit_append` (behind a `to_regprocedure` probe, NULL actor), asserted by
    `infra/scripts/check-bootstrap.sh` assertions 11 to 13. The frontend reaches all of it through
    eight `SupabaseAdminWriter` methods that map each SQLSTATE to a typed outcome; their live proof is
    `apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts`,
    run by the CI job `dev-seed-integration` under `ADMIN_WRITER_INTEGRATION_REQUIRED=1`.

## Service Patterns

1. **Edge Function pattern**: 5 Edge Functions in `apps/supabase/supabase/functions/`:
   `account-access`, `contestant-admin`, `identity-callback`, `limit-notify`, `mass-mail`, `password-sign-in`, `support-notify`, `user-notice` and `voter-session`. No function decides authority in
   TypeScript and none reads the token's `grants` claim.
   - **A function that acts for a signed-in caller asks `public.user_can` through the caller's OWN
     token**, via `apps/supabase/supabase/functions/_shared/callerAuthority.ts`
     (`callerMayOnProject(callerClient, projectId, 'project.edit_entities')`, which fails closed on
     anything but a literal `true`), and refuses
     with 403 BEFORE the `service_role` client is created. An entity-scope question goes through the
     same file's `callerMayOnEntity(callerClient, entityType, entityId, permission)`, which makes the
     type mandatory: `user_can`'s `p_target_type` is optional, so an untyped entity-scope call
     compiles and is silently denied. Only after that gate does the function make its `service_role`
     client, `secretClient()` from `functions/_shared/clients.ts`, for privileged operations. The
     module lives in `functions/_shared/`, so every function that gates on the caller imports the one
     copy.
   - `account-access`: ANONYMOUS by design for four of its six operations (called with the anon
     key and no user token); `confirm-address` takes the caller's OWN access token and
     acts for that account alone, and `mail-admin-invitation` takes it too, names an `invitation_id` and
     no project, and mails that invitation when `admin_invitation_mail_request` admits the caller. It decides no authority in TypeScript either: it asks the
     database. One `POST` endpoint, every body carrying `operation` and `project_id`, but two:
     `mail-admin-invitation`, which is served as the deployment in both modes and answers `sent`,
     `limited` (a limit holds the mail back for now), `inactive` (the account is suspended) or `refused`, its mail kind `adminAppInvitation`; and a
     `request-recovery` with `app: 'admin'` may omit `project_id`, and in host mode alone is then
     served as the deployment (`account-access/centralRecovery.ts`: the `access_caller_take_central`
     slot, `{ accepted: true }` before any work, `admin_recovery_link_request`, a recovery or sign-in link on
     `ADMIN_ORIGIN` in the shipped texts from `SMTP_FROM` with `MAIL_REPLY_TO`, and
     `admin_recovery_link_release` on a failed issue; its lines carry `scope: "deployment"` and no
     `project`); single mode answers it bad request, an unusable mode the internal error. It serves the
     projects `servedProject` (`apps/supabase/supabase/functions/_shared/servedProjectEnv.ts`, § 7) decides it serves, as the
     other mailing functions do: in single mode the one project `PUBLIC_PROJECT_ID` names, in host
     mode every non-archived project with a verified primary host. A request whose `project_id` names
     an unserved project is answered with the bad-request answer before any operation is read, and an
     unusable mode, an unset `SITE_URL` or a failed host lookup with the internal error. `check-code` answers `valid` / `used` / `unknown`
     from `invitation_code_status`. `request-link` answers `{ accepted: true }` ALWAYS and BEFORE
     any work (`EdgeRuntime.waitUntil`), so status, body and timing say nothing about an address;
     `invitation_link_request` then decides whom a mail may go to (one per address per 60 s).
     `request-recovery` answers the same way, before any work, and then asks
     `recovery_link_request`: for `recovery` it mints a `recovery` token for the existing account
     (`generateLink({ type: 'recovery' })`) and mails the recovery mail, which names the control
     that asks for a new link by the frontend catalogue's `common.account.forgotPassword` label
     (`RECOVERY_MAIL_TEMPLATES`, `apps/supabase/supabase/functions/_shared/mailTemplates.ts`; its test reads the label from
     `apps/frontend/messages/<locale>/common.json`); for `sign-in` it does what
     `request-link` does; for null it stops. `code-sign-in` asks `invitation_code_claimant_email` and
     the auth service's password grant; it does not ask the registration-mode matrix. All of these
     are `service_role`-only functions in `506-invitation-rpcs.sql`. A link is issued
     only when the served auth settings say `disable_signup: true` and `mailer_autoconfirm: false`
     and the redirect allowlist admits `<origin>/<locale>/auth/confirm`, the origin being the link's own:
     `SITE_URL`'s in single mode; in host mode the project's primary host, or `ADMIN_ORIGIN` for an
     Admin App link. A first-time
     invitee's user is created WITHOUT a password (`generateLink({ type: 'invite' })`, token
     discarded), then a `magiclink` token is minted and mailed as a fixed text in one of seven
     locales. It writes NO grant: an invitation is a row of `public.invitations` that promises one,
     `create_invitations` seeds rows and sends nothing, and `claim_invitations` (a definer RPC only
     `authenticated` may execute) writes the promised grants for the caller's own confirmed
     address. A grant reaches a token only when one is issued: claim, THEN refresh the session.
     `confirm-address` (`addressConfirmation.ts`) proves a typed address for an account an
     identity provider made, still on its placeholder: with no accepted token it answers 401
     `unauthenticated`; an account whose `app_metadata` names no `identity_provider`, or whose
     address is no longer the placeholder, and a typed address on the placeholder domain
     (`isPlaceholderEmail`) are `refused` before any slot. It then takes the account's `confirm:`
     slot and the address's `confirm-address:` slot, neither per project, through
     `email_confirmation_request` (both, or `refused`; the database takes none for a project the
     account's `private.identity_registrations` rows do not name), asks
     `email_invitation_hold` which hold an open invitation of the project has on the address
     (`allowed` is `invited`, slot given back: the account claims no invitation, so the invited person
     signs in by email; `held`, an invitation the project would not honour, is `in-use`, slot given
     back), asks the auth
     service for `generateLink` `email_change_current` and `email_change_new` (an `email_exists`
     answer is `in-use`, slot given back), verifies the current address's token itself (which
     leaves the typed address pending and changes nothing else) and mails the new address's
     `type=email_change` link. The typed address is never written to the account: it becomes the
     account's only when that link is opened. The answers are `sent`, `in-use`, `invited`, `refused`
     and `unauthenticated`. The one admin update carrying an address
     (`restoreAddress`) puts the account's own placeholder back when verifying the current token
     answered with a session, i.e. the change completed alone because the auth service's secure
     email change (`double_confirm_changes`) is off; the request is then `refused` and nothing is
     mailed. That setting is a required deployment setting. The `in-use` and `invited` answers are the
     address-existence answers, given to a signed-in caller about their own typed address behind both
     slots: `in-use` says that another account holds the address, `invited` that an open invitation
     does, an invitation-existence answer ACCEPTED as a residual under the same bounds. The auth
     service answers the same question to an account's own `PUT /auth/v1/user` with an address
     another account holds (422 `email_exists`), outside these slots; that oracle is ACCEPTED as a
     residual (no auth hook runs before a user's own email change; a hosted project's per-IP limit
     on `/auth/v1/user` applies).
   - `password-sign-in`: answers the FRONTEND SERVER ALONE, by a credential derived from the
     secret for its own purpose text (`password-sign-in/signIn.ts`). It signs in with the secret
     key and the visitor's address in `Sb-Forwarded-For`, so the auth service's limit on `/token`
     is per visitor where `security_sb_forwarded_for_enabled` is on, and answers the tokens; the
     server's session writer takes them with `setSession`, and signs in directly when the function
     gives neither tokens nor a refusal (400, 422, 429, or the 503 `bot-check-unavailable`, which a
     wrong `BOT_CHECK_SECRET` also answers). The address is the server's `getClientAddress()`:
     never forward one an unauthenticated caller names.
   - `voter-session`: answers the FRONTEND SERVER ALONE, by the same header as
     `identity-callback` and a credential derived from the secret (HMAC-SHA-256 of a fixed purpose
     text, `CREDENTIAL_PURPOSE` in `apps/supabase/supabase/functions/voter-session/count.ts`); the secret itself is
     refused. Body `{ project_id }`; it calls the service-role-only
     `start_voter_session` (114) and answers `{ admitted }`. The server calls it once per browser
     session (`/api/voter-session`); the count refuses nobody before `private.elections_over`.
   - `identity-callback`: answers the FRONTEND SERVER ALONE. A request without the
     `x-identity-callback-secret` header, or with a value other than
     `IDENTITY_CALLBACK_SERVER_SECRET` (constant-time compare, `_shared/serverCredential.ts`), is answered
     401 `refused` before the body, the configuration or the token is read. Body:
     `{ id_token, project_id (uuid, required), intent?, entity_type? }`; the project comes from the REQUEST
     and the function reads none from its environment. It verifies the JWE/JWT and, BEFORE any
     account or row is touched, asks `public.identity_provider_entity_types(p_project_id)` which
     entity types the project lets an identity provider register (the rule is the database's,
     `private.registration_mode_allowed`, and the answer is empty while the Contestant App is off);
     `registrationMatrix.ts` only reads that answer (`allowedEntityTypes`) and chooses among it
     (`resolveEntityType`), and a type outside it is `mode_not_allowed`. It finds the account
     through `public.identity_account_find(p_match_value, p_placeholder_email)` (by
     `app_metadata.identity_match_value`, else by the placeholder address) or creates it by
     `generateLink({ type: 'invite' })` on a placeholder address (no password, no `createUser`); a
     failed invite is followed by the same look-up, so a request that lost the race to create the
     account goes on with the one another request made. It then finds or creates the identity's own
     entity through ONE call of `identity_entity_find_or_create` (RLS and Auth Patterns § 9): one
     transaction under the row lock of the account's `auth.users` row, which creates a confirmed
     candidate or an unconfirmed nameless organization with its editor grant and its row of
     `private.identity_registrations`, and writes the identity metadata the function hands it under
     the same lock; its `42501` for an account bound to another identity is answered `refused`. No admin update of
     the function carries `app_metadata`, because the auth service writes the whole of
     `app_metadata` from the copy it read when the update began; its one admin update confirms the
     placeholder of an account it has just created. Only THEN does it generate a `magiclink` for the
     account's current address, so the session the caller makes already carries the grant. It
     AUTHENTICATES an identity and has its entity grant written; it authorises nothing.
     `app_metadata` holds exactly `identity_provider`, `identity_match_prop` and
     `identity_match_value` (`appMetadata.ts`); the registrations are never part of it, and the
     identity metadata the Edge Function hands the database function sends `hetu` and `birthdate` as
     null, which removes them; `identity_identifiers_store` keeps the birth date alone in
     `private.identity_identifiers`; the identity code is never read. Every answer is one closed `result` (`requestContract.ts`):
     `created`, `found`, `no_entity`, `signed_in` (200, with `token`), `refused` (401),
     `mode_not_allowed` (403), `no_account` (404), `project_full` (409, for `OV112`), `invalid_token` (401), `bad_request` (400),
     `configuration` (500), `unavailable` (503). A request with `intent: 'sign_in'` creates
     nothing: after the token is verified it signs in only the account that already holds this
     identity's match value, answering `signed_in`, and answers `no_account` when there is none.
   - `contestant-admin` (`index.ts` only serves `handler.ts`'s `handleRequest`, which `handler.test.ts`
     runs): gated as above on `project.edit_entities` (`callerMayOnProject`), and only
     then decides whether it serves the named project (`servedProject`, asked after the authority gate
     so an unauthenticated caller cannot learn which projects are served). The one exception to that
     decision: in host mode a project that is not archived but has no verified primary host is served
     every operation that builds no link, all but `send-link`, `copy-link`, `announce` and the three `mailing-` ones (`hostlessProject`, § 7).
     The one privileged path the Admin App uses for contestant accounts, their auth users and the
     private identity values. One `POST` endpoint with the caller's own access token; the body is
     one of twelve operations (`contract.ts`): `list`, `matches`, `account`, `reveal`, `change-address`,
     `send-link`, `copy-link`, `notify`, `announce`, `mailing-preview`, `mailing-test` and `mailing-start`. `send-link` and `copy-link` ask the two deployment checks
     of `apps/supabase/supabase/functions/_shared/deploymentChecks.ts` before `admin_link_request`, and answer `internal` when either
     is not a clear yes. Every operation carries `operation` and `project_id`,
     every one but `notify` an `entity_type`; `notify` claims the unmailed notices of the caller's
     own resolution batch through `admin_request_notice_claim`, and `announce` starts a mailing of the
     kind `announcement` through `admin_announcement_start`, which `mass-mail` sends. The actor every audited call
     records is the verified caller; the body names none. Answers `{ ok: true, result }` or
     `{ ok: false, refused }` with 200, or a fixed error: 400 `bad-request`, 401
     `unauthenticated`, 403 `forbidden`, 405 `method-not-allowed`, 500 `internal`.
   - `mass-mail`: called by the DATABASE ALONE, through `private.mailing_run` (one `pg_net` request with
     the mailing id), with `support-notify`'s caller check. One run = claim 25 (`mailing_claim`), send,
     `mailing_record`, which asks for the next run. A claimed recipient is never sent to again: only a
     batch given back before any mail was tried returns to `waiting`. `DAILY_MAIL_ALLOWANCE` is read by
     `contestant-admin`; a mailing's start, an announcement's and a test copy take from one allowance per
     project and, where set, the account's `max_daily_mails` over all its projects
     (`mail_allowance_take`).
   - `user-notice`: called by the DATABASE ALONE. `public.send_email_hook` (SECURITY DEFINER,
     `schema/301-auth-functions.sql`) queues a row of `private.user_notices`
     (`schema/536-user-notices.sql`) for the four mails by which Auth reports a changed password,
     a changed address and a second factor added or removed, and asks the function with the notice id;
     the job `openvaa-ask-for-user-notices` asks again every ten minutes and forgets a notice after
     a day. Auth reports only a signed-in user's own change: a writer that changes an account with the
     secret key or in SQL calls `private.user_notice_enqueue` itself. One mail with no link, to the
     confirmed address (the old one for a changed address), as the account's one served project or as
     the deployment (`user_notice_claim`, `user_notice_sent`, `user_notice_failed`,
     service_role only). Ten notices an hour for one account.
   - `limit-notify`: called by the DATABASE ALONE, by the daily job `openvaa-ask-for-limit-notices`
     (`schema/530-limit-notices.sql`), with the project id. It mails the admins of the project and of its
     account when 80, 95 and 100 percent of a plan's limit is used, each once (`limit_notice_claim`,
     `limit_notice_sent`, `limit_notice_failed`, service_role only).
   - `support-notify`: called by the DATABASE ALONE. The AFTER INSERT trigger `support_ticket_notify`
     on `public.support_tickets` calls `private.support_notify_enqueue` (owner-only), which queues one
     `pg_net` POST of `{"ticket_id": <uuid>}` (nothing else) to
     `<storage_config.supabase_url>/functions/v1/support-notify`, 60 s timeout, with
     `storage_config.secret_key` as `apikey` (an `sb_` key) or `Authorization: Bearer` (otherwise),
     as `delete_storage_object` sends it; a missing row or a pg_net error is a WARNING and the ticket
     is filed anyway. `config.toml` `[functions.support-notify] verify_jwt = false` (the key may be an
     `sb_secret_` key, not a JWT); the function itself answers 401 before reading the body unless a
     presented `apikey` or Bearer value equals, in constant time, one of `serviceRoleKeys()`
     (`apps/supabase/supabase/functions/_shared/apiKeys.ts`: the configured secret key and the legacy `SUPABASE_SERVICE_ROLE_KEY` when
     set and different). The flow is `handleNotice` of `apps/supabase/supabase/functions/_shared/claimedNotice.ts`, shared with `limit-notify` (every
     effect injected, no Deno import): claim through `support_ticket_claim_notification`
     (service_role only; `done` / `no-recipient` / `deferred` answered 200 as they are; `send` with
     recipients, ticket and `waiting`), log bound to the claim's `project_id`, the served gate
     (`servedProject`; not served -> `support_ticket_notification_failed`, 200 `not-served`), one
     mail per recipient (`renderSupportTicketNotice`, the project's default locale, `To` that
     recipient alone, `sendMail(mail, sender)` with the sender's `replyTo` the reporter's address only when
     `reply_verified`, else `null`, which sends the mail with no Reply-To), then
     `support_ticket_notification_sent` when one mail was accepted, else
     `support_ticket_notification_failed`. Answers `{ status }` with one word of
     `NOTIFY_ANSWER_STATUSES`; one `call` line (its `operation` the word) and one `mail` line per
     recipient (`mail: "supportTicketNotice"`), never an address, the message or the reference.

2. **Bulk import RPC**: `bulk_import(data jsonb)` processes collections in dependency order:
   elections -> constituency_groups -> constituencies -> organizations -> alliances -> factions
   -> candidates -> question_categories -> questions -> nominations -> app_settings. Uses
   `_bulk_upsert_record()` helper with `INSERT ON CONFLICT (project_id, external_id) DO UPDATE`.
   Relationship fields resolved via `resolve_external_ref()`. SECURITY INVOKER -- admin RLS
   policies enforced. Source: `apps/supabase/supabase/schema/501-bulk-operations.sql`.
   - The helper skips the keys in its `skip_columns` list: `id`, `created_at`, `updated_at`,
     `project_id` (added by the helper itself) and `entity_type`. **`entity_type` is skipped on
     `nominations` only**, where the column is generated; on `question_categories` and `questions` it
     is carried, and `validate_entity_type_list` checks it. An item states it as an array
     (`["organization"]`), never as a bare string.
   - An import meets both validation triggers: a refused `entity_type` or entity `color` raises and the
     whole call rolls back.
   - **Two keys are links, not columns.** An `elections` item may carry `constituency_groups` and a
     `constituency_groups` item `constituencies`, each a JSON array of references `resolve_external_ref`
     reads, every one naming a row of the item's own project. `bulk_import` takes the key off the item
     with `-` before `_bulk_upsert_record` (so `skip_columns` does not name them and the counts are those
     of the item without them) and writes `election_constituency_groups` and
     `constituency_group_constituencies` with `ON CONFLICT DO NOTHING` once the `constituencies` turn is
     done, whether or not the payload holds that collection, and before `nominations`: a nomination is
     judged against its election's constituencies when it is inserted. No link is ever removed.
     A value that is not an array raises `Collection "<c>" item <id>: <key> must be a JSON array of
     references`. The join tables' own write policies decide under a project admin's call.
     `53-bulk-import-constituency-links.test.sql` pins it; dev-seed's `SupabaseAdminClient.bulkImport`
     sends the links this way.
   - **Two more keys are scope keys, not columns.** A `question_categories` or `questions` item may carry
     `elections` and `constituencies` (`scope_keys` on `scope_collections`), each a JSON array of
     references `resolve_external_ref` reads. `bulk_import` resolves them in the item's loop, inside the
     item's project, **before** the upsert, and writes the ids as text, in the references' order, to
     `election_ids` / `constituency_ids` in place of the key. `[]` writes `[]` (all elections / all
     constituencies); an absent key leaves the stored column unchanged. Three refusals, each P0001 and
     each rolling back the call: `<key> must be a JSON array of references`; `<key> names a row that is
     not one of the item's project's <key>`; `<key> and <column> are given together`. The scope block is
     gated by `scope_collections`, so on a `constituency_groups` item `constituencies` keeps its
     join meaning above. `82-bulk-import-question-scope-links.test.sql` pins it. The question interchange
     format of `@openvaa/app-shared` (`packages/app-shared/src/data/interchange/`) writes scopes through
     these keys: `toBulkImportItems` turns a file's `elections` / `constituencies` references into them,
     never into the id columns, which the format forbids.
   - `BULK_IMPORT_LINK_KEYS` in `packages/dev-seed/src/template/permittedKeys.ts` transcribes the join
     keys (the `link_key` CASE) and the scope keys (`scope_keys` on `scope_collections`), and
     its parity test in `packages/dev-seed/tests/template/permittedKeys.test.ts` reads all three from
     `501-bulk-operations.sql` in both directions.
   - `DENIED_BY_TABLE` in `packages/dev-seed/src/template/permittedKeys.ts` mirrors the skip condition,
     and a parity test in that package reads `skip_columns` from the SQL, so the two change together.

3. **Bulk delete RPC**: `bulk_delete(data jsonb)` processes in reverse dependency order to avoid
   FK violations. Deletion modes: prefix-based (LIKE prefix%), UUID list, external_id list.
   SECURITY INVOKER. Source: `501-bulk-operations.sql`.

4. **Storage buckets**: `public-assets` (public=true, 20MiB) and `private-assets` (public=false,
   20MiB).
   - Path convention: `{project_id}/{entity_type}/{entity_id}/filename.ext`.
   - Path convention, precisely: `{project_id}/{type segment}/{entity_id}/filename.ext`, where the
     type segment is the TABLE NAME (`candidates`, `elections`, `questions`, ... or `project`).
   - One RESTRICTIVE policy, `account_storage_limit` (INSERT), beside the 15 that grant: a file has to
     fit in what the project's account may store, asked of `storage_has_room`. The Storage API makes a
     probe insert with `metadata.contentLength` before it takes a file, so an upload past the limit is
     refused before it is stored. It grants nothing, and the service role passes it
     (`99s-account-usage-limits.test.sql`).
   - 15 storage RLS policies that grant, partitioned across exactly TWO mechanisms: **14** route their authority
     question through `storage_path_can` -> `user_can`, and **1** -- `anon_select_public_assets` --
     routes through `storage_path_is_public`, because anon has no `auth.uid()`, so it holds no grant row
     and `user_can` denies it by construction. **None routes through neither.**
   - `storage_path_can` refuses an entity-scope write while the project's `access.contestantEditing`
     is `'locked'` (RLS and Auth Patterns § 6); a project-scope write and every read are unaffected.
   - ⚠ No storage policy names `user_can` in its own `pg_policies` expression; the reach is through
     `storage_path_can`. Anything measuring that partition must compute reach TRANSITIVELY.
   - Storage cleanup (162.1): `delete_storage_object()` deletes ONE object per call via
     `net.http_delete` on `/storage/v1/object/{bucket}/{path}`, and only a path that matches the
     upload-convention whitelist, lies in the row's own folder and is no longer referenced by the new
     row (D-20). Storage never expands a prefix, so an entity DELETE enumerates its own folder from
     `storage.objects` with `starts_with` (not LIKE: `_` in `constituency_groups` is a wildcard) and
     deletes each object. An image UPDATE deletes the old `image.path`/`pathDark`; an `answers` UPDATE
     deletes old answer photos via `cleanup_old_answer_files`, detected by value shape (never a
     `questions` join, because the question-delete cascade strips the key after the question is gone).
   - `delete_storage_object` and `referenced_storage_paths` are NOT callable by API roles (EXECUTE
     revoked from PUBLIC, anon, authenticated); only the SECURITY DEFINER triggers call them.
   - Testing: pgTAP (`31-storage-cleanup.test.sql`) asserts the ENQUEUED request on
     `net.http_request_queue`, never the disappearance, because pg_net sends after COMMIT and every
     pgTAP file rolls back. `tests/tests/specs/storage/storage-cleanup.spec.ts` observes the
     disappearance in committed state (public GET of a deleted object answers 400).
   - Policy C1+ (random UUID names; a once-public URL stays valid after unpublishing) and the orphan
     residue left before 162.1 (no sweep) are recorded above `delete_storage_object`.
   - Source: `apps/supabase/supabase/schema/400-storage.sql`.

5. **A mass mail's variables**: `private.mailing_variables` (`521-admin-mailing-rpcs.sql`) answers one
   recipient's candidate or organization fields and nomination context in the project as one flat JSONB
   object, a localized name as its object of locale to text, narrowed to the project's locales by
   `private.localized_in_locales`. `admin_mailing_audience` and `mailing_claim` hand it to the functions.
   - **One mail, one language.** `renderMassMail` (`functions/_shared/massMail.ts`) writes the text and
     every name in the recipient's preferred locale, else all of it in the project's default locale, else
     nothing: the recipient is counted `incomplete` before the start and is not mailed.

6. **`identity-callback` binds both audience and issuer UNCONDITIONALLY, and fails closed when
   either is unconfigured.** `IDENTITY_PROVIDER_CLIENT_ID` sets `jose` `audience`;
   `IDENTITY_PROVIDER_ISSUER` sets `issuer`. The issuer check is what binds a signature-valid token
   to the provider we configured -- the frontend's verifier
   (`lib/api/utils/auth/getIdTokenClaims.ts`) already applied it, and this function is reachable
   directly at `/functions/v1/identity-callback` without passing through the frontend, so omitting
   it left the weaker of the two paths publicly callable.
   - `requireVerifyClaimBinding()` in `functions/identity-callback/verifyConfig.ts` sits on the path
     to `jose.jwtVerify`, so the binding is structural for every caller rather than a single env read
     beside one call site. An absent value and an empty string are treated alike as unconfigured, and
     it throws `ERR_AUDIENCE_UNCONFIGURED` / `ERR_ISSUER_UNCONFIGURED` -- the same code strings the
     frontend verifier uses. Throw messages are opaque and echo no configured value, because the
     caller who triggers them is unauthenticated.
   - **Why an optional binding buys nothing:** `jose` performs a PRESENCE check on `aud` / `iss`
     whenever the option is not `undefined`, but compares the option's VALUE only under a truthiness
     test. An omitted option is no binding at all; an empty-string option requires only that the
     claim exist. Either way the verifier accepts any token signed by a key in the configured JWK
     set, including one minted by a different issuer for a different relying party.
   - ⚠ **This paragraph previously said the opposite** -- "each only when configured", and that a
     deployment which had configured neither "keeps its behaviour instead of failing closed on
     upgrade". That fail-open was removed by `869a01d60` (REVIEW-EDGE-05, operator decision O1),
     which also deleted the in-source comment arguing for it. Do not reintroduce the optional form.

7. **Edge Function environment variables are required, never defaulted.** `requireEnv(name, value)`
   throws `ERR_ENV_UNCONFIGURED` naming the variable; an absent value and an empty string are both
   unconfigured, and every other string is returned unchanged, including `'0'` and `'false'`.
   - Required per function, all read through `requireEnv`: `identity-callback` --
     `IDENTITY_PROVIDER_TYPE`, `IDENTITY_PROVIDER_DECRYPTION_JWKS`, `IDENTITY_PROVIDER_JWKS_URI`,
     `IDENTITY_PROVIDER_CLIENT_ID`, `IDENTITY_PROVIDER_ISSUER` (the last two through
     `requireVerifyClaimBinding`, § 6) and `IDENTITY_CALLBACK_SERVER_SECRET`, the server's
     credential, which the frontend server holds too (`#lib/server/constants.ts`) and sends in
     `x-identity-callback-secret` (the route `apps/frontend/src/routes/api/oidc/callback/+server.ts`
     reads the secret, and `apps/frontend/src/lib/api/adapters/supabase/sessionWriter/supabaseSessionWriter.ts`
     makes the call;
     `apps/supabase/supabase/functions/identity-callback/flowConformance.test.ts` reads both files); it is read only for a request that carries the header, so an
     anonymous call is refused before any configuration is read. No `PUBLIC_PROJECT_ID` and no
     `SITE_URL`: the project is the request's, and the sign-in token is handed to the caller, not
     mailed. The mailing functions -- `SITE_URL`, `SMTP_HOST`, `SMTP_PORT` and `SMTP_FROM`
     (always the sender's address). They also read the three mode variables, with a plain environment read,
     because which is required depends on the mode (`readProjectResolution`, `apps/supabase/supabase/functions/_shared/servedProject.ts`):
     `PROJECT_RESOLUTION` (unset, empty or `single`; `host`; any other value is unusable),
     `PUBLIC_PROJECT_ID` (required in single mode, not read in host mode) and `ADMIN_ORIGIN` (where
     Admin App links start; required in host mode, not read in single mode). In host mode `SITE_URL`
     gives a project's own origin its scheme and port. `account-access` and `contestant-admin` also read
     `ASSETS_URL`, the browser-facing origin of the Supabase API and one value for every project, with a
     plain environment read (`readAssetsOrigin`): a missing or malformed one leaves the logo out of the
     sign-in and recovery mails and writes one log line naming the variable. `MAIL_REPLY_TO` is optional: the Reply-To of a
     mail whose project names no contact, never of a support notice. `contestant-admin` also reads the OPTIONAL `IDENTITY_MATCH_MASK`, read with a
     plain environment read and never through `requireEnv`: unset, empty or malformed is the
     default mask (`apps/supabase/supabase/functions/_shared/identityMask.ts`); `support-notify`
     requires `FUNCTIONS_SECRET_KEY_NAME` but no publishable key name
     (it adds no `requireEnv` name of its own). `identity-callback` likewise requires
     `FUNCTIONS_SECRET_KEY_NAME` alone; `account-access` and `contestant-admin` require
     both it and `FUNCTIONS_PUBLISHABLE_KEY_NAME`. Both are read through `requireEnv` in
     `apps/supabase/supabase/functions/_shared/apiKeys.ts`: each names the entry of the platform's `SUPABASE_PUBLISHABLE_KEYS` /
     `SUPABASE_SECRET_KEYS` dictionary to use, with the legacy `SUPABASE_ANON_KEY` /
     `SUPABASE_SERVICE_ROLE_KEY` read only when the dictionary holds no key at all; a dictionary that
     holds keys but none under the configured entry throws an error naming the name variable, the
     entry and the dictionary (`apiKeyResolution.ts` holds the rule). The platform's four names are not read through `requireEnv`: the platform sets them.
   - `envConfig.ts` exists once, in `apps/supabase/supabase/functions/_shared/`, the directory for
     modules more than one function uses. Each function imports it as `../_shared/envConfig.ts`, and
     the bundler includes it in every function whose entry point does. `_shared/` holds no
     `index.ts`, so it is never served or deployed as a function. Its test is
     `apps/supabase/supabase/functions/_shared/envConfig.test.ts`. Beside it, each with its test:
     `servedProject.ts` (`resolveServedProject`, `projectOrigin`, `resolveHostlessProject`,
     `readProjectResolution`, `linkOrigin`: the pure rule for which project a request is served for and
     which origins its links start with), `servedProjectEnv.ts` (`servedProject`, `projectResolution`:
     that rule wired to the environment and to `public.project_primary_host`, and `hostlessProject`,
     which wires `resolveHostlessProject` to `public.projects` and answers a non-archived project of
     host mode with a null origin, for an operation that builds no link; no test of its own, since it
     reads the Deno global: `servedProject.test.ts` asserts the `hostlessProject` wiring on its
     source), `placeholderEmail.ts` (`placeholderEmailFor`, `isPlaceholderEmail`; the frontend's
     `identityProviderAccount.ts` keeps its own copy of the placeholder domain, and
     `_shared/placeholderEmail.test.ts` holds the two equal), `guards.ts` (`isUuid`, `isPlainObject`,
     the request-parsing helpers `MALFORMED`, `optional` and `isAbsent`, `normalizedEmail` with
     `EMAIL_MAX_LENGTH`, `isBareAddress`, `parseBareOrigin` and `bearerToken`), `callerAuthority.ts` (§ 1), `constantTimeEqual.ts`, `actionLink.ts`
     (`actionLinkToken`), `failureDetail.ts` (`makeLog`, `bindLog`, `say`, `describeFailure` and
     `sendLogged`: the JSON log lines and what one may say about a failure), `identityMask.ts`
     (`resolveIdentityMask`), `mailTemplates.ts` (every mail the functions write themselves but the support
     request notice, which is in `apps/supabase/supabase/functions/support-notify/ticketNotice.ts`),
     `mailSettings.ts` (`fetchMailSettings`, the one read of a project's mail settings, and
     `mailSettingsOrEmpty`, its fallback to the empty settings), `mailBranding.ts` (`parseMailBranding`,
     `readAssetsOrigin` and `renderLinkMailHtml`: the logo and button of the sign-in and recovery mails,
     from the settings of the project the mail is for, the logo of the mail's locale before the default one,
     each colour and path checked and a logo kept only
     from that project's own `branding` folder), `escapeHtml.ts` (`escapeHtml`; its cases are in
     `mailTemplates.test.ts`),
     `mailTransport.ts` (`smtpTransportConfig`, `configuredSender`, `mailIdentity`, `composeMessage`), `mailer.ts`
     (`sendMail(mail, sender)`, the sender of the rendered mails: `sender` is a `MailSender`, the
     project's mail settings or the empty settings for a mail of the deployment, whose optional
     `replyTo` replaces the contact and `MAIL_REPLY_TO`; and `smtpEnv`, the one reader of the `SMTP_*` variables; no test of its own, since it imports
     `nodemailer`), `signInLink.ts` (`confirmPageUrl`, `mintAccountLink`, `isRedirectAdmitted`: the
     confirm-page link every mailed or copied link is), `linkMinter.ts` (`linkMinter`, the auth admin
     calls a link is minted with; no test of its own), `linkEligibility.ts` (`readLinkEligibility`, the
     database's answer to a link request), `deploymentChecks.ts` (the sign-up and redirect checks made
     before a link is issued), `clients.ts` (`secretClient`, `publishableClient`; the
     one importer of `@supabase/supabase-js`, every client sessionless; it has no test of its own:
     its sessionless shape is pinned in `account-access/flowConformance.test.ts`), `cors.ts`, `apiKeys.ts` (the one reader of the
     platform's API keys) and `apiKeyResolution.ts` (the key-selection rule it applies).
   - The defect this replaced: a `Deno.env.get('X') || fallback` chain fell back from `SITE_URL` to
     the Supabase API host, so an unset variable addressed candidate invite links at the API origin
     -- a link the recipient cannot use, from a deployment that reported no error at all.

8. **JWT segments are base64url, not base64.** RFC 7515 §2 has required base64url for JOSE
   segments since 2015, and Deno has no `Buffer`, so `Buffer.from(seg, 'base64url')` is
   unavailable inside an Edge Function. It is the **alphabet** that breaks, not the padding: `atob`
   implements WHATWG forgiving-base64 and accepts unpadded input at every length class a real JWT
   segment can produce, but rejects `-` and `_`. A function that decodes a segment itself must
   therefore translate `-` to `+` and `_` to `/` before `atob`, and decode the bytes as UTF-8
   with `TextDecoder` rather than read `atob`'s binary string. No function decodes a token today:
   `contestant-admin` verifies its caller through `auth.getUser()` and `user_can`, and
   `identity-callback` verifies the provider's token through `jose`.

9. **A mail's placeholder substitution is whitespace-tolerant and looks keys up FLAT.**
   `renderTemplate(text, vars)` in `functions/_shared/templateVars.ts`. A captured key containing
   a dot is one key whose text contains a dot -- **not** a path into a nested object.
   `private.mailing_variables` (`521-admin-mailing-rpcs.sql`) is the producer and emits its keys
   already dotted (`candidate.first_name`, `organization.name`,
   `nomination.constituency.name`) in a single flat JSONB object with no nesting anywhere. Resolving the
   `(?:\.\w+)*` group as a traversal would find nothing and break every placeholder in the product.

## pgTAP Testing Conventions

1. **Test infrastructure**: pgTAP extension loaded in `00-helpers.test.sql`. **139** files in
   `apps/supabase/supabase/tests/database/` (`00` to `99`, two files each numbered `59`, `60`, `61`, `78` and `99c`, with `00z`, `35a`, the five `39a` to `39e`, `99a` to `99z`;
   there is no file `13` and no `39`), in byte order of their names: `00-helpers` is the
   persistent-helper phase and runs its own smoke tests under `no_plan()`, `00z-invitation-link-witness`
   applies the test-only fixture `../fixtures/invitation-link-witness.psql` outside a transaction (so
   every later file finds `private.invitation_link_witness` and its two functions; the file is listed
   in `.prettierignore` because it holds a psql `\ir`), `99x`, `99y` and `99z` run under `no_plan()` too, and the other **132** declare plans summing to
   **6244**, `00z` included (measured 2026-12-28). A run reports 6401: those plus the 157 `no_plan()` assertions. Run with
   `supabase db reset` to reload helpers, then `supabase test db`. The largest file is
   `99p-account-operations.test.sql`, `plan (147)`; `07-rpc-security.test.sql` is `plan (47)`.
   - `39c-invitations-service-helpers.test.sql` counts only the `private.invitation_link_witness`
     records it opens, so the rows an E2E run leaves there (no teardown removes them) do not redden
     it. For the per-file plans, read them from the files:
   `git grep -n -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`.
   - The suite is run on a freshly reset database by every gate, so it is shown green on migrations
     plus `seed.sql` only; a run on a database that holds seeded or E2E data is unmeasured.

2. **Two-phase architecture**: Phase 1 (persistent helpers): `00-helpers.test.sql` creates
   functions OUTSIDE a transaction (COMMITted). These persist for subsequent test files.
   Phase 2+ (test transactions): each file runs in BEGIN/ROLLBACK. Calls `create_test_data()`
   for fresh fixtures, runs tests, ROLLBACKs for clean isolation.

3. **4 core helper functions**:
   - `test_user_id(name)`: returns predictable UUID for 8 test users (admin_a, admin_b,
     candidate_a, candidate_b, candidate_a2, organization_a, super_admin, account_admin_a).
   - `test_id(entity_name)`: returns predictable UUID for ~25 test entities.
   - `test_user_grants(name)`: returns the `public.grants` ROWS a named identity holds, as the
     fixture's authority map -- written down in exactly one place, and this is it. **There is no
     `test_user_roles`; 162-15 renamed it and the question it answered no longer exists.**
   - `test_seed_fixture_grants()`: writes the whole fixture's authority rows into `public.grants`.
     Whole-fixture deliberately: a per-identity write reddens assertions about an identity that was
     read about but never impersonated.
   - `set_test_user(role, user_id?, user_grants?)`: simulates an authenticated/anon user by setting
     role, request.jwt.claims and request.jwt.claim.sub via `set_config()`. The claim is projected
     from `public.grants` by `test_grants_claim`, the same path the Access Token Hook takes; `user_can`
     reads the table for the `sub`, so a file that edits the claim by hand changes nothing it decides. The third
     argument WRITES the rows it describes AND asserts they are set-equal to the table's projection;
     pass `'[]'::jsonb` when the identity's authority is already in the table. The call also records the user's
     acceptance of every project's terms of use, so a file that tests the acceptance itself first runs
     `SET LOCAL test.terms_of_use = 'as stored'`.

4. **User impersonation pattern**: Always call `set_test_user('authenticated',
test_user_id('admin_a'), test_user_grants('admin_a'))` before assertions, and `reset_role()`
   after to switch back to postgres superuser for fixture operations. A file that inserts its own
   grant rows passes `'[]'::jsonb` instead, so the claim comes from the table and from nowhere else.

5. **3 assertion patterns**:
   - Positive: `ok((SELECT count(*) ...)::integer >= 1, 'description')`.
   - Negative (silent no-op RLS): `lives_ok($$UPDATE ...$$, 'no error')` followed by
     `reset_role()` then `is((SELECT actual), expected, 'no effect')`.
   - Error: `throws_ok($$INSERT ...$$, '42501', NULL, 'cannot INSERT')`.

6. **Transaction boundary**: Every test file starts with
   `BEGIN; SET search_path = public, extensions; DROP TABLE IF EXISTS __tcache__;
SELECT plan(N); SELECT create_test_data();` and ends with
   `SELECT * FROM finish(); ROLLBACK;`. The `__tcache__` drop resets pgTAP state from previous
   files.

7. **Test data fixture**: `create_test_data()` creates a complete multi-tenant dataset: 2
   accounts, 2 projects, 8 auth.users, full entity hierarchy. Project A is `open_for_voters` and its
   entities and nominations are `confirmed`; Project B is neither. This enables testing both the
   public and the non-public direction, and cross-tenant isolation.

## Reviewing Database Changes

1. Every new content table has all common columns (id, project_id, name, external_id,
   etc.) with correct types and defaults. There is no per-row PUBLICATION column: 162-16 deleted the
   last of them, and public visibility is section 3.4's all-of rule. The one exception is `draft` on
   `questions` and `question_categories`, an editorial state that hides a row (and, on a category,
   every question in it) from everyone without `project.edit_questions` and is never a second answer
   to "is this public"; a new content table adds no such flag
2. New JSONB text columns follow locale-keyed format `{"en": "...", "fi": "..."}` -- never bare
   strings
3. RLS enabled on new tables with at least the standard 5-policy pattern (anon_select,
   authenticated_select, admin_insert, admin_update, admin_delete)
4. RLS policies use `(SELECT auth.uid())` and `(SELECT auth.jwt())` scalar subqueries -- never
   bare `auth.uid()` or `auth.jwt()`
5. RLS policies specify `TO anon` or `TO authenticated` -- never omit the role
6. Every function in `public` uses schema-qualified names and sets `search_path = ''`, SECURITY
   INVOKER or DEFINER alike, and a SECURITY DEFINER trigger function has EXECUTE revoked from
   PUBLIC, anon and authenticated (a trigger fires without it); `60-function-hardening.test.sql`
   fails on a function that misses either
7. New tables have B-tree indexes on project_id and any FK columns
8. Triggers follow naming convention: `set_updated_at`, `validate_{thing}`,
   `enforce_{constraint}`, `cleanup_{resource}`
9. New pgTAP tests follow the transaction boundary pattern (BEGIN/ROLLBACK) and use
   `create_test_data()` for fixtures
10. New test assertions use the correct pattern: `ok()` for positive, `lives_ok()`+`is()` for
    silent RLS denial, `throws_ok()` for expected errors
11. external_id system respected: composite unique partial index and immutability trigger added
    if new content table created
12. Bulk import/delete RPCs updated if new content table needs bulk operations (add to dependency
    order in `501-bulk-operations.sql`)
13. The change is one commit with three parts: the `schema/` edit, a new numbered migration
    appended after the last one, and its line in `migrations.manifest.json`; no listed migration is
    edited. `yarn check:schema-equivalence` passes, and the new migration is read before it is
    committed

### What `yarn db:lint:sql` does and does not reach

`apps/supabase/scripts/lint-schema.mjs` runs `supabase db lint` plus its own checks against a **live
local database** at `DATABASE_URL`, defaulting to `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.
It therefore requires `yarn db:start` first; against a stopped stack it reports nothing useful.

Two corrections worth knowing, because both made this gate report confidently wrong things:

- **The port default was `54332`** -- a database that exists nowhere in this project (`config.toml`
  binds Postgres to `54322`). The linter had been "passing" against a connection it never made.
- **The FK-index check compared misaligned column arrays.** `pg_constraint.conkey` is a **1-based**
  `smallint[]`; `pg_index.indkey` is an `int2vector`, which is **0-based**. Slicing both from 1
  compared the FK's columns against the index's _second..Nth_ columns, so **every single-column FK**
  came back `'{n}' = '{}'` and was reported as unindexed. `indkey` is now sliced from 0, and the
  check is scoped to `connamespace = 'public'` so the report is not dominated by Supabase-managed
  `auth.*` and `storage.*` tables the project cannot act on.

Check `0013` covers only the **"RLS enabled"** half of the standard policy pattern -- a table with
RLS on and a single policy passes it. Nothing checks the 5-policy shape, the `(SELECT auth.uid())`
scalar-subquery form, or the common-column set. Those are review items, not gate items; do not cite
`db:lint:sql` as evidence for them.

## Key Source Locations

- Schema files (the hand-edited source): `apps/supabase/supabase/schema/000-enums.sql` through `900-test-helpers.sql`
- Migrations (what `db reset` and `db push` apply, never edited once listed): `apps/supabase/supabase/migrations/` (the frozen baseline `00001_initial_schema.sql` and the appended migrations), listed with their sha256 in `apps/supabase/supabase/migrations.manifest.json`, whose `baseline.commit` is tagged `schema-baseline-00001`
- Invitations: `apps/supabase/supabase/schema/305-invitations.sql` (table, policies, code functions), `506-invitation-rpcs.sql` (seeding with the stated confirmation and nominations, the claim, the `service_role` helpers, `private.access_throttle` and `private.identity_registrations`); the test-only witness: `apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql`
- Schema linter: `apps/supabase/scripts/lint-schema.mjs` (`yarn db:lint:sql`)
- RLS policies: `apps/supabase/supabase/schema/302-rls.sql` (main), `303-column-grants.sql` (column restrictions), `400-storage.sql` (storage policies)
- Auth hooks: `apps/supabase/supabase/schema/301-auth-functions.sql`
- Validation triggers (nominations, entity immutability, entity type list, entity colour): `apps/supabase/supabase/schema/011-validation-functions.sql`
- Edge Functions: `apps/supabase/supabase/functions/account-access/`, `apps/supabase/supabase/functions/contestant-admin/`, `identity-callback/`, `mass-mail/`, `apps/supabase/supabase/functions/support-notify/`
- Support tickets: `apps/supabase/supabase/schema/113-support-tickets.sql` (the table), `513-support-ticket-rpcs.sql` (filing, queue, resolve, delete, purge, the notification trigger and claim); pgTAP `98-support-tickets.test.sql`, `99-support-queue.test.sql`
- Electoral structure: `apps/supabase/supabase/schema/514-structure-rpcs.sql` (the parent, link and shape rules, and the save, move, delete preview, delete and import RPCs); pgTAP `99d-admin-structure.test.sql`
- Entities as an administrator writes them: `apps/supabase/supabase/schema/515-admin-entity-rpcs.sql` (save, delete preview and delete); pgTAP `99e-admin-entities.test.sql`
- Nominations and invitations as an administrator sets them: `apps/supabase/supabase/schema/516-admin-nomination-rpcs.sql` (save and delete a nomination) and `523-admin-invitation-rpcs.sql` (codes in bulk, create with nomination and invitation, the invitation counts); pgTAP `99f-admin-nominations.test.sql`
- Import of entities and of a whole project: `apps/supabase/supabase/schema/517-admin-entity-import-rpcs.sql` (who can be reached, the two imports); pgTAP `99g-admin-entity-import.test.sql`
- Saving a project's settings: `apps/supabase/supabase/schema/518-admin-settings-rpcs.sql` (stored app settings member by member, the project's own columns); pgTAP `99h-admin-settings.test.sql`
- Official nomination list: `apps/supabase/supabase/schema/522-official-list-rpcs.sql`, `private.identity_identifiers` in `506-invitation-rpcs.sql`, `apps/frontend/src/lib/admin/nominations/officialList/` (the comparison, in the browser)
- Mass mail and announcements of invitations: `apps/supabase/supabase/schema/521-admin-mailing-rpcs.sql`, `apps/supabase/supabase/functions/mass-mail/massSend.ts`, `apps/supabase/supabase/functions/_shared/massMail.ts`; pgTAP `99k-admin-mailings.test.sql`
- Which questions a contestant is asked, and how many are unanswered: `apps/supabase/supabase/schema/520-contestant-question-counts.sql`; pgTAP `99j-contestant-question-counts.test.sql`
- Saving a project's reworded texts: `apps/supabase/supabase/schema/519-admin-text-rpcs.sql`; pgTAP `99i-admin-texts.test.sql`
- Bulk RPCs: `apps/supabase/supabase/schema/501-bulk-operations.sql`
- pgTAP tests: `apps/supabase/supabase/tests/database/` (`00-helpers` through `99l-official-list`)
- Nominations: `apps/supabase/supabase/schema/104-nominations.sql` (table, triggers, the constraint trigger), `011-validation-functions.sql` (the matrix and the trigger functions), `301-auth-functions.sql` (the `private` guards), `302-rls.sql` (the policies), `503-entity-rpcs.sql` (`get_entity_nominations`, `get_nomination_parent_options`, `set_entity_nominations`, `private.nomination_writable`, and the six private write rules `nomination_list_checked`, `nomination_versions_checked`, `nomination_object_checked`, `parent_nomination_resolved`, `nomination_parent_target` and `nomination_change_raised`)
- Supabase config: `apps/supabase/supabase/config.toml`
- Generated types: `packages/supabase-types/src/database.ts`
- Column/property maps: `packages/supabase-types/src/column-map.ts` (COLUMN_MAP, PROPERTY_MAP)
- Seed data: `apps/supabase/supabase/seed.sql`

## Cross-Skill Interfaces

- JSONB localization storage `{"en": "...", "fi": "..."}` maps to TypeScript `LocalizedString` in `@openvaa/app-shared`; this skill owns the SQL storage format and `get_localized()` function.
- DB enums (entity_type, question_type, category_type) must stay in sync with the data package's TypeScript equivalents (ENTITY_TYPE, QUESTION_TYPE, QUESTION_CATEGORY_TYPE).
- The nomination-shape matrix is stated twice, in `public.nomination_shape_rule` here and in `nominationShape.ts` of the data package (the data skill owns it). The four names of `NOMINATION_SHAPE` are held equal to the members of the enum `nomination_shape`, and a grid over the same sixteen cells is asserted on each side: `nominationShape.test.ts` and the nomination-shape section of `08-triggers.test.sql`. A change to one statement changes the other in the same commit.
- `packages/supabase-types/` provides the bridge: `database.ts` has generated Row/Insert/Update types per table; `column-map.ts` has bidirectional COLUMN_MAP (snake_case DB -> camelCase TS) and PROPERTY_MAP (reverse). Only maps columns where names differ (e.g., sort_order -> order, first_name -> firstName). Used by frontend data adapters.

## Reference Files

- For complete table column listings, triggers, indexes, and the COLUMN_MAP/PROPERTY_MAP bridge, read [schema-reference.md](schema-reference.md)
- For the role-capability matrix showing what each role can do on each table, read [rls-policy-map.md](rls-policy-map.md)
- For step-by-step guides to adding tables, RLS policies, and pgTAP tests, read [extension-patterns.md](extension-patterns.md)

## Freshness Record

**Reviewed 2026-08-29** (Phase 153, plan 153-08) at HEAD `7d6aaac47`, branch
`integration/ship-12-squash`. Previous baseline -- the last commit touching `.claude/skills/database/`
-- was `14afb2d80` (2026-08-17). `.claude/scripts/audit-skill-drift.sh` reported
`DRIFT 21 commits, 69 files` across this skill's two targets: `apps/supabase/` (18 commits, 66 files)
and `packages/supabase-types/` (3 commits, 3 files).

**Updated 2026-09-18** (Phase 162.1, plan 162.1-03): storage cleanup rewritten in Schema Conventions
§ 8 and Service Patterns § 4 -- single-object `net.http_delete`, the D-20 whitelist and own-folder
limits, folder enumeration on entity delete, `cleanup_old_answer_files`, the revoked EXECUTE, and the
`31-storage-cleanup.test.sql` / `storage-cleanup.spec.ts` split between enqueued and observed. The
2026-08-29 review below is otherwise unchanged.

**Updated 2026-10-02** (Phase 166, plan 166-04): entity identity now comes from grants alone. RLS and
Auth Patterns gains § 9 (the grant as the only link from a user to an entity, through
`private.caller_entity_ids`, editor role only, per project, `idx_grants_one_candidate_editor`,
`writeEntityGrant`'s named idempotent key, the `36` anon census); the indexing bullet for the dropped
entity link column and that column's entries in § 8's protected lists are removed; Service Patterns
§ 1's `identity-callback` bullet describes the grant-only link and the compensating delete.

**Updated 2026-10-06** (Phase 171, plan 171-02): `contestant_app_public_config` added. RLS and Auth
Patterns § 4 names the six anon-executable definer functions the § 8c census holds and describes the
new one; `schema-reference.md` and `rls-policy-map.md` carry its row, and the latter lists
`38-contestant-app-public-settings.test.sql` among the tests.

**Updated 2026-10-06** (Phase 173, plan 173-02): the caller's entities are a list. RLS and Auth
Patterns § 9 describes `get_user_entities` (one `jsonb` object with an `entities` array, one row even
for a caller with no entity) and `get_entity_user_data` (the editable row of one entity, or no row),
that neither raises, and that an entity is listed exactly when the read returns it, including under a
token older than a grant or one that outlives it. `schema-reference.md` carries both function rows.
`idx_grants_one_candidate_editor` and `writeEntityGrant` are as before.

**Updated 2026-10-07** (Phase 174, plan 174-07): the Edge Functions are `account-access`,
`identity-callback` and `send-email`. Service Patterns § 1 describes all three, `account-access`
as anonymous and asking the database; § 7 lists the variables each requires and names the three
directories of the `envConfig.ts` triplicate; § 8 and RLS and Auth Patterns § 9 name
the single-copy modules of that tree. The counts this skill
states (tables, policies, schema files, pgTAP files and assertions, the definer census of
`07-rpc-security.test.sql` § 8c) are not re-measured by this update.

**Updated 2026-11-12** (Phase 180, plan 180-02): the Edge Functions share modules through
`functions/_shared/`, and `yarn typecheck` type-checks them. Service Patterns § 1 says
`callerAuthority.ts` stays in `send-email/`, its one consumer, and moves to `_shared/` when a second
function needs it; § 7 says `envConfig.ts` exists once, in `_shared/`, with `placeholderAddress.ts`
beside it; § 8 keeps the base64url lesson without naming a module, the unused decoder having been
deleted. `yarn typecheck` runs `deno check` (Deno 2.9.6, the devDependency of `@openvaa/supabase`,
configured by `apps/supabase/supabase/functions/deno.json`) over every non-test module of the tree.
The 2026-10-07 table below is that date's record and is not rewritten. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| Edge Function directories, those holding an `index.ts` | 3 | `git ls-files 'apps/supabase/supabase/functions/*/index.ts' \| wc -l` |
| files in `functions/_shared/` | 4: `envConfig.ts`, `placeholderAddress.ts` and their tests | `git ls-files apps/supabase/supabase/functions/_shared` |
| copies of `envConfig.ts` and of `placeholderAddress.ts` under the functions tree | 1 and 1 | `git ls-files apps/supabase/supabase/functions \| grep -c -E '/envConfig\.ts$'`, the same for `placeholderAddress.ts` |
| modules `deno check` checks | 22, the tracked non-test `.ts` files under the functions tree | the `Check` lines of a cold run, `NO_COLOR=1 DENO_DIR=<an empty directory> yarn workspace @openvaa/supabase typecheck` |

No other count was re-measured by this entry.

**Updated 2026-10-07** (Phase 174, plan 174-10): the invitation model, and every count this skill
states about tables, policies, schema files, migrations, pgTAP files and assertions, and the definer
census. RLS and Auth Patterns gains § 10 (the promise mirrors `grants`; the authority map is the
policy; server-only columns come from a trigger and a transaction-local setting; `claim_invitations`
is the one definer function that writes `grants` for a user; the `service_role`-only helpers; the
limits) and § 4 names the eight functions of the `authenticated` census. `schema-reference.md` carries
the `invitations` table, the two `private` tables and every function of the model with its grantees;
`rls-policy-map.md` carries the three policies, the four members no policy reads and the three
same-permission exemptions. Reviewing § 13 and two Key Source Locations entries said that a schema
change is applied to two copies by hand and that `migrations/` holds three files; both now describe
the generated single migration. Each number, with the command that produced it on this date:

| Statement | Value | Command |
|---|---|---|
| tables in the applied `public` and `private` schemas | 21 and 4 | `select table_schema, count(*) from information_schema.tables where table_schema in ('public','private') and table_type = 'BASE TABLE' group by 1` |
| `CREATE TABLE` statements in the schema files | 25 | `git grep -h "^CREATE TABLE" -- apps/supabase/supabase/schema \| wc -l` |
| policies in `public` and in `storage` | 92 and 15, 107 in all | `select schemaname, count(*) from pg_policies where schemaname in ('public','storage') group by 1`; the linter's census line reads `policies examined: 107, tables partitioned: 21, permission members: 23` |
| schema files | 29 | `git ls-files apps/supabase/supabase/schema \| wc -l` |
| migration files | 1 | `git ls-files apps/supabase/supabase/migrations \| wc -l` |
| pgTAP files | 39 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l` |
| pgTAP assertions | 1706 in a run; 1697 planned in 38 files | the `Files=39, Tests=1706` line of `yarn workspace @openvaa/supabase test:db` on a freshly reset database; the sum of `plan (N)` over the files |
| definer functions of `public` that `anon` / `authenticated` can execute, trigger functions and test helpers apart | 6 / 8 | the two lists in § 8c of `07-rpc-security.test.sql` |
| Edge Function directories, and copies of `envConfig.ts` | 3 and 3, byte-identical | `ls apps/supabase/supabase/functions`; `cmp` of each pair |
| entries of `SAME_PERMISSION_ALLOW`, `REACHES_NEITHER_ALLOW`, `MECHANISM_HELPERS` | 3, 10, 5 | read from `apps/supabase/scripts/lint-schema.mjs` |
| members of `m17_unenforced_ratified` | 4 | read from `25-matrix-conformance.test.sql` |

**Updated 2026-10-09** (Phase 175, plan 175-13): the nominations lock, the frozen columns, the two
validation triggers, what `bulk_import` skips, and the pgTAP counts. Schema Conventions § 1 states the
validated shape of an entity's `color` and § 8 lists `enforce_entity_immutability` with the columns it
protects on each entity table and the two validation triggers; RLS and Auth Patterns § 6 describes the
lock as the app setting `access.nominationsLocked`, which policies ask it and who writes it, and § 8
says why the name columns are in the grants; Service Patterns § 2 names the skipped keys and where
`entity_type` is carried. `schema-reference.md` carries the trigger and function rows and the one
settings key the database reads; `rls-policy-map.md` carries the lock's paragraph, the protected
columns and four rows of its test table. The counts in the table above that this entry re-measured,
each on a database reset from the migration and `seed.sql` on this date:

| Statement | Value | Command |
|---|---|---|
| tables in the applied `public` and `private` schemas | 21 and 4 | the first command of the table above |
| policies in `public` and in `storage` | 92 and 15, 107 in all | the `pg_policies` query of the table above |
| schema files, migration files | 29, 1 | `git ls-files apps/supabase/supabase/schema \| wc -l`; the same over `migrations` |
| pgTAP files | 41 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l` |
| pgTAP assertions | 1888 in a run; 1879 planned in 40 files | the `Files=41, Tests=1888` line of `yarn workspace @openvaa/supabase test:db` on a freshly reset database; the sum of `plan (N)` over the files |
| lines of the pgTAP files | 37,275 | `cat` of the 41 files piped to `wc -l` |
| registrations of `enforce_entity_immutability`, `validate_entity_color`, `validate_entity_type_list` | 4, 4, 2 | `pg_trigger` joined to `pg_class` for the three names in `public` |
| lock columns on `projects` | 0 | `information_schema.columns` for `public.projects` |

The rows of the 2026-10-07 table for pgTAP files and assertions are superseded by these. Its other
rows (the definer census, the Edge Function directories, the linter's three lists, the ratified list)
were not re-measured by this entry.

**Updated 2026-10-09** (Phase 176, plan 176-19): `get_entity_nominations`, and the counts it moved.
RLS and Auth Patterns § 9 describes the third entity-scoped read -- its answer's keys, what `NULL`
and an empty array mean, its gate and why it is the one definer function of the three -- and § 4
names the nine functions of the `authenticated` census. `schema-reference.md` carries the function's
row and `rls-policy-map.md` its paragraph and the row of `42-entity-nominations.test.sql` in its test
table. The rows of the two tables above for pgTAP files, assertions and lines and for the
`authenticated` census are superseded by these, each measured on this date:

| Statement | Value | Command |
|---|---|---|
| tables in the applied `public` and `private` schemas | 21 and 4 | the first command of the 2026-10-07 table |
| policies in `public` and in `storage` | 92 and 15, 107 in all | the `pg_policies` query of the 2026-10-07 table |
| schema files, migration files | 29, 1 | `git ls-files apps/supabase/supabase/schema \| wc -l`; the same over `migrations` |
| pgTAP files | 42 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l` |
| pgTAP assertions | 1957 in a run; 1948 planned in 41 files | the `Files=42, Tests=1957` line of the gate driver's pgTAP row on a freshly reset database; the sum of `plan (N)` over the files |
| lines of the pgTAP files | 38,685 | `cat` of the 42 files piped to `wc -l` |
| definer functions of `public` that `anon` / `authenticated` can execute, trigger functions and test helpers apart | 6 / 9 | the two lists in § 8c of `07-rpc-security.test.sql` |

The Edge Function directories, the linter's three lists and the ratified list were not re-measured
by this entry.

**Updated 2026-10-11** (Phase 177, plan 177-21): nominations an entity defines. Schema Conventions § 7
describes the nomination shape and its four members, the matrix in `nomination_shape_rule`, the row rule,
the end-of-transaction rule as the schema's one constraint trigger and how a function forces it, and
the requested-name key; § 8 lists the nomination triggers. RLS and Auth Patterns § 4 names
`nomination_id_in_contest` and the eleven functions of the `authenticated` census; § 6 describes
`entity_delete_nominations`, the pairing of the parent policy by caller type and the four policies
that hold the lock; § 9 describes `get_nomination_parent_options` and `set_entity_nominations` and
states the parent of `get_entity_nominations` with its four keys. `schema-reference.md` carries the
`nomination_shape` row, the nominations table's foreign-key action, `created_by` and uniqueness key, the
four nomination triggers and the rows of the new functions; `rls-policy-map.md` carries the delete
policy, the organization editor's cell of `nomination.create_parent`, the two paragraphs on the new
functions and four rows of its test table. The rows of the tables above for policies, pgTAP files,
assertions and lines and for the `authenticated` census are superseded by these, each measured on this
date:

| Statement | Value | Command |
|---|---|---|
| tables in the applied `public` schema | 21 | `select count(*) from pg_tables where schemaname='public'` |
| policies in `public` and in `storage` | 93 and 15, 108 in all | the `pg_policies` query of the 2026-10-07 table |
| members of `grant_permission` and of `nomination_shape` | 23 and 4 | `pg_enum` joined to `pg_type` for the two names |
| schema files, migration files | 29, 1 | `git ls-files apps/supabase/supabase/schema \| wc -l`; the same over `migrations` |
| pgTAP files | 44 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l` |
| pgTAP assertions | 2312 in a run; 2303 planned in 43 files | the `Files=44, Tests=2312` line of the gate driver's pgTAP row on a freshly reset database; `git grep -h -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`, summed |
| lines of the pgTAP files | 46,693 | `cat` of the 44 files piped to `wc -l` |
| definer functions of `public` that `anon` / `authenticated` can execute, trigger functions and test helpers apart | 6 / 10 | `pg_proc` where `prosecdef`, with `has_function_privilege` for the two roles, less the trigger functions and `test_grants_claim` |
| the default of `elections.nomination_shape` | `organization_list_and_independents` | `information_schema.columns` for the column |
| constraint triggers on `public.nominations` | 1, `nominations_parent_required`, deferrable and initially deferred | `pg_trigger` for the table, `tgdeferrable` and `tginitdeferred` |
| permissions of the entity `editor` of an organization | seven, `nomination.create_parent` among them | `select unnest(public.grant_role_permissions('entity','editor','organization'))` |

The `private` schema's table count, the Edge Function directories, the linter's three lists and the
ratified list were not re-measured by this entry.

**Updated 2026-10-16** (Phase 178, plan 178-23): the sign-in, registration and recovery flow. RLS and
Auth Patterns § 2 names the mail hook and the hook census; § 4 states three definer censuses and the
fourth value of `contestant_app_public_config`; § 9 states `password_set` and
`private.caller_password_set`; § 10 states the registration-mode condition and
`recovery_link_request`; Service Patterns § 1 states the fourth operation of `account-access`.
`schema-reference.md` and `rls-policy-map.md` were not edited by this entry. Re-measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 45 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l` |
| pgTAP assertions | 2435 in a run; 2426 planned in 44 files | the `Files=45, Tests=2435` line of the gate driver's pgTAP row in `tests/e2e-runs/178-gates/178-20-close` (head `cc2651c32`; no test or schema file has changed since); `git grep -h -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`, summed |
| lines of the pgTAP files | 49,122 | `cat` of the 45 files piped to `wc -l` |
| schema files, migration files | 29, 1 | `git ls-files apps/supabase/supabase/schema \| wc -l`; the same over `migrations` |
| the three definer censuses and the hook census of `07-rpc-security.test.sql` | 6, 10, 9; 2 | the literal lists of § 8c and § 8d of the file |

A pgTAP run on this date did not complete: the `pg_prove` image was absent from the local Docker VM and
its pull did not finish, so the run count above is the 2026-10-14 run's. Tables, policies, enums and the
Edge Function directories were not re-measured by this entry.

The table and the sections below it that predate this entry state counts as of their own dates (17
tables, 97 policies, 24 schema files, 3 migrations on 2026-08-29); they are a record and are not
current. Statements this update did not check and that an agent should measure before relying on them:
the "4 enums" heading in Schema Conventions § 5 (the applied `public` schema holds eight enum types),
the "11 content tables" of the external-id system, and the fixture sizes under pgTAP § 3 and § 7.

**Updated 2026-10-18** (Phase 177.1, plan 177.1-07): an invitation states its entity's confirmation and
nominations, and the nomination writers share three private functions. RLS and Auth Patterns § 4
names `private.nomination_list_checked`, `private.nomination_object_checked` and
`private.parent_nomination_resolved` beside `nomination_id_in_contest`; § 9 states the bound of 1000,
the cross-project refusal, the functions `set_entity_nominations` asks and its EXECUTE as the
catalogue lists it; § 10 states `create_invitations`' three parameters, the `nominations` key and the
answer, and corrects the stored matrix of `seed.sql`'s default project; pgTAP § 1 drops the unscoped
witness count of file 39. `schema-reference.md` carries the three private functions, the
`set_entity_nominations` row and the three-parameter `create_invitations` row; `rls-policy-map.md` the
write-side paragraph, the `nomination_id_in_contest` row and the test rows of files 39, 46 and 47.
The commits under the targets since the 2026-10-16 entry (`bf3218bd3`): `a94d6ce2e` (`seed.sql`'s
default project stores a registration-mode matrix), `44211df80` `20a32b96e` `f074142d8` `91969bebb`
(the three private functions, file 46), `fc01c81e6` `764936c45` (files 39 and 47), `d204c3e12`
`d65814195` (`create_invitations`, the migration and `database.ts`), `dbfe44fdf`
(`apps/supabase/README.md`). Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 47 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l` |
| pgTAP assertions | 2603 in a run; 2594 planned in 46 files | the `Files=47, Tests=2603` line of the gate driver's pgTAP row in `tests/e2e-runs/177.1-gates/177.1-review-fix` (head `2ec1ec392`); `git grep -h -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`, summed |
| lines of the pgTAP files | 53,569 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| xargs cat \| wc -l` |
| schema files, migration files | 29, 1 | `git ls-files apps/supabase/supabase/schema \| wc -l`; the same over `migrations` |
| functions the schema creates in `private` | 28, of which 3 in `503-entity-rpcs.sql` (25 at `a94d6ce2e`) | `git grep -h -E '^CREATE (OR REPLACE )?FUNCTION private\.' -- apps/supabase/supabase/schema \| wc -l`, and the same over `503-entity-rpcs.sql` |
| policies the schema creates | 108, unchanged | `git grep -h -E '^CREATE POLICY' -- apps/supabase/supabase/schema \| wc -l` |
| `create_invitations` in the catalogue | one row, `(uuid, jsonb, boolean)`, no parameter default, EXECUTE for `authenticated` and `service_role` and not `anon` | `pg_proc` for the name with `pronargdefaults` and `has_function_privilege`, read on the reset database of gate run `177.1-04-db` (`tests/e2e-runs/177.1-unit/177.1-04-catalogue.txt`) |

The definer censuses of `07-rpc-security.test.sql` are unchanged: the three new functions are SECURITY
INVOKER. Tables, enums, the Edge Function directories and the linter's lists were not re-measured by
this entry.

**Updated 2026-10-20**: the migration model. The paragraph of Backend Overview that begins "**The
migrations are frozen**", Reviewing § 13, the Key Source Locations entry for the migrations and the
description line state the frozen baseline `00001_initial_schema.sql`, the appended numbered
migrations, `migrations.manifest.json` and `yarn check:schema-equivalence`. The entries above that
speak of a generated single migration describe the model of their own dates. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| migration files | 1 | `git ls-files apps/supabase/supabase/migrations \| wc -l` |
| entries of `migrations.manifest.json` | 1, the baseline | `node -e` reading `migrations.length` of the file |

No other count was re-measured by this entry.

**Updated 2026-10-22** (Phase 179, plan 179-22): the two Edge Functions the identity provider's
registration runs through. Service Patterns § 1 states `identity-callback` as it is served: the
server's credential first, the project from the request, the matrix decision before any write,
the invite recipe, `resolveOwnEntity`, the `app_metadata` it writes and its closed results; and
`account-access`'s fifth operation, `confirm-address`, with the caller's own token, its order and
the accepted auth-service oracle. § 7 lists `identity-callback`'s required variables, the server's
credential among them and neither `PUBLIC_PROJECT_ID` nor `SITE_URL`. RLS and Auth Patterns § 9's
last bullets describe the own-entity lookup through the `registered_entities` record confirmed by a
live grant. `schema-reference.md` and `rls-policy-map.md` were not edited by this entry, and no
count was re-measured.

**Updated 2026-10-26** (Phase 179.1, plan 179.1-05): the answers lock. RLS and Auth Patterns § 4 names
`project_answers_locked` among the eleven policy-only helpers; § 6 states the self-update policies'
conjunct and the answers lock beside the nominations lock; § 9 names `set_entity_nominations`' refusal;
Service Patterns § 4 the storage write it refuses. `schema-reference.md` carries the helper's row, the
two settings keys and the refusals of `upsert_answers`, `set_entity_nominations` and `storage_path_can`;
`rls-policy-map.md` the two locks' paragraph, the matrix cell and the storage mapping cell, and the row of
`55-answers-lock.test.sql`. Measured on this date: the pgTAP suite on a freshly reset database reads
`Files=55, Tests=2796` (`tests/e2e-runs/179.1-unit/179.1-05-pgtap-green-2.log`); migrations 16
(`git ls-files apps/supabase/supabase/migrations | wc -l`). No other count was re-measured.

**Updated 2026-10-26** (Phase 179.1, plan 179.1-09): `identity-callback` finds or creates an identity's
entity through one call of `identity_entity_find_or_create`. RLS and Auth Patterns § 9's last bullets and
Service Patterns § 1's `identity-callback` bullet describe the call, the look-up after a failed invite and
the `app_metadata` write made after the call without the record; the bullet on `writeEntityGrant` and the
compensating delete are gone with the modules `candidateRecord.ts`, `organizationRecord.ts` and
`entityGrant.ts`. `schema-reference.md`'s grant-key paragraph no longer names `writeEntityGrant`. No count
was re-measured.

**Updated 2026-11-20** (review fixes of the backend slice): contestant editing, the registrations table,
the identity provider's entry, the renamed email helpers and throttle, the test-only witness and the
nomination write. Schema Conventions § 7 and § 8 name `nomination_admission`, `nomination_requests_parent`
and the constraint trigger `validate_nomination_parent_required`; RLS and Auth Patterns § 4 the ten
policy-only helpers, the three censuses of `07-rpc-security.test.sql` § 8c as they stand,
`identity_entity_find_or_create` under the account's row lock with `private.identity_registrations`,
`nomination_parent_target` and `get_public_app_settings`; § 6 `access.contestantEditing` and
`private.project_contestant_editing`; § 9 `get_user_entities`' `organization`, `get_caller_account_state`,
`writable`, `p_expected_versions` and several nominations per election; § 10 the 39a-39e files,
`email_*`, `private.access_throttle`, the closed Contestant App and `identity_provider_entity_types`;
Service Patterns § 1 and § 7 `account-access`'s `PUBLIC_PROJECT_ID`, `identity_account_find`, the
`invited` answer and the six modules of `_shared/`. `schema-reference.md` and `rls-policy-map.md` carry
the same names. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 64, 63 of them with a plan | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l`; `git grep -L -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'` |
| planned pgTAP assertions | 2940 | `git grep -h -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`, summed |
| lines of the pgTAP files | 62,480 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| xargs cat \| wc -l` |
| tables the schema creates in `public` and `private` | 21 and 3 (`access_throttle`, `deployment_settings`, `identity_registrations`) | `git grep -h -E "^CREATE TABLE" -- apps/supabase/supabase/schema` |
| policies the schema creates | 108 | `git grep -h -E '^CREATE POLICY' -- apps/supabase/supabase/schema \| wc -l` |
| functions the schema creates in `private` | 44 | `git grep -h -E '^CREATE (OR REPLACE )?FUNCTION private\.' -- apps/supabase/supabase/schema \| wc -l` |
| schema files, migration files, manifest entries | 29, 1, 1 | `git ls-files apps/supabase/supabase/schema \| wc -l`; the same over `migrations`; `migrations.length` of the manifest |
| the definer censuses (anon / authenticated / service role) and the policy-only helper census | 6 / 11 / 15; `10/0/10` | the literal lists of § 8c and § 8d of `07-rpc-security.test.sql` |
| files in `functions/_shared/` | 12: six modules and their tests | `git ls-files apps/supabase/supabase/functions/_shared` |

No pgTAP run was made for this entry, so the run total is not stated.

**Updated 2026-11-21** (review follow-up): the refusal codes. RLS and Auth Patterns § 6 and § 9 state the
`OV001`–`OV006` refusal codes, `get_user_entities` without the account's facts and
`private.nominations_listed_under`; § 10 states that `'locked'` contestant editing closes registration.
`schema-reference.md` and `rls-policy-map.md` carry the same. Migration `00002_refusal_codes.sql` makes
the change. Re-measured on this date: 2964 planned pgTAP assertions, 42 functions created in `private`,
and 2 migration files and manifest entries; no other count was re-measured and no pgTAP run was made.

**Updated 2026-11-21** (PR 898 review fixes): the drift audit reported `DRIFT 2 commits, 3 files` under
`apps/supabase/` since `0d9c1535`. `f90940ca` moved the label the recovery mail names from
`contestantApp.login.forgotPassword` to `common.account.forgotPassword` (`mailTemplates.ts`'s comment and
its test's catalogue read); `7034cab9` moved the frontend's call of `identity-callback` into
`apps/frontend/src/lib/server/auth/identityCallback.ts`, leaving the secret's read in the callback route,
and `flowConformance.test.ts` now reads both. Service Patterns § 1 names the label and § 7 the two
frontend files. No schema, policy, function or pgTAP file changed, so no count was re-measured and
`schema-reference.md` and `rls-policy-map.md` are unchanged.

**Updated 2026-11-28** (Phase 198, plan 198-01): the account lookups use indexes. Migration
`00009_account_lookup_indexes.sql` adds `private.identity_match_values` (one row per account holding an
`identity_match_value`, indexed on it, RLS with no policy, every API role revoked), the definer trigger
function `private.sync_identity_match_value` and the trigger `sync_identity_match_value` on `auth.users`
(after insert and after an update of `raw_app_meta_data`), and backfills the table. `identity_account_find`
probes that table and the auth service's `users_instance_id_email_idx`; `private.email_holds_grant_in_project`
and `private.caller_pending_email_taken` compare `lower(email)` under the nil instance id so that index
serves them. `60-account-lookup-indexes.test.sql` proves it over 5000 accounts with
`pg_stat_xact_all_tables` deltas; `39c`'s private-table listing names the new table. Backend Overview,
§ 9's `get_caller_account_state` paragraph and the pgTAP counts are updated; `schema-reference.md` carries
the table and the three rows. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 66, 65 of them with a plan | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l`; `git grep -L -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'` |
| planned pgTAP assertions | 3042 | `git grep -h -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`, summed |
| lines of the pgTAP files | 64,414 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| xargs cat \| wc -l` |
| tables the schema creates in `public` and `private` | 21 and 5 (`access_throttle`, `deployment_settings`, `feedback_rate_limits`, `identity_match_values`, `identity_registrations`) | `git grep -h -E "^CREATE TABLE" -- apps/supabase/supabase/schema` |
| functions the schema creates in `private` | 44 | `git grep -h -E '^CREATE (OR REPLACE )?FUNCTION private\.' -- apps/supabase/supabase/schema \| wc -l` |
| schema files, migration files | 30, 6 | `git ls-files apps/supabase/supabase/schema \| wc -l`; the same over `migrations` |

**Updated 2026-12-01** (Phase 202, plan 202-01): the project's default locale is readable by the
frontend. Migration `00011_project_default_locale.sql` adds `public.project_default_locale(uuid)`, a
STABLE SECURITY DEFINER SQL function with an empty search_path that answers `projects.default_locale`
(NULL for a missing project, whether or not the project is open), EXECUTE to anon and authenticated.
`62-project-default-locale.test.sql` proves its properties, rights and answers; `07-rpc-security.test.sql`
§ 8c's anon and authenticated censuses name it (seven and twelve). Backend Overview, RLS and Auth
Patterns § 1's helper list and census, the pgTAP counts and `schema-reference.md`'s function table are
updated. Measured on this date (the new file counted on disk before it was staged):

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 67, 66 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql` |
| planned pgTAP assertions | 3110 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| lines of the pgTAP files | 64,882 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| schema files, migration files | 30, 8 | `ls apps/supabase/supabase/schema \| wc -l`; the same over `migrations/*.sql` |

**Updated 2026-12-24** (branding beside per-project settings): `get_public_app_settings` answers seven
settings values and ten branding members, and `account_access_mail_settings` answers `branding` beside
`locales`, `senderName` and `adminContact`; their bodies are those of `schema/` in
`00053_public_partner_logos.sql` and `00055_mail_logo_per_locale.sql`, the last migrations that define them. RLS and
Auth Patterns § 4 and Service Patterns § 7 describe them, `ASSETS_URL` and `mailBranding.ts`. Measured on
this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 112, 111 of them with a plan (`00-helpers` has none) | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l`; `git grep -L -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'` |
| planned pgTAP assertions | 5232 | `git grep -h -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`, summed |
| pgTAP run | `Files=112, Tests=5241`, PASS: the 5232 planned and the 9 of `00-helpers` | `yarn workspace @openvaa/supabase test:db` on a freshly reset database |
| lines of the pgTAP files | 104,640 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| xargs cat \| wc -l` |
| migration files, manifest entries | 56, 56 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; `migrations.length` of the manifest |
| schema files | 43 | `ls apps/supabase/supabase/schema \| wc -l` |
| `CREATE POLICY` in the schema files | 116 | `git grep -h -E '^CREATE POLICY' -- apps/supabase/supabase/schema \| wc -l` |

No other count was re-measured.

A data migration is tested in pgTAP by storing the old values and running the migration's own statements
again, read from `supabase_migrations.schema_migrations`, as `99c-logo-and-favicon-without-alt.test.sql` does.

**Updated 2026-12-23** (tenancy review fixes): Service Patterns § 1 and § 7 name
`readProjectResolution`, `projectResolution`, `sendMail(mail, sender)`, `hostlessProject` and the
projects without a primary host that `contestant-admin` serves, `ticketNotice.ts` and the log word
`supportTicketNotice`; RLS and Auth Patterns § 4 names the four support ticket functions of the
`authenticated` census; the Key Source Locations carry no file counts. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 110, 109 of them with a plan (`00-helpers` has none) | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l`; `git grep -L -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'` |
| planned pgTAP assertions | 5185 | `git grep -h -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`, summed |
| pgTAP run | `Files=110, Tests=5194`, PASS: the 5185 planned and the 9 of `00-helpers` | the closing line of the last full run on this tree, made before this entry |
| lines of the pgTAP files | 103,579 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| xargs cat \| wc -l` |

No other count was re-measured.

**Updated 2026-12-22** (Phase 274, after its verification): the Edge Function text of Service
Patterns names the served-project decision (`servedProject`) in both modes, the variables each function
reads, and `_shared/servedProject.ts` and `servedProjectEnv.ts`; the redirect check names the link's own
origin; the counts of pgTAP Testing Conventions § 1 are brought level with Backend Overview's.

**Updated 2026-12-21** (Phase 274, plan 274-04): the headline counts of the description and of Backend
Overview are re-measured after the multi-tenant migrations (now `00042`–`00050`; `00038`–`00046` when measured, before the four Branding migrations came in below them) (tenancy data model, archived
feedback, the authority queue and audit, per-project settings and locales, mail names, the primary host,
support tickets, the central admin recovery). The body was updated by those phases; only the counts are
new here. Each number, with the command that produced it on this date, on a database reset from the 46
migrations and `seed.sql`:

| Statement | Value | Command |
|---|---|---|
| migrations applied, migration files | 46, 46 | `scripts/stack-slot.sh exec node_modules/.bin/supabase migration list --workdir apps/supabase`; `git ls-files apps/supabase/supabase/migrations \| wc -l` |
| tables in the applied `public` and `private` schemas | 25 and 5; 6 in `private` after a pgTAP run, which adds the test-only `invitation_link_witness` | `select table_schema, count(*) from information_schema.tables where table_schema in ('public','private') and table_type = 'BASE TABLE' group by 1` |
| `CREATE TABLE` statements in the schema files | 30 (25 `public`, 5 `private`; `project_domains`, `support_tickets` and `private.admin_contact_opt_ins` among them) | `git grep -h "^CREATE TABLE" -- apps/supabase/supabase/schema \| wc -l` |
| policies in `public` and in `storage` | 101 and 15, 116 in all; 116 `CREATE POLICY` in the schema files | `select schemaname, count(*) from pg_policies where schemaname in ('public','storage') group by 1`; `git grep -h -E '^CREATE POLICY' -- apps/supabase/supabase/schema \| wc -l` |
| members of `grant_permission`, `grant_scope_type`, `grant_role_type`, `nomination_shape` | 23, 4, 2, 4 | `pg_enum` joined to `pg_type` for the four names; the 23 literals of `CREATE TYPE public.grant_permission` in `000-enums.sql` |
| schema files | 42, `000-enums.sql` through `900-test-helpers.sql` | `git ls-files apps/supabase/supabase/schema \| wc -l` |
| pgTAP files | 108, 107 of them with a plan | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| wc -l`; `git grep -L -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'` |
| planned pgTAP assertions | 5147 | `git grep -h -E "^  plan \(" -- 'apps/supabase/supabase/tests/database/*.test.sql'`, summed |
| pgTAP run | `Files=108, Tests=5156`, PASS | `yarn workspace @openvaa/supabase test:db` on a freshly reset database |
| lines of the pgTAP files | 102,432 | `git ls-files 'apps/supabase/supabase/tests/database/*.test.sql' \| xargs cat \| wc -l` |
| Edge Function directories | 9: `account-access`, `contestant-admin`, `identity-callback`, `limit-notify`, `mass-mail`, `password-sign-in`, `support-notify`, `user-notice`, `voter-session` (beside `_shared` and `deno.json`) | `ls apps/supabase/supabase/functions` |

The dated entries below keep the counts of their own dates. No other count was re-measured.

**Updated 2026-12-18** (PR #962 review fixes): this branch's migrations are folded into a contiguous
`00033`–`00037`. `00033_question_drafts.sql` also carries `private.question_hidden_as_draft(boolean,
uuid)` (a question's own draft flag or its category's), on which `question_is_draft`, the anonymous and
authenticated question SELECT policies, `get_questions` and the storage read path decide, and the storage
functions: a draft question's or draft category's file is public to nobody, and reading it asks
`project.edit_questions`. `00034_question_integrity_guards.sql` adds `public.effective_selection_bounds`
(the ranking branch of `validate_answer_value` and the multiple-choice fit both ask it) and moves the fit to
`private.multiple_choice_selection_fits`. `00035` adds `private.resolve_project_ref` and names the scope
arrays `scope_keys` / `scope_collections`. `00036_question_order_keys.sql` holds the `double precision`
order keys with their finite checks, `get_questions` and `admin_reorder_questions(uuid, jsonb, jsonb)`,
whose third parameter is `p_order_keys`. `00037_admin_import_questions.sql` holds
`private.question_stored_answers`, `private.answer_misfit_reason` (formerly the fit helper; NULL when the
answer fits), `validate_question_type_change`, `admin_question_answers_fit` and `admin_import_questions`,
which writes `[]` for a JSON-null scope. `00-helpers.test.sql` gains `test_sqlstate_as` and
`test_backdate_version`. A draft hides the question, not answers already stored on the entity rows.
Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 92 | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| planned pgTAP assertions | 4142 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| pgTAP run | `Files=92, Tests=4151`, PASS | `npx supabase test db` on a freshly reset database |
| lines of the pgTAP files | 87,200 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 37, 37 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; `node scripts/assert-migrations-frozen.mjs` |
| schema files | 35 | `ls apps/supabase/supabase/schema \| wc -l` |

**Updated 2026-12-16** (Phase 248, plan 248-06): question import. Migration
`00039_admin_import_questions.sql` (folded into `00037`) adds `public.admin_import_questions(uuid, jsonb, jsonb)`
(`p_project_id, p_data, p_versions` -> `jsonb`; plpgsql, VOLATILE, SECURITY INVOKER, empty
search_path; EXECUTE revoked from PUBLIC and anon, granted to authenticated). It asks
`project.edit_questions` first (42501), refuses a malformed `p_data` (not an object of
`question_categories` and `questions` arrays, an item without a non-empty text `external_id`, an
item naming `project_id`, `id`, `image`, `created_at`, `updated_at`, `category_id`, `election_ids`
or `constituency_ids`, a reference that is not `{"external_id"}` or an array of them) and a
malformed `p_versions` (not an array of `{kind: category|question, external_id, updated_at}`
entries with a valid timestamp or null, or an item no entry names) with 22023, locks the project's
categories and then its questions `FOR UPDATE` in id order, and compares each entry's version with
the stored row: a differing version, a row the project lacks, or null for a row that exists is
`OV007` (`<kind> <external_id> changed since the preview`). Every refusal comes before the first
write. Each item is stamped with `p_project_id`; an item for a stored question is completed with the
stored `type`, category, `choices` and `custom_data` for each it leaves out (bulk_import's upsert
checks the row as an insert first), and a JSON null in place of `elections` / `constituencies`
writes NULL (all). Then one `bulk_import` call writes everything and its counts are returned; a
write it or a trigger refuses (a missing choice list, `OV012` from the answer guard) aborts the
whole call. `public.admin_question_answers_fit(uuid, jsonb)` (`p_project_id, p_questions` ->
`TABLE (external_id text, fits boolean)`; plpgsql, STABLE, SECURITY INVOKER; the same grants)
answers, for each submitted `{external_id, type, choices, custom_data}` naming a question of the
project (drafts included, in submitted order; a left-out key stands for the stored value, a JSON
null for no value), whether every stored candidate and organization answer fits the submitted
values; it writes nothing, takes no lock, answers no row and raises nothing to a caller without
`project.edit_questions`, answers no row for an unknown external id, and refuses a `p_questions`
that is not an array of objects with a text `external_id` and a known type with 22023. The import
preview asks it instead of a rolled-back update. Both decide through two new helpers in
`105-answers.sql`, `private.question_change_rechecks_answers(question_type, jsonb, jsonb,
question_type, jsonb, jsonb)` (SQL, IMMUTABLE) and `private.answer_fits_question_change(jsonb,
question_type, jsonb, jsonb, question_type, jsonb, jsonb)` (now `private.answer_misfit_reason`; plpgsql, STABLE, NULL when the answer
fits, else the reason; neither is SECURITY DEFINER, EXECUTE granted to anon, authenticated and
service_role), on which `validate_question_type_change` is re-created, refusing exactly what it
refused before with the same `OV012` and message. `84-admin-import-questions.test.sql` (61
assertions, every description prefixed `IMPORT: `) proves the refusals, the all-or-nothing write, the
completion of omitted keys and the fits answers. Backend Overview's pgTAP line, Schema Conventions
§ 3's edit-protection bullet and the refusal codes are updated; `schema-reference.md` carries the
four function rows and `rls-policy-map.md` the two public functions' permission rule. The
`07-rpc-security.test.sql` § 8d policy-only census is still `'11/0/11'` (the helpers are not
definer functions and not policy-only) and the § 8c definer censuses are unchanged (both new public
functions are INVOKER). Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 92, 91 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql` |
| planned pgTAP assertions | 4139 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| lines of the pgTAP files | 87,068 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 39, 39 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; the census line of `yarn assert:migrations-frozen` |
| schema files | 35 | `ls apps/supabase/supabase/schema \| wc -l` |

The pgTAP run was not re-run by this update (Phase 247's close recorded `Files=92, Tests=4148`,
PASS). No other count was re-measured.

**Updated 2026-12-14** (Phase 246, plan 246-04): question order keys. Migration
`00037_question_order_keys.sql` (now `00036`) makes `sort_order` of `question_categories` and `questions`
`double precision` (every stored value carries over; every other table keeps `integer`), drops
`admin_reorder_questions(uuid, jsonb)` and adds `admin_reorder_questions(uuid, jsonb, jsonb)`: the
whole arrangement plus the new keys of the rows that move, refused with 22023 for a malformed key
list and with `OV013` when the order the keys give is not the arrangement, writing only the rows
whose key changes. `get_questions` orders the questions by their category first. The admin writer
diffs each sibling list with `@openvaa/app-shared`'s `diffToMoves` (now `orderKeyMoves`) and places a new category with
`keyBetween` (now `orderKeyBetween`). `83-admin-reorder-questions.test.sql` is rewritten for keys (44 assertions).
`schema-reference.md` (the two columns, "Question order" and the function row), `rls-policy-map.md`
and this file's refusal-code and row-count notes are updated. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 91, 90 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql` |
| planned pgTAP assertions | 4074 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| pgTAP run | `Files=91, Tests=4083`, PASS | `yarn workspace @openvaa/supabase test:db` on a freshly reset database |
| lines of the pgTAP files | 85,685 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 37, 37 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; the census line of `yarn assert:migrations-frozen` |

No other count was re-measured.

**Updated 2026-12-14** (Phase 245, plan 245-12): the question order. Migration
`00036_admin_reorder_questions.sql` adds `public.admin_reorder_questions(uuid, jsonb)` (plpgsql,
INVOKER, EXECUTE authenticated only): one call stores the order of every category of a project and
of every question in each, for a holder of `project.edit_questions` (42501 otherwise), refusing an
order of the wrong shape with 22023 and one whose set differs from the stored one with the new code
`OV013`; only moved rows are written, and an UPDATE's row-count shortfall refuses the whole order
with 42501. `83-admin-reorder-questions.test.sql` (25 assertions) proves it, and pins that a question
delete removes its answers and that a category holding questions cannot be deleted (23503). RLS and
Auth Patterns' refusal codes and its invoker-rights row-count rule, `schema-reference.md` (function
row and "Question order") and `rls-policy-map.md` are updated. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 91, 90 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql` |
| planned pgTAP assertions | 4055 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| pgTAP run | `Files=91, Tests=4064`, PASS | `yarn workspace @openvaa/supabase test:db` on a freshly reset database |
| lines of the pgTAP files | 85,228 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 36, 36 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; the census line of `yarn assert:migrations-frozen` |

No other count was re-measured.

**Updated 2026-12-13** (restack on `akita-ship-wip`): this branch's three migrations follow akita's
`00026`–`00032` as `00033_question_drafts.sql`, `00034_question_integrity_guards.sql` and
`00035_bulk_import_question_scope_links.sql`, and their pgTAP files as `80-question-drafts`,
`81-question-integrity-guards` and `82-bulk-import-question-scope-links` (akita holds `78-category-type` and
`79-admin-job-store`). `enforce_row_version` leaves akita's `merge_question_custom_data_locale` unchecked, pinned in
`81-question-integrity-guards.test.sql`. The per-phase entries below name the new numbers; their measured counts
are those of their date. Counts: pgTAP files 90 planning 4030 assertions, migrations and manifest entries 35.

**Updated 2026-12-13** (review leftovers): a ranking choice id is blank as `private.blank_trimmed` judges it.
Migration `00029_ranking_choice_id_blank_trimmed.sql` re-issues `validate_question_choices` with the
blank check asking `private.blank_trimmed` in place of the regular expression `\s`, so an id of no-break
spaces, ideographic spaces or byte order marks only is refused too. `76-preference-order-questions.test.sql`
gains one assertion; Schema Conventions § 3 and `schema-reference.md`'s function row are updated. Counts:
pgTAP files 85 planning 3885 assertions, migrations and manifest entries 29.

**Updated 2026-12-13** (Phase 244, plan 244-05): question scope link keys and the question interchange
format. Migration `00035` (numbered `00029` until the restack) lets `bulk_import` take `elections` and `constituencies` on `question_categories`
and `questions` items as scope link keys, resolved in the item's project before the upsert into
`election_ids` / `constituency_ids`; `82-bulk-import-question-scope-links.test.sql` (25 assertions) proves
them. Service Patterns § 2 states the scope link keys beside the join link keys, `BULK_IMPORT_LINK_KEYS`
and its parity test, and that the question interchange format of `@openvaa/app-shared` writes through
them; `schema-reference.md`'s `bulk_import(jsonb)` row names them. Backend Overview's pgTAP line is
updated. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 88, 87 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql` |
| planned pgTAP assertions | 3972 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| lines of the pgTAP files | 83,074 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 29, 29 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; the census line of `yarn assert:migrations-frozen` |

No other count was re-measured.

**Updated 2026-12-13** (Phase 243, plan 243-02): question integrity guards. Migration
`00034_question_integrity_guards.sql` (numbered `00028` until the restack) adds `public.multiple_choice_selection_fits(jsonb, jsonb, jsonb)` (now `private.`)
(IMMUTABLE), `public.validate_question_category_project()` (SECURITY DEFINER, EXECUTE revoked) with its
triggers on `questions` and `question_categories` (23514), `public.enforce_row_version()` with its two
`enforce_row_version` triggers (OV007 on a stale `updated_at`, 22023 on NULL) and
`public.admin_question_answer_counts(uuid)` (INVOKER, `project.edit_questions`), and re-creates
`validate_question_type_change` (the multiple-choice bounds arm; every refusal `OV012`).
`81-question-integrity-guards.test.sql` (36 assertions) proves them. Backend Overview's pgTAP line,
Schema Conventions § 3 and § 8, the refusal codes (`OV007` widened, `OV012` added) are updated; so are
`schema-reference.md` and `rls-policy-map.md`. Multiple-choice answers stay unchecked against the
bounds at write time (a pending todo). Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 87, 86 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql` |
| planned pgTAP assertions | 3947 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| lines of the pgTAP files | 82,451 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 28, 28 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; the census line of `yarn assert:migrations-frozen` |
| schema files | 35 | `ls apps/supabase/supabase/schema \| wc -l` |

No other count was re-measured.

**Updated 2026-12-12** (Phase 242, plan 242-03): draft questions and categories. Migration
`00033_question_drafts.sql` (numbered `00027` until the restack) adds `draft boolean NOT NULL DEFAULT false` (last) to `questions` and
`question_categories`, the helpers `private.question_category_is_draft` and `private.question_is_draft`,
re-creates the four question and category read policies (draft term; an authenticated
`project.edit_questions` arm), and re-creates `get_questions` (drafts excluded for every caller) and
`validate_answers_jsonb` (`OV011`). `80-question-drafts.test.sql` (41 assertions) proves the role
matrix, the defaults, the refusals and answer retention. Backend Overview's pgTAP line, Schema
Conventions § 3, the policy-only helper census, the refusal codes and Reviewing item 1 are updated;
so are `rls-policy-map.md`, `schema-reference.md` and `extension-patterns.md`. Measured on this date:

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 86, 85 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql` |
| planned pgTAP assertions | 3911 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| lines of the pgTAP files | 81,264 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 27, 27 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; the census line of `yarn assert:migrations-frozen` |
| schema files | 35 | `ls apps/supabase/supabase/schema \| wc -l` |

No other count was re-measured.

**Updated 2026-12-11** (v2.19 audit tech debt): choice ids are unique on every choice question.
`validate_question_choices` in migration `00028_preference_order_questions.sql` refuses any choice
question whose choice ids repeat as JSON values ('Question choice ids must be unique'): a ranking on every
write, the other three types on insert and when `choices` changes. A ranking's bounds are
`custom_data.minSelections`/`maxSelections`, read by `validate_answer_value`, validated by
`validate_question_choices` and compared, for rankings only, by `validate_question_type_change`.
`77-question-choice-ids-unique.test.sql` (11 assertions) proves the uniqueness rule; Schema Conventions
§ 3 and `schema-reference.md`'s function rows are updated. Counts: pgTAP files 85, migrations and manifest
entries 26.

**Updated 2026-12-10** (Phase 212, plan 212-01): ranking questions are stored. Migration
`00028_preference_order_questions.sql` appends the `question_type` label `preferenceOrder`, drops the
three-argument `validate_answer_value` and creates the four-argument one (the question's `custom_data`,
DEFAULT NULL) with a ranking branch, and re-creates `validate_question_choices` (ranking choice ids and
bounds), `validate_answers_jsonb` (passes `custom_data`) and `validate_question_type_change` (also fires
on a change of a ranking question's `custom_data` `minSelections`/`maxSelections`). `76-preference-order-questions.test.sql` proves the settings,
answer, edit and import rules. Backend Overview's pgTAP line, Schema Conventions § 3 and § 5 and
`schema-reference.md`'s questions note, trigger row and function rows are updated. Measured on this date
(the new files counted on disk before they were staged):

| Statement | Value | Command |
|---|---|---|
| pgTAP files | 84, 83 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l`; `grep -L -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql` |
| planned pgTAP assertions | 3844 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| lines of the pgTAP files | 80,062 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| migration files, manifest entries | 26, 26 | `ls apps/supabase/supabase/migrations/*.sql \| wc -l`; the census line of `yarn assert:migrations-frozen` |
| schema files | 35 | `ls apps/supabase/supabase/schema \| wc -l` |

No other count was re-measured.

### What changed under the targets, and what it did to this skill

| Source of drift | Commits | Effect on this skill |
|---|---|---|
| **Phase 155** -- Edge Function hardening | `61bb8cb36` `869a01d60` `eb6b4fa6d` `0bdfab19f` `f53f324d3` `6b2a6ec21` `465cc4bdd` `b5bf954dd` `1ecb51c54` `a6fe54d7d` `f0fdde5fb` `d0740772d` `bcae09a05` `17ef44ce4` | **Content was stale and is corrected.** Service Patterns § 6 rewritten (aud/iss are now bound unconditionally and fail closed -- the old text asserted the exact fail-open that `869a01d60` deleted); new § 7 (`requireEnv`, the byte-identical `envConfig.ts` triplicate, the required variable per function), § 8 (base64url JWT segment decoding), § 9 (flat-key placeholder substitution). |
| **Phase 152** -- comment/naming sweeps | `575de28f0` `2394fea57` `c08dc441a` `7390fd983` | **No effect.** Measured: `git diff -w <baseline>..HEAD -- schema/ migrations/ tests/` yields **0** changed lines that are not comments or blank. Every structural claim in this file -- 17 tables, 97 RLS policies, the 5-policy pattern, the trigger and index conventions, the bulk RPCs, the storage buckets -- is untouched by the sweeps. |
| **`packages/supabase-types/`** | `d5327830b` (barrel drops `.js` specifiers), `133e35f79` (untrack four build artefacts, incl. `tsconfig.tsbuildinfo`) | **No effect on the described contract.** `database.ts` and `column-map.ts` still export the same Row/Insert/Update types and the COLUMN_MAP / PROPERTY_MAP bridge; only import specifiers and VCS tracking changed. |
| **`4402124ce`** -- claim-config test under `apps/supabase/` | 1 | **No effect.** Test-only; adds assertions on `identity-callback`'s claim-config output. |

### Corrections made that the drift did NOT cause

The pgTAP counts were re-measured and were **already wrong at this skill's own baseline**: 11 files
and 264 planned assertions at `14afb2d80`, not the "10 test files … 204 tests" this file claimed,
which also contradicted its own Key Source Locations entry ("11 files"). Corrected here rather than
carried forward; see the ⚠ note under pgTAP Testing Conventions § 1.

### Verified still true

`resolve_email_variables` still declares `p_template_body` / `p_template_subject` (`502-email-helpers.sql:17-18`)
and still references neither in its body -- the "Known gap" under Service Patterns § 5 stands. The
four Edge Function directories are `account-access`, `contestant-admin`, `identity-callback`
and `send-email`; `schema/` still holds 24 SQL files; `migrations/` still holds 3.

**Reviewed 2026-12-06.** The audit reported `DRIFT 1 commits, 1 files` since `49111f997`: `519d48831`
shortens the header comment of `apps/supabase/scripts/edgeFunctionPins.test.ts`. The test's cases are
unchanged, and nothing this skill says about the schema, the Edge Functions or their pins moves.

three Edge Function directories are `account-access`, `identity-callback` and
`send-email`; `schema/` still holds 24 SQL files; `migrations/` still holds 3.

**Reviewed 2026-12-06.** `63a9474c6` runs the `apps/supabase` and `packages/supabase-types` scripts through `scripts/stack-slot.sh exec`, so a checkout with a stack slot drives a stack of its own (project `openvaa-local-s<N>`, ports moved by 100 per slot). Without a slot nothing moves: `DATABASE_URL` still defaults to port `54322`, as § _What `yarn db:lint:sql` does and does not reach_ says, and the schema, migrations and Edge Functions are untouched. `apps/supabase/README.md` § _Local ports_ documents the slot.

**Updated 2026-12-24** (Phase 282): the electoral structure. Migration `00058_admin_structure.sql` and `514-structure-rpcs.sql` add the constraint triggers behind `OV014` and `OV015` and four INVOKER RPCs, `admin_save_structure_row`, `admin_structure_deletion`, `admin_delete_structure_row` and `admin_import_structure`. `private.import_versions_checked` is the version check of an import, over any collections. `schema-reference.md`, `rls-policy-map.md` and this file's refusal codes and source locations are updated. pgTAP run on a freshly reset database: `Files=112, Tests=5246`, PASS. No other count was re-measured.

**Updated 2026-12-24** (Phase 283): the entities. Migration `00059_admin_entities.sql` and `515-admin-entity-rpcs.sql` add three DEFINER RPCs, `admin_save_entity`, `admin_entity_deletion` and `admin_delete_entity`, and the audit action `entity.delete`. `schema-reference.md`, `rls-policy-map.md` and this file's source locations are updated. pgTAP run on a freshly reset database: `Files=113, Tests=5288`, PASS. No other count was re-measured.

**Updated 2026-12-24** (Phase 284): nominations and invitations. Migration `00060_admin_nominations_and_invitations.sql` and `516-admin-nomination-rpcs.sql` add six public RPCs, the table `private.announcement_recipients`, the refusal codes `OV016` and `OV017` and the audit action `invitation.announce`; `contestant-admin` has an eighth operation, `announce`. pgTAP run on a freshly reset database: `Files=114, Tests=5350`, PASS. No other count was re-measured.

**Updated 2026-12-24** (Phase 289): contestant filters. Migration `00064_admin_contestant_filters.sql` adds `private.contestant_question_counts` (520) and five filters to `admin_contestant_page`. pgTAP: 118 files, 5457 tests, PASS. No other count was re-measured.

**Updated 2026-12-24** (Phase 288): saving reworded texts. Migration `00063_admin_text_overrides.sql` and `519-admin-text-rpcs.sql` add `admin_save_text_overrides`. pgTAP: 117 files, 5424 tests, PASS. No other count was re-measured.

**Updated 2026-12-24** (Phase 287): saving settings. Migration `00062_admin_settings.sql` and `518-admin-settings-rpcs.sql` add `private.jsonb_with_member`, `admin_save_app_settings` and `admin_save_project_settings`. pgTAP: 116 files, 5406 tests, PASS. No other count was re-measured.

**Updated 2026-12-24** (Phase 286): the import of entities and projects. Migration `00061_admin_entity_import.sql` and `517-admin-entity-import-rpcs.sql` add `admin_entity_reach`, `admin_import_entities` and `admin_import_project`; the four entity tables' `external_id` has a generated default and no stored entity is without one. pgTAP: 115 files, 5382 tests, PASS. No other count was re-measured.

**Updated 2026-12-24** (Phase 290): mass mail. Migration `00065_admin_mailings.sql` and `521-admin-mailing-rpcs.sql` add three private tables, seven RPCs for administrators and six for the service role, and the audit action `mail.send`; the sixth Edge Function is `mass-mail`. pgTAP: 119 files, 5507 tests, PASS. No other count was re-measured.

**Updated 2026-12-24** (Phase 291): the official nomination list. Migration `00066_official_nomination_list.sql` and `522-official-list-rpcs.sql` add `private.identity_identifiers`, its service-role store, two reads and one batch write for administrators, and the audit action `nominations.compare`. pgTAP: 120 files, 5555 tests, PASS. No other count was re-measured.

**Updated 2026-12-25** (v2.24 merged with v2.20 and v2.23): this milestone's migrations are `00057` to `00066`, after `00038` to `00052` of those two. pgTAP: 121 files, 5586 tests, PASS.

**Updated 2026-12-25** (the review of v2.24): `00067_nominations_under_confirmed_parents.sql` lets a nomination be confirmed only under a confirmed parent (`private.nomination_ready`, `unconfirm_nominations_under`, `OV018`, `OV019`), and unconfirms the stored ones that are not. pgTAP: 123 files, 5653 tests, PASS. No other count was re-measured.

**Updated 2026-12-24** (the review of v2.24): The invitation functions are in `523-admin-invitation-rpcs.sql`, `external_id` is NOT NULL on the four entity tables, and `public.identity_identifier_kind` types the personal identifiers. pgTAP: 121 files, 5603 tests, PASS. No other count was re-measured.

**Updated 2026-12-24** (the review of v2.24, mail): an announcement of invitations is a mailing of the kind `announcement`, started by `admin_announcement_start` (521) and sent by `mass-mail`; `private.announcement_recipients` and its claim are gone. `00068_drop_resolve_email_variables.sql` drops the function of the retired `send-email`. The reveal answers `personal_identifiers`. pgTAP: 121 files, 5599 tests, PASS. No other count was re-measured.

**Updated 2026-12-24** (the review of v2.24, the contestant list): `admin_contestant_ids` (508, migration 00064) answers every id a search of the contestant list finds, for the service role alone; `contestant-admin` asks it as the operation `matches`. pgTAP: 121 files, 5599 tests, PASS. No other count was re-measured.

**Updated 2026-12-27** (account limits and extras by key): `00081_account_limits_by_key.sql` keeps an account's limits as one `limits` object, adds `create_account` and `admin_audit_log.actor_scope`, gives `admin_contestant_account` a `p_actor` and `suspend_account` a `p_spare_protected` (`OV114`) and renames `user_removals`, `remove_left_over_users`, `delete_account_invitation`, the answers of `subdomain_availability` and the mailing refusal `inactive`. `00082_extras_by_key.sql` adds `private.project_extras`, the `p_key` of `set_project_extras`, `extras` of `project_entitlements` and `footer.showCredit` of `get_public_app_settings`, holds saved settings to the contestant limit (`OV112`), and names the feature `identity_provider`. All counts of Backend Overview were measured on this date:

| Statement | Value | Command |
|---|---|---|
| tables in the applied `public` and `private` schemas | 25 and 20 | `select table_schema, count(*) from information_schema.tables where table_schema in ('public','private') and table_type = 'BASE TABLE' group by 1` |
| `CREATE TABLE` statements in the schema files | 45 | `grep -h "^CREATE TABLE" apps/supabase/supabase/schema/*.sql \| wc -l` |
| policies in `public` and in `storage` | 101 and 16, 117 in all; 117 `CREATE POLICY` in the schema files | `select schemaname, count(*) from pg_policies where schemaname in ('public','storage') group by 1`; `grep -h "^CREATE POLICY" apps/supabase/supabase/schema/*.sql \| wc -l` |
| members of `grant_permission` | 23 | `pg_enum` joined to `pg_type` |
| schema files | 64 | `ls apps/supabase/supabase/schema \| wc -l` |
| migration files, applied migrations | 82, 82 | `ls apps/supabase/supabase/migrations \| wc -l`; `select count(*) from supabase_migrations.schema_migrations` |
| pgTAP files | 132, 131 of them with a plan | `ls apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |
| planned pgTAP assertions | 6123 | `grep -h -E "^  plan \(" apps/supabase/supabase/tests/database/*.test.sql`, summed |
| pgTAP run | `Files=132, Tests=6132`, PASS | `yarn workspace @openvaa/supabase test:db` on a freshly reset database |
| lines of the pgTAP files | 117,728 | `cat apps/supabase/supabase/tests/database/*.test.sql \| wc -l` |

**Updated 2026-12-27** (content rules): `00095_content_rules.sql` and `532-content-rules.sql` move four rules only the app checked into the database (`OV020` to `OV023`). pgTAP: 125 files, 5737 tests, PASS. No other count was re-measured.

**Updated 2026-12-27** (reading for programs): `00096_connected_program_reading.sql` adds the feature `connected_programs`, without which a program reaches nothing of a project, and `list_program_projects`. pgTAP: 125 files, 5745 tests, PASS. No other count was re-measured.

**Updated 2026-12-27** (changes by programs): `00097_program_changes.sql` and `533-program-changes.sql` add `count_program_call`, `save_program_preview` and `apply_program_preview`; a connected program no longer calls `admin_import_project`, and changes no stored answer to an opinion question (`OV024`). pgTAP: 126 files, 5785 tests, PASS. No other count was re-measured.

**Updated 2026-12-28** (the writer's own checks moved): `532-content-rules.sql` also sets the author of an admin job (`set_job_author`), checks scopes (`require_known_scope`) and asks to confirm a new wording (`question_reworded`), and `admin_save_mailing` takes only locales the project offers.

**Updated 2026-12-28** (the review of connected programs): the restrictive read policy `program_reach` on eleven content tables, `private.purge_program_previews` and its hourly job, the calls of a program counted in `private.access_throttle`, `program_client_id` and `program_name` in the history, and `programs_on` in `list_program_projects` and `list_allowed_programs`. `merge_question_custom_data` is dropped. The trigger names of `531` to `533` begin with `enforce_`. All counts of Backend Overview were measured on this date, with the commands of the table of 2026-12-27:

| Statement | Value |
|---|---|
| tables in the applied `public` and `private` schemas | 25 and 24 |
| `CREATE TABLE` statements in the schema files | 49 |
| policies in `public` and in `storage` | 112 and 16, 128 in all; 128 `CREATE POLICY` in the schema files |
| members of `grant_permission` | 23 |
| schema files | 71 |
| migration files, applied migrations | 92, 92 |
| pgTAP files | 139, 135 of them with a plan |
| planned pgTAP assertions | 6244 |
| pgTAP run | `Files=139, Tests=6401`, PASS |
| lines of the pgTAP files | 122,150 |

**Updated 2026-12-29** (merge of the content rules and connected programs with the second factor): `00102_connected_program_limits.sql` lets a program work for a user who owes a second factor only when the session that allowed it gave one (`private.program_access.second_factor`), and lets it store a new or reworded argument, info section or term only as a draft an administrator has yet to approve (`enforce_program_ai_texts`, `533-program-changes.sql`). It also adds `private.second_factor_required`, `allow_again` in `list_allowed_programs` and `list_program_projects`, and the fourth argument `p_expected_version` of `merge_question_custom_data_locale`. pgTAP: 145 files, 6514 tests, PASS. No other count of this file was rechecked.

**Updated 2026-12-29** (the review fixes of the security stack): `00107`–`00110`. The retention periods are five `retention_*_days` columns of `private.deployment_settings` and the clean-up is `private.run_retention` in `534-retention.sql`, with one job `openvaa-run-retention`; a project whose `privacy.deleteContestantDataOn` is reached counts as one whose Contestant App is closed. No upload takes more than 20 MiB, an image question's own limit is `custom_data.maxUploadBytes`, and the storage trigger is `enforce_upload_limits`. `get_caller_second_factor` answers `required` too, `program_access.second_factor` is `allowed_with_second_factor`, and the key `allow_again` of the two program lists is `must_allow_again`. `get_public_app_settings` answers `privacy` at its top level. A text a language model wrote is kept in `private.question_ai_drafts` until `resolve_question_ai_drafts` approves it (`535-question-ai-drafts.sql`), and no writer stores an unapproved one in `questions.custom_data`; the program rule is `enforce_program_ai_drafts`. pgTAP: 147 files, 6595 tests, PASS. No other count of this file was rechecked.

**Reviewed 2026-12-30** (merge of the security audit's Edge Function slice). The audit reported `DRIFT 1 commits, 18 files`, all under `apps/supabase/supabase/functions/`: a mailed link carries its token in the fragment (`_shared/signInLink.ts`), `voter-session` compares the server credential through `voter-session/credential.ts`, as this file already says, and `identity-callback` pins the key-management and signature algorithms of an ID token (`identity-callback/verifyConfig.ts`). No schema, migration, policy or count of this file moved with it.

**Updated 2026-12-29** (questions moved between categories): `00113_question_moves_and_scales.sql` replaces `admin_reorder_questions(uuid, jsonb, jsonb)` with a function of a fourth argument, `p_moved` (`[{id, from}]`, default `[]`), so that one call moves questions to other categories and orders everything; adds `admin_save_questions(p_project_id, p_questions)`, which changes several questions of one project, each over its version, all or none; and adds the rule of `OV027`. pgTAP: 147 files, 6565 tests, PASS. No other count of this file was rechecked.

**Updated 2027-01-02** (test candidates and parties): `00119_test_contestants.sql` adds `is_test` to `organizations`, `candidates` and `nominations`, and `536-test-contestants.sql` with `admin_add_test_contestants`, `admin_remove_test_contestants`, `private.entity_is_test` and the two triggers. No policy changed: the two visibility helpers of `301-auth-functions.sql` skip test nominations, so a test row is public nowhere, and `get_nominations` returns test nominations only while the project is not open to everybody. New refusals: `OV029` (a nomination under a parent of the other mark), `OV030` (more than 300 test rows). A new read of contestants meant for counts, limits, mail or the public must leave `is_test` rows out.

**Updated 2027-01-02** (preview links): `00120_preview_links.sql` adds `537-preview-links.sql` (`private.preview_links`, `admin_create_preview_link`, `admin_list_preview_links`, `admin_remove_preview_link`, `open_preview_link`, `previewed_project`, `private.admit_preview`) and `private.previewing(uuid)`, `project_open_to_public(uuid)` in `301-auth-functions.sql`. `private.pre_request` now reads the request header `x-openvaa-preview` and, for a working link, sets `openvaa.preview_project` for the request; `project_open_for_voters` answers true for that project and the two visibility helpers admit its test nominations. A rule that means "open to everybody" (a count, a limit, a voter session, the texts that say so) asks `project_open_to_public`, never `project_open_for_voters`. `admin_add_test_contestants` and the links need the plan feature `previews` (`OV109`); new codes `OV031` (an eleventh link). Measured locally over 20,000 calls: the hook costs about 5 µs for a request with no header and about 20 µs with one; the preview term adds about 3 µs to `project_open_for_voters`. `00130` renames the preview names, `project_open_to_public` and the plan feature (to `try_apps`): see the next note.

**Updated 2027-01-02** (the review fixes of `00122` to `00129`): `00121_admin_review_fixes.sql`.

- **Names.** `project_open_without_preview(uuid)` (was `project_open_to_public`) answers through `project_open_for_voters`. `projects.getting_started_done`, `projects_getting_started_done_check` and `mark_getting_started_step` (were `marked_steps`, `mark_project_step`). `public.preview_link_project`, `private.preview_link_admits`, `private.admit_preview_link` and the setting `openvaa.preview_link_project` (were `previewed_project`, `private.previewing`, `private.admit_preview`, `openvaa.preview_project`): a bare "preview" in this database is a connected program's (`private.program_previews`). The plan feature is `try_apps` (was `previews`), in the stored lists of `private.plans`, `private.project_entitlements`, `private.project_extras` and `private.account_limits` too. Triggers `enforce_test_mark`, `set_nomination_test_mark`, `enforce_question_within_category` and `enforce_questions_within_category`.
- **Preview links.** `open_preview_link(p_project_id uuid, p_secret text)` counts an opening only for a link of that project and answers `expires_at` alone. `public.preview_link_project()` is the only reader of the setting. The 100 openings bound how many visitors the link's address sets up, never how much one reads.
- **Test contestants.** `private.set_nomination_test_mark` reads the entity's mark through `private.entity_is_test`. `private.admin_contestant_matches` and the party filter of `admin_contestant_page` leave `is_test` rows out, so the contestant list, `admin_contestant_ids` and a mailing's group hold real contestants alone. Exports of entities and copies and templates of a project leave them out. `private.question_stored_answers` returns `is_test`, and the content rules count real contestants' answers alone, so a question only test contestants answered is changed without `OV020`; the answer guard and `admin_question_answers_fit` read every row.
- **Permissions.** The test-contestant and preview-link RPCs ask theirs through `private.require_project_permission`, so the 42501 message names the permission and a global holder is told of a missing project with P0002. `delete_own_account` refuses (42501) a holder of a grant wider than one entity whose session owes a second factor.
- **Rules.** Questions and categories compare through `private.question_outside_category(questions, question_categories)`, where a fifth list would be added. `mark_getting_started_step` judges the step's name with `private.feature_keywords_valid`.
- **Structure.** `admin_move_constituencies(p_project_id, p_parent_id, p_rows)` in `514-structure-rpcs.sql` puts several constituencies under another one, each over its version, all or none.

pgTAP: `67-admin-contestant-reads` plans 128, `99d-admin-structure` 55, `99zr-delete-own-admin-account` 11, `99zs-test-contestants` 30 and `99zt-preview-links` 30; the full run is `Files=153, Tests=6734`, PASS.
